import unittest
from dataclasses import replace
from itertools import product

from judge import Observation, ROSTER, judge, simulate
from local import INITIAL


class JudgeTest(unittest.TestCase):
    def test_all_combinations(self):
        for fixes in product([False, True], repeat=4):
            n, h, k, s = fixes
            state = dict(INITIAL, special=not n, name=h, delete=not k, phone=not s)
            result = simulate(state)["result"]
            self.assertEqual(tuple(ok for _, ok in result["events"]), fixes)
            self.assertEqual(result["complete"], all(fixes))

    def test_damage_is_not_a_fix(self):
        rows = [Observation(g, not g.surprise, True, False, True, False) for g in ROSTER]
        self.assertTrue(judge(True, rows)["complete"])
        self.assertIsNone(judge(True, rows[:-1]))
        for i, guest in [(2, replace(ROSTER[2], surprise=False)), (0, replace(ROSTER[0], phone=""))]:
            altered = rows.copy()
            altered[i] = replace(rows[i], guest=guest)
            self.assertIsNone(judge(True, altered))
        for prop in ("visible", "named", "check_in"):
            altered = [rows[0], replace(rows[1], **{prop: False}), rows[2]]
            self.assertFalse(judge(True, altered)["complete"])

    def test_excessive_restrictions(self):
        for field, reason in [("open", "closed"), ("arrival", "stuck"), ("edit", "stuck")]:
            result = simulate(dict(INITIAL, name=True, **{field: False}))["result"]
            self.assertEqual(result["events"][1], (reason, False))
            self.assertFalse(result["events"][2][1])
