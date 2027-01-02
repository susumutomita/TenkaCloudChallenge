"""An isolated organizer rehearsal. No network or environment-derived configuration."""
from dataclasses import replace
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

from infra.cleanup import Blocked, End, Item, Removal, destroy, retire_team
from infra.runtime import Dispatcher, Refused, Request
from infra.s3_store import S3Store, prune_history
from test.final_sdk import FinalSDK
from test.storage import SCOPE
from test.test_dispatch import FixedActions


END = End(True, True, True, True)
GREEN = replace(SCOPE, team="tc-reception-green", stack=SCOPE.stack[:-1] + "2")


class DestroyTests(TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.client = FinalSDK(Path(tmp.name))
        self.blue = self.create(SCOPE)
        self.green = self.create(GREEN)
        self.store = self.blue.store

    def create(self, scope):
        actions = FixedActions(scope)
        store = S3Store(self.client, scope, actions.target)
        d = Dispatcher(store, actions, lambda: 10, lambda: 900000)
        self.assertEqual(d.handle(Request(scope, "create", 1)).status, "ready")
        return d

    def remove(self, dispatcher):
        store = dispatcher.store
        self.assertEqual(dispatcher.handle(Request(store.scope, "delete", 2)).status, "removed")
        terminal = store.read()
        prune_history(store, terminal)
        return retire_team(store, terminal)

    def history(self):
        blue, green = self.remove(self.blue), self.remove(self.green)
        self.assertTrue(self.client.present)
        def older(scope):
            key = scope.location()["Key"]
            return (Item(key, "marker", True), Item(key, "old", False))
        a, b = older(SCOPE), older(GREEN)
        self.client.entries = list(a+b)
        return replace(blue, remaining=a), replace(green, remaining=b)

    def test_team_delete_leaves_other_team_and_bucket(self):
        blue = self.remove(self.blue)
        self.assertEqual(self.green.store.read().record.status, "ready")
        with self.assertRaises(Refused):
            retire_team(self.green.store, blue.terminal)
        green = self.remove(self.green)
        self.assertTrue(self.client.present)
        self.assertEqual(destroy(self.store, END, (blue, green)), "removed")
        self.assertFalse(self.client.present)

    def test_all_pages_before_any_delete_and_report_all_teams(self):
        receipts = self.history()
        self.client.entries.extend([Item("teams/tc-reception-red/unrecognized", "5", False),
                                    Item(GREEN.location()["Key"], "unexpected", True),
                                    Item("foreign", "9", False)])
        with self.assertRaises(Blocked) as refusal:
            destroy(self.store, END, receipts)
        self.assertEqual(refusal.exception.teams, (GREEN.team, "tc-reception-red", "unknown"))
        self.assertFalse(self.client.deleted)
        self.assertTrue(self.client.present)

    def test_omitted_team_is_discovered_in_store(self):
        blue = self.remove(self.blue)
        with self.assertRaises(Blocked) as refusal:
            destroy(self.store, END, (blue,))
        self.assertEqual(refusal.exception.teams, (GREEN.team,))
        self.assertTrue(self.client.present)
        self.assertEqual(self.green.store.read().record.status, "ready")

    def test_unremoved_teams_prevent_all_deletion(self):
        proofs = tuple(Removal(d.store.read(), ()) for d in (self.blue, self.green))
        with self.assertRaises(Blocked) as refusal:
            destroy(self.store, END, proofs)
        self.assertEqual(refusal.exception.teams, (SCOPE.team, GREEN.team))
        self.assertFalse(self.client.deleted)
        self.assertTrue(self.client.present)

    def test_error_on_last_page_then_success_markers_last(self):
        proofs = self.history()
        self.client.fail = 3
        with self.assertRaises(Refused):
            destroy(self.store, END, proofs)
        self.assertFalse(self.client.deleted)
        self.client.fail = None
        self.assertEqual(destroy(self.store, END, proofs), "removed")
        self.assertEqual([i.marker for i in self.client.deleted], [False, False, True, True])
        self.assertFalse(self.client.present)

    def test_ownership_and_operator_confirmation(self):
        proofs = self.history()
        for field in vars(END):
            with self.assertRaises(Refused):
                destroy(self.store, replace(END, **{field: False}), proofs)
        for scope in (replace(SCOPE, account="000000000000"), replace(SCOPE, region="us-east-1")):
            with self.assertRaises(Refused):
                destroy(replace(self.store, scope=scope), END, proofs)
        self.client.owner = "other"
        with self.assertRaises(Refused):
            destroy(self.store, END, proofs)
        self.assertFalse(self.client.deleted)
        self.assertTrue(self.client.present)


    def test_duplicate_receipt_does_not_authorize_any_deletion(self):
        blue, green = self.history()
        before = tuple(self.client.entries)
        with self.assertRaises(Blocked) as refusal:
            destroy(self.store, END, (blue, green, blue))
        self.assertIn(SCOPE.team, refusal.exception.teams)
        self.assertEqual(tuple(self.client.entries), before)
        self.assertFalse(self.client.deleted)
        self.assertTrue(self.client.present)

    def test_receipt_with_wrong_scope_does_not_authorize_any_deletion(self):
        blue, green = self.history()
        wrong_scope = replace(GREEN, region="us-east-1")
        wrong_record = replace(green.terminal.record, scope=wrong_scope)
        wrong = replace(green, terminal=replace(green.terminal, record=wrong_record))
        before = tuple(self.client.entries)
        with self.assertRaises(Blocked) as refusal:
            destroy(self.store, END, (blue, wrong))
        self.assertIn(GREEN.team, refusal.exception.teams)
        self.assertEqual(tuple(self.client.entries), before)
        self.assertFalse(self.client.deleted)
        self.assertTrue(self.client.present)

    def test_inconsistent_inventory_cannot_start_deletion(self):
        proofs = self.history()
        before = tuple(self.client.entries)
        original = self.client.list_object_versions

        def inconsistent(**kwargs):
            page = original(**kwargs)
            if kwargs.get("KeyMarker"):
                # A contradictory listing cannot establish the latest version.
                for kind in ("Versions", "DeleteMarkers"):
                    for row in page.get(kind, []):
                        row["IsLatest"] = True
            return page

        with patch.object(self.client, "list_object_versions", side_effect=inconsistent):
            with self.assertRaises(Refused):
                destroy(self.store, END, proofs)
        self.assertEqual(tuple(self.client.entries), before)
        self.assertFalse(self.client.deleted)
        self.assertTrue(self.client.present)
