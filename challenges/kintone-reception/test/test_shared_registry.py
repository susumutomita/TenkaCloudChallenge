from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from pathlib import Path
import sqlite3
from tempfile import TemporaryDirectory
from threading import Barrier
from unittest import TestCase
from unittest.mock import patch

from infra.coordination import Acknowledgment, deliver, retire
from infra.runtime import Dispatcher, Refused, Request
from infra.s3_store import S3Store
from test.sdk_storage import SDKStorage, SCOPE
from test.shared_registry import SharedRegistry
from test.test_dispatch import FixedActions


GREEN = replace(SCOPE, team="tc-reception-green", stack=SCOPE.stack[:-1] + "2")


class SharedTests(TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name)
        self.registry = SharedRegistry.provision(self.path)

    def restart(self):
        return SharedRegistry(self.path, self.registry.binding)

    def create(self, scope):
        actions = FixedActions(scope)
        slot = self.registry.reserve(scope, actions.target, 10)
        store = S3Store(SDKStorage(self.path), scope, actions.target, slot.allocation)
        handler = Dispatcher(store, actions, lambda: 11, lambda: 900000)
        self.assertEqual(deliver(handler, self.restart(), Request(scope, "create", 1)).status, "ready")
        return handler

    def remove(self, handler):
        store = handler.store
        scope = store.scope
        self.assertEqual(deliver(handler, self.restart(), Request(scope, "delete", 2)).status, "removed")
        last = store.read()
        with self.assertRaises(Refused):
            self.registry.seal()
        self.registry.acknowledge(Acknowledgment(scope, store.target, store.allocation,
                                  scope.physical_id(), 2, last.version_id, last.etag, True, True))
        self.assertTrue(retire(store, self.restart()))

    def test_no_membership_or_reservation_alone_cannot_close(self):
        with self.assertRaises(Refused):
            self.registry.seal()
        self.registry.reserve(SCOPE, FixedActions().target, 10)
        with self.assertRaises(Refused):
            self.registry.seal()
        self.assertEqual(self.restart().phase(), "open")

    def test_two_teams_last_retirement_requires_explicit_finish(self):
        blue, green = self.create(SCOPE), self.create(GREEN)
        self.remove(blue)
        with self.assertRaises(Refused):
            self.registry.seal()
        self.assertEqual(green.store.read().record.status, "ready")
        self.remove(green)
        with self.assertRaises(Refused):
            self.registry.finish(self.registry.binding)
        receipt = self.registry.seal()
        with self.assertRaises(Refused):
            self.restart().finish(replace(receipt, generation="stale"))
        self.assertEqual(self.restart().phase(), "sealed")
        self.assertEqual(self.restart().finish(receipt), "removed")
        self.assertEqual(self.restart().finish(receipt), "removed")
        with self.assertRaises(Refused):
            self.registry.reserve(SCOPE, FixedActions().target, 12)
        with self.assertRaises(sqlite3.IntegrityError):
            blue.store.client.put_object(**SCOPE.location(), Body=b"{}", Metadata={},
                                         ServerSideEncryption="AES256", IfNoneMatch="*")

    def test_wrong_account_region_bucket_or_reused_stack(self):
        for other in (replace(SCOPE, account="000000000000"), replace(SCOPE, region="us-east-1")):
            with self.assertRaises(Refused):
                self.registry.reserve(other, FixedActions(other).target, 10)
        forged = replace(self.registry.binding, bucket="different")
        with self.assertRaises(Refused):
            SharedRegistry(self.path, forged).phase()
        self.create(SCOPE)
        with self.assertRaises(Refused):
            self.registry.reserve(replace(SCOPE, team=GREEN.team), FixedActions().target, 11)

    def test_racing_reservation_and_seal_have_one_winner(self):
        self.remove(self.create(SCOPE))
        barrier = Barrier(2)

        def compete(close):
            registry = self.restart()
            barrier.wait(timeout=5)
            try:
                if close:
                    registry.seal()
                else:
                    registry.reserve(GREEN, FixedActions(GREEN).target, 12)
                return True
            except Refused:
                return False

        with ThreadPoolExecutor(2) as pool:
            closed, allocated = pool.map(compete, [True, False])
        self.assertNotEqual(closed, allocated)
        self.assertEqual(self.restart().phase(), "sealed" if closed else "open")
        with self.assertRaises(Refused):
            self.registry.reserve(GREEN, FixedActions(GREEN).target, 13)

    def test_final_writer_still_held_after_terminal_commit(self):
        handler = self.create(SCOPE)
        advance = SharedRegistry.advance
        observed = []

        def inside(registry, before, after):
            advance(registry, before, after)
            if after.phase == "retired":
                with self.assertRaises(Refused):
                    self.restart().seal()
                observed.append(after.phase)

        with patch.object(SharedRegistry, "advance", inside):
            self.remove(handler)
        self.assertEqual(observed, ["retired"])
        self.registry.seal()

    def test_unaccounted_storage_prevents_completion(self):
        handler = self.create(SCOPE)
        advance = SharedRegistry.advance

        def unexpected_version(registry, before, after):
            if after.phase == "retired":
                # Simulate a late local commit after the scoped absence read,
                # while the original writer still holds admission.
                handler.store.client.put_object(**SCOPE.location(), Body=b"{}", Metadata={},
                                                ServerSideEncryption="AES256", IfNoneMatch="*")
            advance(registry, before, after)

        with patch.object(SharedRegistry, "advance", unexpected_version):
            self.remove(handler)
        seal = self.registry.seal()
        with self.assertRaises(Refused):
            self.restart().finish(seal)
        self.assertEqual(self.restart().phase(), "sealed")
        self.assertEqual(handler.store.client.get_object(**SCOPE.location())["VersionId"], "1")
