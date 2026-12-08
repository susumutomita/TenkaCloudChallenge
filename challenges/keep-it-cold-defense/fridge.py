#!/usr/bin/env python3
"""Native AWS CLI operations against the isolated TenkaCloud Simulator only."""

import argparse
import base64
from datetime import datetime, timezone
import hashlib
import io
import ipaddress
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
from urllib.parse import urlsplit
import zipfile

ROOT = Path(__file__).resolve().parent
REGIONS = {"ap-northeast-1", "us-east-1", "us-west-2", "eu-west-1"}
NAME = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{0,63}")
PARAMETER = re.compile(r"/tc-keep-it-cold-defense-[a-z0-9]+(?:-[a-z0-9]+)*/setpoint")
MODE = "kitchen-service"
SESSION_KEY = re.compile(r"TCSIMASIA[A-Fa-f0-9]+")
NORMAL = {"operation": "read-temperature"}
UNSUPPORTED = {"operation": "unsupported-example"}


def simulator_settings(*, verify=False):
    """Fail closed before a command can use AWS profiles, proxies or real keys."""
    target = urlsplit(os.environ.get("FRIDGE_SIMULATOR_URL", ""))
    if (
        target.scheme != "http" or target.username or target.password or target.path
        or target.query or target.fragment or not target.hostname or not target.port
        or "%" in target.hostname or not ipaddress.ip_address(target.hostname).is_loopback
    ):
        raise ValueError("FRIDGE_SIMULATOR_URL must be an explicit numeric loopback HTTP URL")
    region = os.environ.get("FRIDGE_REGION", "ap-northeast-1")
    if region not in REGIONS:
        raise ValueError("FRIDGE_REGION is not a Simulator signing region")
    key = os.environ.get("AWS_ACCESS_KEY_ID", "")
    operator = key == "TCSIMOPERATOR"
    if ((not operator or not verify) and not SESSION_KEY.fullmatch(key)) or not os.environ.get("AWS_SECRET_ACCESS_KEY"):
        raise ValueError("Use only temporary Simulator credentials (operator only for verification)")
    if not operator and not os.environ.get("AWS_SESSION_TOKEN"):
        raise ValueError("The Simulator session token is missing")
    # Do not inherit AWS CLI profiles, endpoint overrides, plugin config, or proxy variables.
    env = {
        "PATH": os.environ.get("PATH", os.defpath),
        "AWS_CONFIG_FILE": os.devnull,
        "AWS_SHARED_CREDENTIALS_FILE": os.devnull,
        "AWS_EC2_METADATA_DISABLED": "true",
        "AWS_PAGER": "",
        "AWS_MAX_ATTEMPTS": "1",
        "AWS_ACCESS_KEY_ID": key,
        "AWS_SECRET_ACCESS_KEY": os.environ["AWS_SECRET_ACCESS_KEY"],
    }
    if not operator:
        env["AWS_SESSION_TOKEN"] = os.environ["AWS_SESSION_TOKEN"]
    return (os.environ["FRIDGE_SIMULATOR_URL"], region, env)


class Simulator:
    def __init__(self, *, verify=False):
        self.url, self.region, self.env = simulator_settings(verify=verify)

    def call(self, *args):
        result = subprocess.run(
            ["aws", "--endpoint-url", self.url, "--region", self.region, "--no-cli-pager",
             "--output", "json", "--cli-connect-timeout", "3", "--cli-read-timeout", "150", *args],
            env=self.env, check=False, capture_output=True, text=True, timeout=160,
        )
        if result.returncode:
            raise ValueError(f"Simulator refused {args[0]} {args[1]}; check the session and resource names")
        return json.loads(result.stdout) if result.stdout.strip() else {}

    def configuration(self, function):
        return self.call("lambda", "get-function-configuration", "--function-name", function)

    def invoke(self, function, request):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "response.json"
            meta = self.call("lambda", "invoke", "--function-name", function,
                             "--cli-binary-format", "raw-in-base64-out", "--payload",
                             json.dumps(request), str(output))
            if meta.get("FunctionError") or meta.get("StatusCode") != 200:
                raise ValueError("Controller did not return a successful invocation")
            return json.loads(output.read_text())


def package_release():
    """Canonical ZIP bytes for code update and independent readback."""
    artifact = io.BytesIO()
    entry = zipfile.ZipInfo("index.py", (2026, 12, 8, 0, 0, 0))
    entry.create_system = 3
    entry.external_attr = 0o100644 << 16
    with zipfile.ZipFile(artifact, "w") as archive:
        archive.writestr(entry, (ROOT / "release" / "index.py").read_bytes())
    return artifact.getvalue()


def code_hash(artifact):
    return base64.b64encode(hashlib.sha256(artifact).digest()).decode("ascii")


def grade(sim, function, parameter, mode, now=None):
    approved = code_hash(package_release())
    current = sim.configuration(function)
    parameter_value = sim.call("ssm", "get-parameter", "--name", parameter)
    mode_value = sim.call("ssm", "get-parameter", "--name", mode)
    reading = sim.invoke(function, NORMAL)
    denial = sim.invoke(function, UNSUPPORTED)
    repeated = sim.configuration(function)
    now = now or datetime.now(timezone.utc)

    try:
        observed = datetime.fromisoformat(reading["observedAt"])
        age = (now - observed).total_seconds()
        recent = -15 <= age <= 60
    except (KeyError, ValueError, TypeError, OverflowError):
        recent = False

    checks = {
        "approvedRelease": (
            current.get("CodeSha256") == repeated.get("CodeSha256") == approved
            and current.get("RevisionId") is not None
            and current.get("RevisionId") == repeated.get("RevisionId")
            and repeated.get("State") == "Active"
            and repeated.get("LastUpdateStatus") == "Successful"
            and repeated.get("Environment", {}).get("Variables", {}).get("SETPOINT_PARAMETER")
            == parameter
            and repeated.get("Environment", {}).get("Variables", {}).get("MODE_PARAMETER") == mode
        ),
        "maintenanceClosed": (
            mode_value.get("Parameter", {}).get("Value") == MODE
            and reading.get("readyForKitchenService") is True
        ),
        "protectedOperation": denial == {"ok": False, "status": "unsupported-operation"},
        "freshKitchenReading": (
            parameter_value.get("Parameter", {}).get("Value") == "4"
            and reading.get("ok") is True and reading.get("source") == "training-device"
            and reading.get("revision") == "coldroom-recovery-v1"
            and type(reading.get("setpointC")) is int and reading["setpointC"] == 4
            and type(reading.get("simulatedSampleC")) is int and reading["simulatedSampleC"] == 4
            and recent
        ),
    }
    return {"passed": all(checks.values()), "checks": checks}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("read", "cool", "mode", "close-maintenance", "deploy", "verify"))
    args = parser.parse_args()
    function = os.environ.get("FRIDGE_FUNCTION", "")
    parameter = os.environ.get("FRIDGE_PARAMETER", "")
    mode = os.environ.get("FRIDGE_MODE_PARAMETER", "")
    if (
        not NAME.fullmatch(function) or not PARAMETER.fullmatch(parameter)
        or mode != parameter.removesuffix("/setpoint") + "/operations-mode"
    ):
        raise ValueError("Set the three FRIDGE resource names from this team's deployment outputs")
    sim = Simulator(verify=args.action == "verify")

    if args.action == "read":
        payload = sim.invoke(function, NORMAL)
    elif args.action == "cool":
        sim.call("ssm", "put-parameter", "--name", parameter, "--type", "String",
                 "--value", "4", "--overwrite")
        payload = {"setpointC": 4}
    elif args.action == "mode":
        config = sim.call("ssm", "get-parameter", "--name", mode)
        payload = {"operationsMode": config["Parameter"]["Value"]}
    elif args.action == "close-maintenance":
        sim.call("ssm", "put-parameter", "--name", mode, "--type", "String",
                 "--value", MODE, "--overwrite")
        payload = {"operationsMode": MODE}
    elif args.action == "deploy":
        config = sim.configuration(function)
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory) / "release.zip"
            output.write_bytes(package_release())
            config = sim.call("lambda", "update-function-code", "--function-name", function,
                              "--revision-id", config["RevisionId"], "--zip-file", f"fileb://{output}")
        if config.get("CodeSha256") != code_hash(package_release()):
            raise ValueError("Simulator did not report the approved release digest")
        payload = {"deployed": True}
    else:
        payload = grade(sim, function, parameter, mode)
    print(json.dumps(payload, ensure_ascii=False, indent=2))
    return 1 if args.action == "verify" and not payload["passed"] else 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, ValueError, subprocess.TimeoutExpired) as e:
        raise SystemExit(str(e)) from None
