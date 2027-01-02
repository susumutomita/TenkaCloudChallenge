from concurrent.futures import ThreadPoolExecutor
from dataclasses import replace
from threading import Barrier
import unittest

from judge import INITIAL, ROSTER
from observations import App
from operations import Store, FIXTURES


SCOPE = ("fixture", "local")
IDENTITY = dict(team="blue", origin="loopback", creator="operator", id="20",
                default_thread_id="30", app_id="42")
APP = App.from_report(IDENTITY)
LIVE = dict(IDENTITY, space=True, app=True, instances=2, ids=["20", "21", "22"],
            rows=[dict(title={"Value": g.key}, phone={"Value": g.phone},
                       tags={"Value": []},
                       category={"Value": "Surprise" if g.surprise else "Guest"})
                  for g in ROSTER])
GONE = dict(IDENTITY, deleted=True, space=False, app=False, instances=0,
            deletes=1, ids=None, rows=None)


class OperationTests(unittest.TestCase):
    def setUp(self):
        self.store = Store(*SCOPE)

    def start(self):
        lease = self.store.begin(SCOPE, APP, "create", 0)
        return self.store.finish(SCOPE, lease, 1, LIVE)

    def test_digest_and_version_before_allocation(self):
        for name, (version, data) in FIXTURES.items():
            for bad in ((version + "x", data), (version, data[:-1] + b"!")):
                with self.assertRaises(ValueError):
                    self.store.begin(SCOPE, APP, "create", 0, {**FIXTURES, name: bad})
                self.assertFalse(self.store.allocated)
        self.start()
        with self.assertRaises(ValueError):
            self.store.begin(SCOPE, APP, "remove", 1, {})
        self.assertEqual(self.store.read(SCOPE, APP).phase, "ready")

    def test_scope_and_every_owner_field(self):
        ready = self.start()
        for field in IDENTITY:
            wrong = App.from_report({**IDENTITY, field: "wrong"})
            with self.assertRaises(ValueError):
                self.store.begin(SCOPE, wrong, "remove", 2)
        with self.assertRaises(ValueError):
            self.store.read(("other", "local"), APP)
        with self.assertRaises(ValueError):
            self.store.begin(("fixture", "elsewhere"), APP, "reset", 2)
        self.assertEqual(self.store.read(SCOPE, APP), ready)

    def test_simultaneous_reset_only_one_winner(self):
        ready = self.start()
        barrier = Barrier(2)

        def attempt(_):
            barrier.wait(timeout=5)
            try:
                return self.store.begin(SCOPE, APP, "reset", 2)
            except ValueError:
                return None

        with ThreadPoolExecutor(2) as pool:
            winners = list(filter(None, pool.map(attempt, range(2))))
        self.assertEqual(len(winners), 1)
        with self.assertRaises(ValueError):
            self.store.publish(SCOPE, APP, ready.generation, INITIAL)
        timed_out = self.store.finish(SCOPE, winners[0], 182, LIVE)
        self.assertEqual(timed_out.phase, "reset_failed")
        retry = self.store.begin(SCOPE, APP, "reset", 183)
        self.assertEqual(self.store.finish(SCOPE, retry, 184, LIVE).phase, "ready")

    def test_deadlines_and_late_completion(self):
        lease = self.store.begin(SCOPE, APP, "create", 0)
        for t, expected in [(779, "running"), (780, "stop"), (900, "expired"),
                            (960, "expired"), (961, "stale"), (1020, "response_timeout")]:
            self.assertEqual(lease.status(t), expected)
        for t in (-1, float("nan"), 900, 960):
            with self.assertRaises(ValueError):
                self.store.finish(SCOPE, lease, t, LIVE)
        with self.assertRaises(ValueError):
            self.store.begin(SCOPE, APP, "create", 960)
        resumed = self.store.begin(SCOPE, APP, "create", 961)
        with self.assertRaises(ValueError):
            self.store.finish(SCOPE, lease, 962, LIVE)
        self.assertEqual(self.store.finish(SCOPE, resumed, 963, LIVE).generation, 1)

    def test_missing_or_ambiguous_evidence_keeps_state(self):
        self.start()
        lease = self.store.begin(SCOPE, APP, "remove", 2)
        for data in ({}, dict(GONE, deletes=2, deleted=False),
                     dict(GONE, deletes=3, rows=[{}]), dict(GONE, deletes=4, instances=1)):
            state = self.store.finish(SCOPE, lease, 3, data)
            self.assertTrue(state.retained)
        self.assertEqual(state.phase, "remove_failed")
        retry = self.store.begin(SCOPE, APP, "remove", 4)
        removed = self.store.finish(SCOPE, retry, 5, dict(GONE, deletes=5))
        self.assertEqual(removed.phase, "removed")
        self.assertFalse(self.store.allocated)

    def test_foreign_or_late_receipt_never_releases(self):
        for field in IDENTITY:
            self.assertEqual(APP.removal({**GONE, field: "wrong"}, 1), "identity_mismatch")
        for field in GONE:
            self.assertNotEqual(APP.removal({k: v for k, v in GONE.items() if k != field}, 1),
                                "confirmed_absent")
        self.start()
        lease = self.store.begin(SCOPE, APP, "remove", 2)
        stopped = self.store.finish(SCOPE, lease, 782, GONE)
        self.assertEqual(stopped.phase, "remove_failed")
        self.assertTrue(stopped.retained)

    def test_shared_allocation_survives_one_rollback(self):
        self.start()
        other = replace(APP, owner=replace(APP.owner, team="green", origin="green-mock"))
        lease = self.store.begin(SCOPE, other, "create", 2)
        state = self.store.finish(SCOPE, lease, 782, {})
        self.assertTrue(state.rollback and state.retained)
        cleanup = self.store.begin(SCOPE, other, "remove", 783)
        state = self.store.finish(SCOPE, cleanup, 784, dict(GONE, team="green", origin="green-mock"))
        self.assertEqual(state.phase, "rolled_back")
        self.assertTrue(self.store.allocated)
        self.assertEqual(self.store.read(SCOPE, APP).phase, "ready")
