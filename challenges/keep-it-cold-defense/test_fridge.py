import os
from pathlib import Path
import subprocess
import sys
import unittest
from unittest.mock import patch

from fridge import simulator_settings, resource_prefix
from organizer.match import Match, Reserve, SCENARIOS, STORES, TICKS, sample


def controls(setpoint="4", control="local", alarm="enabled"):
    return {"setpoint":setpoint, "control":control, "alarm":alarm}


class MatchTests(unittest.TestCase):
    def test_idle_loses_inventory_and_cannot_pass(self):
        m = Match()
        for _ in range(TICKS):
            result = m.advance({"station": controls("70", "remote", "silenced"),
                                "harbor": controls("4", "remote", "enabled")})
        self.assertFalse(result["passed"])
        self.assertLess(result["score"], 12)

    def test_setpoint_only_is_not_recovery(self):
        m = Match()
        for _ in range(TICKS):
            result = m.advance({store: controls("4", "remote") for store in STORES})
        self.assertFalse(result["passed"])
        self.assertTrue(all(row["independentTemperatureC"] > 6 for row in result["stores"].values()))

    def test_prioritizing_hot_store_saves_more_and_passes(self):
        def play(first):
            m = Match()
            base = {"station": controls("70", "remote", "silenced"),
                    "harbor": controls("4", "remote")}
            for i in range(TICKS):
                if i == 0:
                    base[first] = controls()
                if i == 5:
                    base = dict.fromkeys(STORES, controls())
                result = m.advance(base)
            self.assertTrue(result["passed"])
            return result["score"]
        self.assertGreater(play("station"), play("harbor"))

    def test_missing_alarm_and_invalid_settings_fail(self):
        m = Match()
        for _ in range(TICKS):
            result = m.advance({"station": controls(alarm="silenced"), "harbor": controls("4.0")})
        self.assertFalse(result["passed"])
        self.assertEqual(result["stores"]["station"]["alarm"], "not-reporting")

    def test_fake_observation_does_not_score_and_matches_are_isolated(self):
        class Store:
            def read(self, path):
                return {"setpoint":"70","control":"remote","alarm":"silenced",
                        "observation":'{"stable":true}', "reserve-destination":"standby"}[path.rsplit("/", 1)[-1]]
            def write(self, path, value):
                pass
        left, right = Match(), Match()
        self.assertFalse(sample(Store(), "/team-one", left)["passed"])
        self.assertEqual(right.tick, 0)
        self.assertEqual(right.stores["station"].temp, 70)

    def test_qualifying_window_resets_when_one_store_regresses(self):
        m = Match()
        safe = dict.fromkeys(STORES, controls())
        for _ in range(25):
            result = m.advance(safe)
        self.assertTrue(result["passed"])
        result = m.advance({**safe, "station": controls(alarm="silenced")})
        self.assertFalse(result["passed"])
        for expected in (False, False, True):
            self.assertEqual(m.advance(safe)["passed"], expected)

    def test_reallocating_reserve_beats_every_fixed_destination(self):
        for scenario in SCENARIOS:
            def run(strategy):
                m = Match(scenario)
                dest = "standby" if strategy == "follow-notices" else strategy
                for _ in range(TICKS):
                    result = m.advance(dict.fromkeys(STORES, controls()), dest)
                    if strategy == "follow-notices":
                        for store, row in result["stores"].items():
                            if (row["event"] or "").startswith("upcoming-"):
                                dest = store
                self.assertTrue(result["passed"])
                return result["score"]
            with self.subTest(scenario=scenario):
                fixed_best = max(run(dest) for dest in ("standby", *STORES))
                self.assertGreater(run("follow-notices"), fixed_best)

    def test_reserve_cannot_cool_both_stores_or_teleport(self):
        reserve = Reserve()
        outcomes = [reserve.advance(dest) for dest in
                    ("station", "station", "harbor", "harbor", "bogus")]
        self.assertEqual(outcomes, ["standby", "station", "standby", "harbor", "standby"])

    def test_conditions_change_despite_permanent_control_fix(self):
        match = Match()
        settings = dict.fromkeys(STORES, controls())
        seen = {store: set() for store in STORES}
        for _ in range(TICKS):
            for store, reading in match.advance(settings)["stores"].items():
                if reading["event"]:
                    seen[store].add(reading["event"])
        self.assertIn("compressor-service", seen["station"])
        self.assertIn("cooling-capacity-drop", seen["harbor"])
        for store in STORES:
            self.assertIn("primary-capacity-restored", seen[store])

    def test_determinism_and_closed_match(self):
        a, b = Match(), Match()
        for _ in range(TICKS):
            settings = dict.fromkeys(STORES, controls())
            self.assertEqual(a.advance(settings), b.advance(settings))
        with self.assertRaises(ValueError):
            a.advance(settings)


class BoundaryTests(unittest.TestCase):
    def test_reject_non_loopback_and_non_team_identity(self):
        for target in ("https://s3.amazonaws.com", "http://localhost:8000",
                       "http://127.0.0.1:8080/path", "http://[::1%25eth0]:8000"):
            with patch.dict(os.environ, {"FRIDGE_SIMULATOR_URL":target}, clear=True):
                with self.assertRaises(ValueError):
                    simulator_settings()
        settings = {"FRIDGE_SIMULATOR_URL":"http://127.0.0.1:8000",
                    "AWS_ACCESS_KEY_ID":"TCSIMOPERATOR","AWS_SECRET_ACCESS_KEY":"synthetic",
                    "AWS_ENDPOINT_URL":"https://s3.amazonaws.com"}
        with patch.dict(os.environ, settings, clear=True):
            with self.assertRaises(ValueError):
                simulator_settings()
            self.assertNotIn("AWS_ENDPOINT_URL", simulator_settings(verify=True)[2])

    def test_prefix_cannot_be_outside_problem(self):
        with patch.dict(os.environ, {"FRIDGE_PREFIX":"another-team"}, clear=True):
            with self.assertRaises(ValueError):
                resource_prefix()

    def test_invalid_cli_fails_before_any_connection(self):
        p = subprocess.run([sys.executable, str(Path(__file__).with_name("fridge.py")),
                            "set","station","alarm","broken"], capture_output=True, text=True)
        self.assertEqual(p.returncode, 2)
        self.assertIn("alarm accepts", p.stderr)


if __name__ == "__main__":
    unittest.main()
