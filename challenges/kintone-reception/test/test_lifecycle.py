from dataclasses import replace
import unittest

from lifecycle import (FAILURES, Identity, State, apply_finish, apply_start, observe,
                       publish, release, removal_result, remove)
from judge import INITIAL

OWNER = Identity("blue", "mock", "organizer", "room-blue", "thread-blue")
OTHER = Identity("green", "mock", "organizer", "room-green", "thread-green")


def ready(owner=OWNER):
    creating = apply_start(State(owner))
    return apply_finish(creating, creating.generation)


def result(state, outcome="confirmed_absent"):
    return removal_result(state, state.generation, state.attempt, state.owner, outcome)


class LifecycleTest(unittest.TestCase):
    def test_play_reset_remove(self):
        state = ready()
        first = state.app
        self.assertFalse(observe(state, first)["complete"])
        fixed = dict(INITIAL, name=True, delete=False, special=False, phone=False)
        state = publish(state, first, fixed)
        self.assertTrue(observe(state, first)["complete"])
        self.assertEqual(state.generation, 1)
        pending = apply_start(state)
        self.assertEqual(apply_start(pending), pending)
        self.assertIsNone(observe(pending, first))
        state = apply_finish(pending, 2)
        self.assertIsNone(observe(state, first))
        self.assertFalse(any(ok for _, ok in observe(state, state.app)["events"]))
        pending = remove(state)
        self.assertTrue(release(pending).retained)
        verified = result(pending)
        self.assertTrue(verified.retained)
        self.assertFalse(release(verified).retained)

    def test_failed_creation_rolls_back(self):
        for reason in FAILURES:
            state = apply_finish(apply_start(State(OWNER)), 1, reason)
            self.assertIsNone(state.app)
            self.assertEqual(state.phase, "removing")
            cleaned = release(result(state))
            self.assertEqual(cleaned.error, reason)
            self.assertEqual(cleaned.phase, "rolled_back")
            self.assertEqual(apply_start(cleaned).phase, "creating")

    def test_reset_retry_and_queued_removal(self):
        broken = apply_finish(apply_start(ready()), 2, "interrupted")
        self.assertIsNone(broken.app)
        self.assertEqual(broken.error, "interrupted")
        pending = apply_start(broken)
        self.assertEqual(apply_finish(pending, 2), pending)
        self.assertEqual(apply_finish(pending, 3).phase, "ready")
        queued = remove(pending)
        self.assertEqual(queued.phase, "resetting")
        for reason in ("", "interrupted"):
            self.assertEqual(apply_finish(queued, 3, reason).phase, "removing")

    def test_mismatch_blocks_even_if_absence_reported(self):
        state = remove(ready())
        for field in ("team", "origin", "creator", "space", "thread"):
            other = replace(OWNER, **{field: "different"})
            blocked = removal_result(state, state.generation, 1, other, "confirmed_absent")
            self.assertEqual(blocked.error, "identity_mismatch")
            self.assertTrue(release(blocked).retained)

    def test_independent_failure_and_resume(self):
        blue, green = ready(), ready(OTHER)
        self.assertIsNone(observe(blue, green.app))
        self.assertEqual(publish(blue, green.app, dict(INITIAL, name=True)), blue)
        pending = remove(blue)
        old = pending.generation
        for attempt in range(1, 5):
            self.assertEqual(pending.attempt, attempt)
            pending = result(pending, "unknown")
        self.assertEqual(pending.phase, "remove_failed")
        self.assertIn(OWNER.space, pending.error)
        self.assertTrue(release(pending).retained)
        self.assertEqual(release(result(remove(green))).phase, "removed")
        retry = remove(pending)
        self.assertEqual(removal_result(retry, old, 1, OWNER, "confirmed_absent"), retry)
        self.assertEqual(release(result(retry)).phase, "removed")
