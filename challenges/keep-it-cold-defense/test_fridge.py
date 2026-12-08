import importlib.util
import io
import os
from datetime import datetime, timezone
import unittest
from unittest.mock import Mock, call, patch
import zipfile

import fridge

SESSION_ENV = {
    "FRIDGE_SIMULATOR_URL": "http://127.0.0.1:4566",
    "AWS_ACCESS_KEY_ID": "TCSIMASIA" + "0" * 32,
    "AWS_SECRET_ACCESS_KEY": "test-only",
    "AWS_SESSION_TOKEN": "test-only",
}
NOW = datetime(2026, 12, 8, 0, 0, 10, tzinfo=timezone.utc)


class Client:
    digest = fridge.code_hash(fridge.package_release())
    revision = "initial"
    drift = False
    temp = "4"
    mode = "kitchen-service"
    ready = True
    reading_time = "2026-12-08T00:00:00+00:00"
    allow_other_operation = False

    def configuration(self, function):
        assert function == "controller"
        rev = self.revision
        if self.drift:
            self.revision = "changed"
        return {
            "RevisionId": rev, "CodeSha256": self.digest, "State": "Active",
            "LastUpdateStatus": "Successful",
            "Environment": {"Variables": {"SETPOINT_PARAMETER": "/fridge", "MODE_PARAMETER": "/mode"}},
        }

    def call(self, service, method, *args):
        if (service, method, args) == ("ssm", "get-parameter", ("--name", "/fridge")):
            return {"Parameter": {"Value": self.temp}}
        if (service, method, args) == ("ssm", "get-parameter", ("--name", "/mode")):
            return {"Parameter": {"Value": self.mode}}
        raise AssertionError("Unexpected capability")

    def invoke(self, function, request):
        assert function == "controller"
        if request != fridge.NORMAL:
            if self.allow_other_operation:
                return {"ok": True}
            return {"ok": False, "status": "unsupported-operation"}
        return {
            "ok": True, "revision": "coldroom-recovery-v1", "source": "training-device",
            "readyForKitchenService": self.ready,
            "setpointC": 4, "simulatedSampleC": 4, "observedAt": self.reading_time,
        }


class FridgeTest(unittest.TestCase):
    def test_releases_are_canonical_and_only_contain_the_approved_source(self):
        payload = fridge.package_release()
        self.assertEqual(payload, fridge.package_release())
        with zipfile.ZipFile(io.BytesIO(payload)) as archive:
            self.assertEqual(archive.namelist(), ["index.py"])
            self.assertEqual(archive.read("index.py"), (fridge.ROOT / "release/index.py").read_bytes())

    def test_only_simulator_sessions_and_loopback_are_allowed(self):
        with patch.dict(os.environ, {**SESSION_ENV, "AWS_PROFILE": "ignore-me",
                                    "HTTPS_PROXY": "http://not-local.invalid"}, clear=True):
            _, _, env = fridge.simulator_settings()
            self.assertNotIn("AWS_PROFILE", env)
            self.assertNotIn("HTTPS_PROXY", env)
        for url in ("https://lambda.ap-northeast-1.amazonaws.com", "http://localhost:4566",
                    "http://10.0.2.2:4566", "http://127.0.0.1:4566?region=other",
                    "http://username@127.0.0.1:4566", "http://127.0.0.1"):
            with self.subTest(url=url), patch.dict(os.environ, {**SESSION_ENV, "FRIDGE_SIMULATOR_URL": url}, clear=True):
                with self.assertRaises(ValueError):
                    fridge.simulator_settings()
        with patch.dict(os.environ, {**SESSION_ENV, "AWS_ACCESS_KEY_ID": "TCSIMOPERATOR"}, clear=True):
            with self.assertRaises(ValueError):
                fridge.simulator_settings()
            fridge.simulator_settings(verify=True)
        with patch.dict(os.environ, {**SESSION_ENV, "AWS_ACCESS_KEY_ID": "AKIAEXAMPLE"}, clear=True):
            with self.assertRaises(ValueError):
                fridge.simulator_settings(verify=True)

    def test_grade_needs_all_four_independent_observations(self):
        def result(client):
            return fridge.grade(client, "controller", "/fridge", "/mode", now=NOW)
        self.assertTrue(result(Client())["passed"])
        bad = [
            ("digest", "wrong", "approvedRelease"),
            ("drift", True, "approvedRelease"),
            ("mode", "maintenance", "maintenanceClosed"),
            ("ready", False, "maintenanceClosed"),
            ("allow_other_operation", True, "protectedOperation"),
            ("temp", "70", "freshKitchenReading"),
            ("reading_time", "2026-12-07T23:58:00+00:00", "freshKitchenReading"),
            ("reading_time", "2026-12-08T00:00:00", "freshKitchenReading"),
        ]
        for attr, value, check in bad:
            with self.subTest(attr=attr):
                client = Client()
                setattr(client, attr, value)
                actual = result(client)
                self.assertFalse(actual["passed"])
                self.assertFalse(actual["checks"][check])

    def test_approved_lambda_checks_setpoint_and_operating_mode(self):
        sdk = Mock()
        values = {"/fridge": "4", "/mode": "maintenance"}
        getter = sdk.client.return_value.get_parameter
        getter.side_effect = lambda *, Name: {"Parameter": {"Value": values[Name]}}
        spec = importlib.util.spec_from_file_location("release", fridge.ROOT / "release/index.py")
        release = importlib.util.module_from_spec(spec)
        with patch.dict("sys.modules", {"boto3": sdk}), patch.dict(os.environ, {"SETPOINT_PARAMETER": "/fridge", "MODE_PARAMETER": "/mode"}):
            spec.loader.exec_module(release)
            self.assertFalse(release.handler(fridge.UNSUPPORTED, None)["ok"])
            sdk.client.assert_not_called()
            reading = release.handler(fridge.NORMAL, None)
            self.assertEqual(getter.call_args_list, [call(Name="/fridge"), call(Name="/mode")])
            self.assertFalse(reading["readyForKitchenService"])
            self.assertEqual(reading["simulatedSampleC"], 4)
            values["/mode"] = "kitchen-service"
            self.assertTrue(release.handler(fridge.NORMAL, None)["readyForKitchenService"])
            values["/fridge"] = "70"
            self.assertFalse(release.handler(fridge.NORMAL, None)["ok"])
