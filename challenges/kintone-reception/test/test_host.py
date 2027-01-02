from dataclasses import asdict, replace
import unittest

from host.reader import Identity, Published, Reader
from judge import Observation, ROSTER


OWNER = Identity("blue", 42, "organizer", 1)
START = Published(OWNER, 1, True, tuple(
    Observation(guest, True, False, True, True, True) for guest in ROSTER))
END = Published(OWNER, 2, True, tuple(
    Observation(guest, not guest.surprise, not guest.surprise, False, not guest.surprise, False)
    for guest in ROSTER))


class ReaderTests(unittest.TestCase):
    def test_only_project_visible_fields(self):
        start = Reader(OWNER, lambda: START).read()
        self.assertEqual(len(start.desk), 3)
        self.assertTrue(all(not ok for _, ok in start.events))
        self.assertNotIn("sakura", str(asdict(start)))
        end = Reader(OWNER, lambda: END).read()
        self.assertTrue(all(ok for _, ok in end.events))
        self.assertEqual(len(end.desk), 2)
        for hidden in ("nagi", "090-", "admin", "phrase", "settings"):
            self.assertNotIn(hidden, str(asdict(end)))

    def test_inconsistent_or_foreign_read_is_unconfirmed(self):
        for field, bad in [("team","green"), ("app",43), ("viewer","other"),
                           ("generation",2), ("generation",True)]:
            foreign = replace(START, identity=replace(OWNER, **{field: bad}))
            self.assertIsNone(Reader(OWNER, lambda: foreign).response())
        for bad in (replace(START, revision=True), replace(START, opened=False),
                    replace(START, rows=START.rows[:2]), replace(START, rows=START.rows[::-1]),
                    replace(START, rows=(replace(START.rows[0], named=1), *START.rows[1:]))):
            self.assertIsNone(Reader(OWNER, lambda: bad).response())
        self.assertIsNone(Reader(OWNER, lambda: None).response())
        def unavailable():
            raise TimeoutError

        self.assertIsNone(Reader(OWNER, unavailable).response())
