from dataclasses import replace
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

from infra.coordination import Acknowledgment, deliver, retire
from infra.runtime import Dispatcher, Evidence, Refused, Request
from infra.s3_store import S3Store
from test.coordinator import Registry
from test.sdk_storage import SDKError, SDKStorage, SCOPE
from test.test_dispatch import FixedActions


class LifecycleTests(TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name)
        self.actions = FixedActions()
        self.slot = Registry(self.path).reserve(SCOPE, self.actions.target, 10)
        self.store = self.bind()

    def bind(self, slot=None, sdk=SDKStorage):
        slot = slot or self.slot
        return S3Store(sdk(self.path), slot.scope, slot.target, slot.allocation)

    def call(self, operation="create", sequence=1, store=None, actions=None, now=11):
        actions = actions or self.actions
        handler = Dispatcher(store or self.bind(), actions, lambda: now, lambda: 900000)
        return deliver(handler, Registry(self.path), Request(actions.scope, operation, sequence)).status

    def remove(self):
        self.assertEqual(self.call(), "ready")
        self.assertEqual(self.call("reset", 2), "ready")
        self.assertEqual(self.call("delete", 3), "removed")
        terminal = self.store.read()
        return Acknowledgment(SCOPE, self.slot.target, self.slot.allocation, SCOPE.physical_id(),
                              terminal.record.sequence, terminal.version_id, terminal.etag, True, True)

    def test_conditional_first_write_and_verified_replay(self):
        self.assertEqual(self.call(store=self.store), "ready")
        calls = self.store.client.calls
        key = SCOPE.location()["Key"]
        self.assertEqual(calls[0], ("put", key, None, "*"))
        self.assertEqual(calls[1], ("get", key, None))
        self.assertEqual(self.call(), "ready")
        self.assertEqual(len(self.actions.calls), 1)
        self.assertEqual(self.store.read().version_id, "2")

    def test_first_put_reply_lost_restart_uses_the_exact_original_version(self):
        class Lost(SDKStorage):
            def put_object(self, **kwargs):
                super().put_object(**kwargs)
                raise TimeoutError
        self.assertEqual(self.call(store=self.bind(sdk=Lost)), "pending")
        self.assertFalse(self.actions.calls)
        self.assertEqual(self.store.read().version_id, "1")
        self.assertEqual(self.call(), "ready")
        self.assertEqual(self.call(), "ready")
        self.assertEqual(self.store.read().version_id, "2")
        self.assertEqual(len(self.actions.calls), 1)

    def test_mismatched_readback_never_runs_create(self):
        client = self.store.client
        get = client.get_object
        def mismatch(**args):
            return dict(get(**args), VersionId="incorrect")
        with patch.object(client, "get_object", side_effect=mismatch):
            self.assertEqual(self.call(store=self.store), "pending")
        self.assertFalse(self.actions.calls)
        self.assertEqual(self.call(), "ready")
        self.assertEqual(len(self.actions.calls), 1)

    def test_collision_with_same_target_different_allocation_or_owner_is_blocked(self):
        other = replace(self.store, allocation="a" * 32)
        other.create(10, sequence=1, target=self.slot.target)
        for _ in range(2):
            self.assertEqual(self.call(), "pending")
        self.assertEqual(other.read().version_id, "1")
        self.assertFalse(self.actions.calls)
        for scope in (replace(SCOPE, account="000000000000"), replace(SCOPE, region="us-east-1")):
            foreign = FixedActions(scope)
            slot = Registry(self.path).reserve(scope, foreign.target, 10)
            store = self.bind(slot)
            self.assertEqual(self.call(store=store, actions=foreign), "pending")
            self.assertFalse(store.client.calls)
            self.assertFalse(foreign.calls)

    def test_ambiguous_absence_never_authorizes_another_put(self):
        client = self.store.client
        with patch.object(client, "put_object", side_effect=TimeoutError):
            self.assertEqual(self.call(store=self.store), "pending")
        with patch.object(client, "get_object", side_effect=SDKError("AccessDenied", 403)):
            self.assertEqual(self.call(store=self.store), "pending")
        self.assertFalse(client.calls)
        self.assertFalse(self.actions.calls)
        self.assertEqual(self.call(), "ready")

    def test_missing_ack_and_wrong_receipt_cannot_remove_any_version(self):
        ack = self.remove()
        registry = Registry(self.path)
        with self.assertRaises(Refused):
            retire(self.store, registry)
        registry.acknowledge(replace(ack, version_id="wrong"))
        with self.assertRaises(Refused):
            retire(self.store, registry)
        self.assertEqual(self.store.read().version_id, "6")
        self.assertFalse(any(c[0] == "delete" for c in self.store.client.calls))

    def test_authority_ack_alone_does_not_establish_app_deletion(self):
        self.assertEqual(self.call(), "ready")
        failed = Evidence(Request(SCOPE, "delete", 2), self.slot.target, True, True, 1, 3, False)
        with patch.object(self.actions, "delete", return_value=failed):
            self.assertEqual(self.call("delete", 2), "failed")
        current = self.store.read()
        registry = Registry(self.path)
        registry.acknowledge(Acknowledgment(SCOPE, self.slot.target, self.slot.allocation,
                                            SCOPE.physical_id(), 2, current.version_id, current.etag, True, True))
        with self.assertRaises(Refused):
            retire(self.store, registry)
        self.assertEqual(self.store.read(), current)

    def test_unaccepted_or_undrained_ack_keeps_terminal_and_history(self):
        ack = self.remove()
        registry = Registry(self.path)
        slot = registry.read(SCOPE)
        for invalid in (replace(ack, accepted=False), replace(ack, writers_drained=False),
                        replace(ack, physical_id="other"), replace(ack, allocation="0"*32),
                        replace(ack, sequence=4), replace(ack, target="a"*64)):
            with patch.object(registry, "read", return_value=replace(slot, acknowledged=invalid)):
                with self.assertRaises(Refused):
                    retire(self.store, registry)
        self.assertFalse(any(c[0] == "delete" for c in self.store.client.calls))

    def test_uncertain_dispatch_admission_permits_only_inspection(self):
        advance = Registry.advance

        def uncertain(registry, before, after):
            advance(registry, before, after)
            if after.phase == "open":
                raise TimeoutError

        with patch.object(Registry, "advance", uncertain):
            self.assertEqual(self.call(), "pending")
        self.assertEqual(self.call(), "pending")
        self.assertFalse(self.actions.calls)
        self.assertEqual(self.call(now=971), "pending")
        self.assertEqual([op for op, _ in self.actions.calls], ["inspect"])

    def test_disappearance_after_admission_never_starts_a_second_creation(self):
        self.assertEqual(self.call(), "ready")
        with patch.object(self.store.client, "get_object", side_effect=SDKError("NoSuchKey", 404)):
            self.assertEqual(self.call(store=self.store), "pending")
        self.assertFalse(self.store.client.calls)
        self.assertEqual(len(self.actions.calls), 1)

    def test_denied_absence_check_cannot_confirm_retirement(self):
        registry = Registry(self.path)
        registry.acknowledge(self.remove())
        get = self.store.client.get_object

        def denied(**args):
            try:
                return get(**args)
            except SDKError as error:
                if error.response["Error"]["Code"] == "NoSuchKey":
                    raise SDKError("AccessDenied", 403) from None
                raise

        with patch.object(self.store.client, "get_object", side_effect=denied):
            with self.assertRaises(Refused):
                retire(self.store, registry)
        self.assertEqual(registry.read(SCOPE).phase, "sealed")
        self.assertEqual(self.call(), "rejected")
        self.assertTrue(retire(self.bind(), Registry(self.path)))
        self.assertEqual(registry.read(SCOPE).phase, "retired")

    def test_lost_final_delete_ack_keeps_seal_and_prevents_recreation(self):
        ack = self.remove()
        registry = Registry(self.path)
        registry.acknowledge(ack)
        remove = self.store.client.delete_object
        def lose(**args):
            result = remove(**args)
            if args["VersionId"] == ack.version_id:
                raise TimeoutError
            return result
        with patch.object(self.store.client, "delete_object", side_effect=lose):
            with self.assertRaises(Refused):
                retire(self.store, registry)
        self.assertEqual(registry.read(SCOPE).phase, "sealed")
        self.assertEqual(self.call(), "rejected")
        self.assertTrue(retire(self.bind(), Registry(self.path)))
        self.assertTrue(retire(self.bind(), Registry(self.path)))
        self.assertEqual(registry.read(SCOPE).phase, "retired")
        self.assertEqual(self.call("delete", 3), "removed")
        self.assertEqual(self.call(), "rejected")
        self.assertEqual(len(self.actions.calls), 3)
        with self.assertRaises(Refused):
            registry.reserve(SCOPE, self.slot.target, 20)

    def test_distinct_new_team_can_start_while_one_stack_is_being_retired(self):
        registry = Registry(self.path)
        registry.acknowledge(self.remove())
        other = FixedActions(replace(SCOPE, team="tc-reception-green"))
        slot = registry.reserve(other.scope, other.target, 10)
        separate = self.bind(slot)
        remove = self.store.client.delete_object
        during = []
        def overlap(**args):
            if not during:
                during.append(self.call(store=separate, actions=other))
                during.append(self.call())
            return remove(**args)
        with patch.object(self.store.client, "delete_object", side_effect=overlap):
            self.assertTrue(retire(self.store, registry))
        self.assertEqual(during, ["ready", "pending"])
        self.assertEqual(separate.read().record.status, "ready")
        self.assertEqual(self.call(), "rejected")
        self.assertEqual([c[2] for c in self.store.client.calls if c[0] == "delete"], list("123456"))
