from dataclasses import replace
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from infra.runtime import MissingState, ObjectStore, Refused, Request, lifecycle
from test.internal import Checkpoint, Context, InternalHandler
from test.storage import Conflict, DiskS3, SCOPE
from test.test_dispatch import FixedActions


class InternalTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name)
        self.actions = FixedActions()
        self.request = Request(SCOPE, "create", 1)
        self.context = Context(SCOPE, SCOPE.physical_id())
        self.now = 1

    def invoke(self, event, context):
        store = ObjectStore(DiskS3(self.path), SCOPE)
        return InternalHandler(store, self.actions, lambda: self.now)(event, context)

    def test_reject_foreign_context_and_untyped_input_before_dispatch(self):
        other = replace(SCOPE, team="tc-reception-green")
        for event, context in [
                (self.request, replace(self.context, scope=other)),
                (self.request, replace(self.context, physical_id="other")),
                (self.request, replace(self.context, started=float("inf"))),
                (replace(self.request, scope=other), self.context),
                (vars(self.request), self.context), (self.request, None)]:
            with self.assertRaises(Refused):
                self.invoke(event, context)
        with self.assertRaises(Refused):
            lifecycle(self.request, self.context)
        self.assertFalse(self.actions.calls)

    def test_low_budget_never_starts_work(self):
        with patch("test.internal.monotonic", return_value=self.context.started + 800):
            self.assertEqual(self.invoke(self.request, self.context).status, "pending")
        self.assertFalse(self.actions.calls)

    def test_unconfirmed_identity_requires_review_even_after_expiry(self):
        def unknown(request, budget):
            self.actions.calls.append(("unknown", budget))
            raise TimeoutError

        self.actions.create = unknown
        for self.now in (1, 10, 963, 1925):
            self.assertEqual(self.invoke(self.request, self.context).status, "pending")
        self.assertEqual([op for op, _ in self.actions.calls], ["unknown", "inspect", "inspect"])
        self.assertEqual(self.invoke(Request(SCOPE, "delete", 2), self.context).status, "pending")
        self.assertEqual(len(self.actions.calls), 3)

    def test_only_matching_immutable_checkpoint_can_recover(self):
        target = self.actions.target
        first = Checkpoint(self.path, self.request, target)
        receipt = first.save(b"synthetic-checkpoint")
        with self.assertRaises(Conflict):
            first.save(b"replacement")
        fresh = Checkpoint(self.path, self.request, target)
        self.assertEqual(fresh.restore(receipt), b"synthetic-checkpoint")
        for bad in (("2", *receipt[1:]), (receipt[0], "other", receipt[2]),
                    (*receipt[:2], b"changed")):
            with self.assertRaises(Refused):
                fresh.restore(bad)
        with self.assertRaises(MissingState):
            Checkpoint(self.path, self.request, "f" * 64).restore(receipt)
        with self.assertRaises(Refused):
            Checkpoint(self.path, Request(SCOPE, "delete", 2), target)
        with self.assertRaises(Refused):
            Checkpoint(self.path, replace(self.request, scope=replace(
                SCOPE, team="tc-reception-green")), target)
