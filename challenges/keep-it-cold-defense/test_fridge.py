import io
import os
from datetime import datetime, timezone
from pathlib import Path
import tempfile
import types
import unittest
from unittest.mock import Mock, call, patch
import zipfile

import fridge
from organizer import verify

SESSION_ENV = {
    "FRIDGE_SIMULATOR_URL": "http://127.0.0.1:4566",
    "AWS_ACCESS_KEY_ID": "TCSIMASIA" + "0" * 32,
    "AWS_SECRET_ACCESS_KEY": "test-only",
    "AWS_SESSION_TOKEN": "test-only",
}
NOW = datetime(2026, 12, 8, 0, 0, 10, tzinfo=timezone.utc)
ROLE = "arn:aws:iam::000000000000:role/local-controller"
STARTER = (fridge.ROOT / "app/index.py").read_text(encoding="utf-8")
FIXED = STARTER.replace("    forwarded_c = None\n", "    forwarded_c = sample_c\n")


class Client:
    digest = verify.REPAIRED_DIGEST
    rev = "initial"
    drift = False
    temp = "4"
    mode = "kitchen-service"
    reading_time = "2026-12-08T00:00:00+00:00"
    allow_other_operation = False
    accept_bad_sample = False
    hardcode_sample = False
    role = ROLE

    def __init__(self):
        self.invocations = []

    def configuration(self, function):
        assert function == "controller"
        rev = self.rev
        if self.drift:
            self.rev = "changed"
        return {
            "RevisionId": rev, "CodeSha256": self.digest, "State": "Active",
            "Runtime": "python3.12", "Handler": "index.handler", "Role": self.role,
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
        self.invocations.append(request)
        if request["operation"] != fridge.NORMAL["operation"]:
            return {"ok": True} if self.allow_other_operation else {
                "ok": False, "status": "unsupported-operation",
            }
        if request["sampleC"] is True:
            return {"ok": True} if self.accept_bad_sample else {
                "ok": False, "status": "invalid-sample",
            }
        return {
            "ok": True, "revision": "coldroom-recovery-v1", "source": "training-device",
            "readyForKitchenService": self.mode == fridge.MODE, "setpointC": 4,
            "simulatedSampleC": 4 if self.hardcode_sample else request["sampleC"],
            "observedAt": self.reading_time,
        }


class FridgeTest(unittest.TestCase):
    def test_deploy_is_canonical_and_admits_only_the_starter_or_single_edit(self):
        with tempfile.TemporaryDirectory() as folder:
            source = Path(folder) / "app/index.py"
            source.parent.mkdir()
            with patch.object(fridge, "ROOT", source.parent.parent):
                for payload in (STARTER, FIXED):
                    source.write_text(payload, encoding="utf-8")
                    artifact = fridge.deployment_artifact()
                    self.assertEqual(artifact, fridge.deployment_artifact())
                    with zipfile.ZipFile(io.BytesIO(artifact)) as archive:
                        self.assertEqual(archive.namelist(), ["index.py"])
                        self.assertEqual(archive.read("index.py"), payload.encode())
                for payload in (FIXED + "\n# unrelated edit\n", FIXED.replace("forwarded_c = sample_c",
                                                                                 "forwarded_c = 4")):
                    source.write_text(payload, encoding="utf-8")
                    with self.assertRaisesRegex(ValueError, "reviewed training source"):
                        fridge.deployment_artifact()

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

    def test_grade_checks_repaired_revision_and_multiple_real_samples(self):
        def result(client):
            return verify.grade(client, "controller", "/fridge", "/mode", ROLE, now=NOW)

        good = Client()
        self.assertTrue(result(good)["passed"])
        self.assertEqual([request["sampleC"] for request in good.invocations[:3]], [4, 3, 5])
        for attr, value in (
            ("digest", fridge.code_hash(fridge.package_application(STARTER.encode()))),
            ("digest", "wrong"),
            ("role", ROLE + "-other"),
            ("drift", True),
        ):
            client = Client()
            setattr(client, attr, value)
            self.assertFalse(result(client)["checks"]["repairedApplication"])
            self.assertEqual(client.invocations, [])
        bad = [
            ("mode", "maintenance", "maintenanceClosed"),
            ("allow_other_operation", True, "protectedOperation"),
            ("accept_bad_sample", True, "protectedOperation"),
            ("hardcode_sample", True, "freshKitchenReading"),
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

    def test_starter_and_corrected_app_have_same_input_and_permission_contract(self):
        sdk = Mock()
        values = {"/fridge": "4", "/mode": "maintenance"}
        getter = sdk.client.return_value.get_parameter
        getter.side_effect = lambda *, Name: {"Parameter": {"Value": values[Name]}}
        with patch.dict("sys.modules", {"boto3": sdk}), patch.dict(
            os.environ, {"SETPOINT_PARAMETER": "/fridge", "MODE_PARAMETER": "/mode"},
        ):
            starter, fixed = types.ModuleType("starter"), types.ModuleType("fixed")
            exec(compile(STARTER, "approved starter", "exec"), starter.__dict__)
            exec(compile(FIXED, "approved one-line fixture", "exec"), fixed.__dict__)
            for module in (starter, fixed):
                self.assertEqual(module.handler({"operation": "unsupported-example"}, None)["status"],
                                 "unsupported-operation")
                self.assertEqual(module.handler({**fridge.NORMAL, "sampleC": True}, None)["status"],
                                 "invalid-sample")
            sdk.client.assert_not_called()
            self.assertEqual(starter.handler(fridge.NORMAL, None)["status"], "measurement-not-forwarded")
            getter.reset_mock()
            reading = fixed.handler({**fridge.NORMAL, "sampleC": 5}, None)
            self.assertEqual(getter.call_args_list, [call(Name="/fridge"), call(Name="/mode")])
            self.assertEqual(reading["simulatedSampleC"], 5)
            self.assertFalse(reading["readyForKitchenService"])
            values["/mode"] = "kitchen-service"
            self.assertTrue(fixed.handler(fridge.NORMAL, None)["readyForKitchenService"])
            values["/fridge"] = "70"
            self.assertFalse(fixed.handler(fridge.NORMAL, None)["ok"])
