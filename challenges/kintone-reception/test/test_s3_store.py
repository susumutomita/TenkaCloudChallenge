from concurrent.futures import ThreadPoolExecutor
from contextlib import redirect_stderr, redirect_stdout
from dataclasses import FrozenInstanceError, replace
from io import BytesIO, StringIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from infra.runtime import Dispatcher, Evidence, MissingState, Refused, Request
from infra.s3_store import S3Store, prune_history
from test.sdk_storage import SDKError, SDKStorage, SCOPE
from test.test_dispatch import FixedActions


class StateAdapterTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.directory = Path(directory.name)
        self.actions = FixedActions()
        self.client = SDKStorage(self.directory)
        self.store = self.bind(self.client)

    def bind(self, client=None, actions=None):
        actions = actions or self.actions
        return S3Store(client or SDKStorage(self.directory), actions.scope, actions.target)

    def request(self, operation, sequence, store=None, actions=None):
        actions = actions or self.actions
        handler = Dispatcher(store or self.bind(actions=actions), actions,
                             lambda: 10 * sequence, lambda: 900000)
        return handler.handle(Request(actions.scope, operation, sequence)).status

    def removed(self, actions=None):
        for seq, (operation, status) in enumerate(
                (("create", "ready"), ("reset", "ready"), ("delete", "removed")), 1):
            self.assertEqual(self.request(operation, seq, actions=actions), status)
        return self.bind(actions=actions).read()

    def test_immutable_binding_and_per_operation_bucket_checks(self):
        with self.assertRaises(FrozenInstanceError):
            self.store.scope = replace(SCOPE, team="tc-other-team")
        for change in ({"account": "000000000000"}, {"region": "eu-west-1"}):
            with self.assertRaises(Refused):
                replace(self.store, scope=replace(SCOPE, **change)).read()
        for obj, attr, value in (
                (self.client, "public", {}), (self.client, "versioning", {}),
                (self.client, "ownership", {}), (self.client, "encryption", {}),
                (self.client, "region", "eu-west-1"),
                (self.client.meta, "endpoint_url", "http://127.0.0.1")):
            with patch.object(obj, attr, value):
                self.assertEqual(self.request("create", 1, self.store), "pending")
        self.assertFalse(self.actions.calls)
        self.assertFalse(self.client.calls)

    def test_only_explicit_missing_key_authorizes_first_write(self):
        for error in (SDKError("AccessDenied", 403), SDKError("NoSuchBucket", 404),
                      SDKError("NoSuchKey", 403), SDKError("NoSuchVersion", 404),
                      SDKError("NoSuchKey", 404, {"x-amz-delete-marker": "true"}),
                      TimeoutError("synthetic private diagnostic")):
            with patch.object(self.client, "get_object", side_effect=error):
                self.assertEqual(self.request("create", 1, self.store), "pending")
        self.assertFalse(self.client.calls)
        self.assertFalse(self.actions.calls)
        with self.assertRaises(MissingState):
            self.store.read()
        self.assertEqual(self.request("create", 1, self.store), "ready")
        key = SCOPE.location()["Key"]
        self.assertEqual([x for x in self.client.calls if x[0] == "put"],
                         [("put", key, None, "*"), ("put", key, '"version-1"', None)])

    def test_fence_competing_update_and_omitted_sensitive_input(self):
        first = self.store.create(0, sequence=1, target=self.actions.target)
        def acquire(_):
            try:
                return self.bind().acquire(first, "create", 961).version_id
            except Refused:
                return None
        with ThreadPoolExecutor(2) as pool:
            self.assertCountEqual(pool.map(acquire, range(2)), ["2", None])
        with self.assertRaises(Refused):
            self.store.acquire(first, "create", 962)
        with self.assertRaises(Refused):
            self.store.create(1, sequence=1, target="synthetic private diagnostic")
        with self.assertRaises(Refused):
            replace(self.store, target="a"*64).read()
        record = self.client.get_object(**SCOPE.location())["Body"].read()
        self.assertNotIn(b"synthetic", record)
        self.assertEqual(set(json.loads(record)), {"epoch", "scope", "operation", "started",
                                                    "status", "sequence", "target", "observation"})

    def test_lost_write_acknowledgement_replay_does_not_repeat_action(self):
        class Lost(SDKStorage):
            def put_object(self, **args):
                reply = super().put_object(**args)
                if reply["VersionId"] == "2":
                    raise SDKError("InternalError", 500)
                return reply
        out = StringIO()
        with redirect_stderr(out), redirect_stdout(out):
            self.assertEqual(self.request("create", 1, self.bind(Lost(self.directory))), "pending")
            self.assertEqual(self.request("create", 1), "ready")
        self.assertEqual(out.getvalue(), "")
        self.assertEqual(len(self.actions.calls), 1)

    def test_verified_cleanup_keeps_receipt_and_other_stacks(self):
        terminal = self.removed()
        other = FixedActions(replace(SCOPE, team="tc-reception-green"))
        foreign = self.removed(other)
        with self.assertRaises(Refused):
            prune_history(self.store, foreign)
        with self.assertRaises(Refused):
            prune_history(self.store, replace(terminal, version_id="5"))
        self.assertFalse(any(c[0] == "delete" for c in self.client.calls))
        self.assertEqual(prune_history(self.store, terminal), 5)
        self.assertEqual([c[2] for c in self.client.calls if c[0] == "delete"], list("12345"))
        self.assertTrue(all(c[1] == SCOPE.location()["Key"] for c in self.client.calls))
        self.assertEqual(self.bind(actions=other).read(), foreign)
        self.assertEqual(self.bind().read(), terminal)
        self.assertEqual(prune_history(self.bind(), terminal), 0)
        replay = FixedActions()
        self.assertEqual(self.request("delete", 3, actions=replay), "removed")
        self.assertEqual(self.request("create", 1, actions=replay), "rejected")
        self.assertFalse(replay.calls)
        self.assertEqual(prune_history(self.bind(actions=other), foreign), 5)

    def test_active_ready_failed_or_missing_removal_never_prunes(self):
        self.assertEqual(self.request("create", 1), "ready")
        ready = self.store.read()
        lease = self.store.acquire(ready, "remove", 20, sequence=2)
        req = Request(SCOPE, "delete", 2)
        proof = Evidence(req, self.actions.target, True, True, 1, 3, False)
        failed = self.store.complete(lease, req, proof, 21, 900000)
        for version in (ready, lease, failed, replace(failed, record=replace(
                failed.record, status="removed", observation=(False, False, 0, 0, True)))):
            with self.assertRaises(Refused):
                prune_history(self.store, version)
        self.assertFalse(any(c[0] == "delete" for c in self.client.calls))

    def test_preflight_stops_before_any_delete_on_foreign_or_corrupt_ancestor(self):
        terminal = self.removed()
        read = self.client.get_object
        for fault in ("scope", "target", "version", "metadata", "denied", "truncated"):
            def damaged(**args):
                response = read(**args)
                if args.get("VersionId") == "2":
                    if fault == "denied":
                        raise SDKError("AccessDenied", 403)
                    if fault == "version":
                        response["VersionId"] = "3"
                    elif fault == "metadata":
                        response["Metadata"] = {"previous": "Ng=="}
                    elif fault == "truncated":
                        response["ContentLength"] += 1
                    else:
                        data = json.loads(response["Body"].read())
                        if fault == "scope":
                            data["scope"]["team"] = "tc-reception-green"
                        else:
                            data["target"] = "e" * 64
                        raw = json.dumps(data, sort_keys=True, separators=(",", ":")).encode()
                        response.update(Body=BytesIO(raw), ContentLength=len(raw))
                return response
            with patch.object(self.client, "get_object", side_effect=damaged):
                with self.assertRaises(Refused):
                    prune_history(self.store, terminal)
        self.assertFalse(any(c[0] == "delete" for c in self.client.calls))

    def test_lost_delete_receipt_reopens_at_verified_remaining_history(self):
        terminal = self.removed()
        remove = self.client.delete_object
        def lose(**args):
            remove(**args)
            raise SDKError("InternalError", 500)
        with patch.object(self.client, "delete_object", side_effect=lose):
            with self.assertRaisesRegex(Refused, "^history cleanup unconfirmed$"):
                prune_history(self.store, terminal)
        self.assertEqual(prune_history(self.bind(), terminal), 4)
        self.assertEqual(self.bind().read(), terminal)
