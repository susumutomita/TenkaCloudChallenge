from concurrent.futures import ThreadPoolExecutor
from contextlib import redirect_stderr, redirect_stdout
from dataclasses import replace
from hashlib import sha256
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier
import unittest

from infra.runtime import Dispatcher, Evidence, ObjectStore, Refused, Request
from test.storage import DiskS3, SCOPE


class FixedActions:
    def __init__(self, scope=SCOPE):
        self.scope = scope
        self.target = sha256(scope.stack.encode()).hexdigest()
        self.calls = []
        self.last = None

    def create(self, request, budget):
        self.calls.append(("create", budget))
        self.last = Evidence(request, self.target, True, True, 2, 3, False)
        return self.last

    def reset(self, request, budget):
        self.calls.append(("reset", budget))
        self.last = Evidence(request, self.target, True, True, 2, 3, False)
        return self.last

    def delete(self, request, budget):
        self.calls.append(("delete", budget))
        self.last = Evidence(request, self.target, False, False, 0, 0, True)
        return self.last

    def inspect(self, request, budget):
        self.calls.append(("inspect", budget))
        return self.last


class DispatchTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.directory = Path(tmp.name)
        self.now = 100
        self.left = 900000
        self.actions = FixedActions()

    def store(self, scope=SCOPE, client=DiskS3):
        return ObjectStore(client(self.directory), scope)

    def run_request(self, operation, sequence, actions=None, client=DiskS3):
        actions = actions or self.actions
        dispatcher = Dispatcher(self.store(actions.scope, client), actions,
                                lambda: self.now, lambda: self.left)
        return dispatcher.handle(Request(actions.scope, operation, sequence))

    def test_restart_and_duplicate_delivery(self):
        for index, (op, status) in enumerate([("create", "ready"), ("reset", "ready"),
                                                ("delete", "removed")], 1):
            original = self.run_request(op, index)
            self.assertEqual(original.status, status)
            restarted = FixedActions()
            self.assertEqual(self.run_request(op, index, restarted), original)
            self.assertFalse(restarted.calls)
        self.assertEqual(self.run_request("reset", 2).status, "rejected")
        self.assertEqual(self.run_request("create", 4).status, "rejected")
        record = self.store().read().record
        self.assertEqual(record.status, "removed")
        self.assertEqual(record.observation, (False, False, 0, 0, True))

    def test_lost_final_receipt_replays_committed_result(self):
        class DropReply(DiskS3):
            def put_object(self, **args):
                receipt = super().put_object(**args)
                if receipt["VersionId"] == "2":
                    raise TimeoutError("simulated response loss")
                return receipt

        self.assertEqual(self.run_request("create", 1, client=DropReply).status, "pending")
        self.assertEqual(self.run_request("create", 1).status, "ready")
        self.assertEqual(self.actions.calls, [("create", 780000)])

    def test_uncertain_action_uses_inspection_only_after_expiry(self):
        class LostAction(FixedActions):
            def create(self, request, budget):
                super().create(request, budget)
                raise TimeoutError("simulated private marker")

        actions = LostAction()
        captured = StringIO()
        with redirect_stdout(captured), redirect_stderr(captured):
            response = self.run_request("create", 1, actions)
        self.assertEqual(response.status, "pending")
        self.assertEqual(captured.getvalue(), "")
        self.assertNotIn("simulated private marker", repr(response))
        self.assertNotIn(b"simulated private marker", (self.directory / "fixture.sqlite").read_bytes())
        self.now += 960
        self.assertEqual(self.run_request("create", 1, actions).status, "pending")
        self.now += 1
        self.assertEqual(self.run_request("reset", 2, actions).status, "pending")
        self.assertEqual(self.run_request("create", 1, actions).status, "ready")
        self.assertEqual([call[0] for call in actions.calls], ["create", "inspect"])
        self.assertEqual(self.store().read().record.epoch, 2)

    def test_concurrent_teams_and_same_team_race(self):
        barrier = Barrier(2)

        class Simultaneous(FixedActions):
            def create(self, request, budget):
                barrier.wait(timeout=4)
                return super().create(request, budget)

        green = replace(SCOPE, team="tc-reception-green", stack=SCOPE.stack[:-1] + "2")
        with ThreadPoolExecutor(2) as pool:
            replies = list(pool.map(lambda scope: self.run_request("create", 1, Simultaneous(scope)),
                                    (green, SCOPE)))
            self.assertEqual([result.status for result in replies], ["ready", "ready"])
            contenders = [FixedActions(), FixedActions()]
            replies = list(pool.map(lambda a: self.run_request("reset", 2, a), contenders))
            self.assertIn("ready", [result.status for result in replies])
            self.assertEqual(sum(len(a.calls) for a in contenders), 1)
        self.assertEqual(self.store(green).read().record.epoch, 1)
        self.assertEqual(self.store().read().record.epoch, 2)

    def test_reject_unknown_team_scope_operation_and_request_gap(self):
        self.assertEqual(self.run_request("reset", 1).status, "rejected")
        self.run_request("create", 1)
        self.assertEqual(self.run_request("delete", 3).status, "rejected")
        self.assertEqual(self.run_request("delete", 1).status, "rejected")
        other = FixedActions()
        other.target = "a" * 64
        self.assertEqual(self.run_request("delete", 2, other).status, "rejected")
        self.assertFalse(other.calls)
        with self.assertRaises(Refused):
            Request(SCOPE, "unrecognized", 2)
        with self.assertRaises(Refused):
            Dispatcher(self.store(), self.actions, None, None).handle({"operation": "reset"})

    def test_still_present_then_explicit_retry(self):
        class Denied(FixedActions):
            def delete(self, request, budget):
                return Evidence(request, self.target, True, True, 1, 3, False)

        self.run_request("create", 1)
        self.assertEqual(self.run_request("delete", 2, Denied()).status, "failed")
        self.assertEqual(self.run_request("delete", 2).status, "failed")
        self.assertEqual(self.run_request("delete", 3).status, "removed")
        self.assertEqual(len(self.actions.calls), 2)

    def test_unconfirmed_deletion_never_commits(self):
        self.run_request("create", 1)

        class WrongReceipt(FixedActions):
            def delete(self, request, budget):
                return replace(super().delete(request, budget), rows=1)

        self.assertEqual(self.run_request("delete", 2, WrongReceipt()).status, "pending")
        self.assertEqual(self.store().read().record.status, "active")
        self.now += 961
        self.assertEqual(self.run_request("delete", 2).status, "pending")
        self.assertEqual(self.store().read().record.status, "active")

    def test_no_budget_does_not_strand_new_lease(self):
        self.left = 120000
        self.assertEqual(self.run_request("create", 1).status, "pending")
        self.assertFalse(self.actions.calls)
        self.left = 121000
        self.assertEqual(self.run_request("create", 1).status, "ready")
        self.assertEqual(self.actions.calls, [("create", 1000)])

    def test_corrupt_receipt_cannot_be_replayed(self):
        import json

        class Inconsistent(DiskS3):
            def get_object(self, **loc):
                result = super().get_object(**loc)
                body = result["Body"]
                data = json.loads(body.read())
                data["observation"] = [False, False, 0, 1, True]
                body.seek(0)
                body.truncate()
                body.write(json.dumps(data).encode())
                body.seek(0)
                return result

        self.run_request("create", 1)
        self.run_request("delete", 2)
        self.assertEqual(self.run_request("delete", 2, client=Inconsistent).status, "pending")
        self.assertEqual(len(self.actions.calls), 2)

    def test_late_action_cannot_commit(self):
        budgets = []

        def delayed(request, budget):
            budgets.append(budget)
            self.now += 180
            return Evidence(request, self.actions.target, True, True, 2, 3, False)

        self.run_request("create", 1)
        self.actions.reset = delayed
        self.assertEqual(self.run_request("reset", 2).status, "pending")
        self.assertEqual(budgets, [180000])
        self.assertEqual(self.store().read().record.status, "active")
