from dataclasses import asdict, replace
from itertools import product
import json
import unittest

from game import HELP, deploy, exchange, response, step
from judge import INITIAL
from lifecycle import apply_start
from local import FILES, WEB

FIXED = dict(INITIAL, name=True, phone=False, special=False, delete=False)


def command(game, action, value=None):
    return step(game, dict(action=action, revision=game.revision, value=value))


class ScoringTest(unittest.TestCase):
    def test_only_published_complete_answers(self):
        game = deploy()
        for name, phone, special, delete in product([True, False], repeat=4):
            choices = dict(INITIAL, name=name, phone=phone, special=special, delete=delete)
            draft = command(game, "save", choices)
            self.assertNotIn(game.phrase, json.dumps(response(draft)))
            updated = command(draft, "publish")
            result = response(updated)
            self.assertEqual("phrase" in result, choices == FIXED)
            if choices != FIXED:
                self.assertNotIn(game.phrase, json.dumps(result))
                self.assertFalse(command(updated, "submit", game.phrase).solved)
        self.assertIsNone(response(replace(game, state=apply_start(game.state))))

    def test_separate_teams_and_no_static_answer(self):
        a, b = deploy(), deploy()
        self.assertNotEqual(a.state.app, b.state.app)
        self.assertNotEqual(a.phrase, b.phrase)
        for name, _ in FILES.values():
            source = (WEB / name).read_text()
            self.assertNotIn(a.phrase, source)
            self.assertNotIn("TC{", source)
        a = command(command(a, "save", FIXED), "publish")
        self.assertNotIn(a.phrase, json.dumps(asdict(a.state)))
        self.assertNotIn(a.phrase, json.dumps(response(b)))
        failed, payload = exchange(a, dict(action="submit", revision=a.revision, value=b.phrase))
        self.assertFalse(failed.solved)
        self.assertNotIn("phrase", payload)
        self.assertFalse(response(b)["result"]["complete"])
        self.assertTrue(command(a, "submit", response(a)["phrase"]).solved)
        self.assertEqual(b.points, 100)
        reset = command(a, "reset")
        self.assertNotIn("phrase", response(reset))
        self.assertNotEqual(a.state.app, reset.state.app)

    def test_missing_mock_row_withholds_result_even_after_publish(self):
        current = command(command(deploy(), "save", FIXED), "publish")
        incomplete = replace(current, roster=current.roster[:-1])
        self.assertIsNone(response(incomplete))
        self.assertFalse(command(incomplete, "submit", current.phrase).solved)

    def test_costs_once_and_stale_retries(self):
        game = deploy()
        self.assertEqual(response(game)["hints"], {})
        for i, points in enumerate((90, 75, 50)):
            game = command(command(game, "hint", i), "hint", i)
            self.assertEqual(game.points, points)
            self.assertEqual(response(game)["hints"][i], HELP[i])
        request = dict(action="submit", revision=game.revision, value="wrong")
        game = step(game, request)
        self.assertEqual(step(game, request).points, 45)
        game = command(game, "reset")
        self.assertEqual(game.points, 45)
        for _ in range(10):
            game = command(game, "submit", "wrong")
        self.assertEqual(game.points, 0)
