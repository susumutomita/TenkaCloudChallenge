from concurrent.futures import ThreadPoolExecutor
from contextlib import redirect_stderr, redirect_stdout
from dataclasses import replace
from io import StringIO
from itertools import product
import json
import unittest
from unittest.mock import patch

from host.roles import RoleJudge
from test.customization import verified_panel
from test.role_fixture import Fixture, IDS, OWNER, desk


def passing(identity=OWNER):
    fixture = Fixture(identity)
    fixture.show_publication(2, (True,) * 4)
    return fixture


class RoleJudgeTests(unittest.TestCase):
    def test_all_outcomes_require_publication_of_all_four(self):
        fixture = Fixture()
        fixture.draft = desk(replace(fixture.current, stage="draft"), (True,) * 4)
        self.assertNotIn("phrase", fixture.service.response(OWNER))
        for revision, fixes in enumerate(product((False, True), repeat=4), 2):
            fixture.show_publication(revision, fixes)
            result = fixture.service.response(OWNER)
            self.assertEqual(tuple(ok for _, ok in result["events"]), fixes)
            self.assertEqual("phrase" in result, all(fixes))
        phrase = result["phrase"]
        self.assertNotIn(phrase.encode(), verified_panel())
        self.assertNotIn(phrase, json.dumps(fixture.service.panel(OWNER)))
        self.assertNotIn("090-", str(result))
        self.assertNotIn("nagi", str(result))
        fixture.show_publication(18, (False,) * 4)
        self.assertNotIn("phrase", fixture.service.response(OWNER))

    def test_originals_must_match_by_record_identity_and_content(self):
        f = passing()
        a, b, c = f.admin.rows
        f.admin = replace(f.admin, rows=(b, a, c))
        self.assertIn("phrase", f.service.response(OWNER))
        for rows in ((a, b), (a, c), (a, b, c, c), (a, a, c), (a, b, replace(c, record="23")),
                     (replace(a, record=b.record), replace(b, record=a.record), c),
                     (a, b, replace(c, guest=replace(c.guest, surprise=False))),
                     (replace(a, guest=replace(a.guest, phone="")), b, c),
                     (a, replace(b, guest=replace(b.guest, key="other")), c)):
            f.admin = replace(f.admin, rows=rows)
            self.assertIsNone(f.service.response(OWNER))

    def test_partial_results_are_unknown_and_restrictions_are_incidents(self):
        f = passing()
        view = f.reception
        a, b = view.rows
        for rows in ((a, a), (a, b, replace(a, record="99")), (a, replace(b, name="other")),
                     (a, replace(b, phone="")), (a, replace(b, check_in=1))):
            f.reception = replace(view, rows=rows)
            self.assertIsNone(f.service.response(OWNER))
        for state, reason in ((replace(view, opened=False, rows=()), "closed"),
                              (replace(view, rows=(a,)), "queue"),
                              (replace(view, rows=(a, replace(b, name=None))), "queue"),
                              (replace(view, rows=(a, replace(b, check_in=False))), "stuck")):
            f.reception = state
            result = f.service.response(OWNER)
            self.assertEqual(result["events"][1], (reason, False))
            self.assertNotIn("phrase", result)

    def test_each_source_must_be_complete_current_and_correctly_scoped(self):
        for which in ("admin", "reception"):
            f = passing()
            view = getattr(f, which)
            for bad in (replace(view, complete=False), replace(view, principal="organizer"),
                        replace(view, principal="setup" if which == "reception" else "hinata")):
                setattr(f, which, bad)
                self.assertIsNone(f.service.response(OWNER))
            for bad in (replace(f.current, stage="draft"), replace(f.current, revision=1),
                        replace(f.current, identity=replace(OWNER, team="green")),
                        replace(f.current, identity=replace(OWNER, app=43)),
                        replace(f.current, identity=replace(OWNER, generation=2))):
                setattr(f, which, replace(view, publication=bad))
                self.assertIsNone(f.service.response(OWNER))
            setattr(f, which, view)
            self.assertIn("phrase", f.service.response(OWNER))

    def test_revision_changes_in_flight_and_rollback(self):
        f = passing()
        sequence = iter((f.current, replace(f.current, revision=3), f.current))
        service = RoleJudge(OWNER, IDS, replace(f.reads, current=lambda: next(sequence)))
        self.assertIsNone(service.response(OWNER))
        self.assertIsNone(service.response(OWNER))
        f.current = replace(f.current, stage="draft")
        f.admin = replace(f.admin, publication=f.current)
        f.reception = replace(f.reception, publication=f.current)
        self.assertIsNone(f.service.response(OWNER))

    def test_remount_and_cross_team_never_reuse_a_success(self):
        f = passing()
        original = f.service.response(OWNER)["phrase"]
        for identity in (replace(OWNER, team="green"), replace(OWNER, generation=2, app=43)):
            other = passing(identity)
            self.assertNotEqual(other.service.response(identity)["phrase"], original)
            self.assertIsNone(other.service.response(OWNER))
            self.assertIsNone(f.service.response(identity))
            f.current = other.current
            self.assertIsNone(f.service.response(OWNER))

    def test_no_caller_controls_sources_and_no_errors_are_disclosed(self):
        f = passing()
        seen = []

        def unavailable():
            seen.append(True)
            raise TimeoutError("synthetic diagnostic")

        out = StringIO()
        with redirect_stdout(out), redirect_stderr(out):
            for name in ("current", "administrator", "reception"):
                seen.clear()
                service = RoleJudge(OWNER, IDS, replace(f.reads, **{name: unavailable}))
                self.assertIsNone(service.response(None))
                self.assertIsNone(service.response(replace(OWNER, viewer="hinata")))
                self.assertIsNone(service.response(replace(OWNER, team="green")))
                self.assertFalse(seen)
                self.assertIsNone(service.response(OWNER))
                self.assertTrue(seen)
        self.assertEqual(out.getvalue(), "")

    def test_concurrent_panel_reads_never_enter_provisioning(self):
        f = passing()
        with patch("infra.runtime.Dispatcher.handle") as dispatch, ThreadPoolExecutor(4) as pool:
            responses = list(pool.map(f.service.panel, [OWNER] * 12))
            dispatch.assert_not_called()
        self.assertTrue(all(r == responses[0] and "phrase" not in r for r in responses))
