"""Check the reviewed application revision and live readings on the host, not in the guest."""

import json
import os
from datetime import datetime, timezone
from pathlib import Path
import re
import subprocess
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import fridge

# Deterministic ZIP of the reviewed one-line fix. No repaired source file is distributed.
REPAIRED_DIGEST = "ikLDAHyuHJVmBFLE1g/lF4YSKWCmTbkok+kL8PNZzxU="
ROLE_ARN = re.compile(r"arn:aws:iam::000000000000:role/[A-Za-z0-9_-]{1,64}")


def recent_reading(reading, sample, now):
    try:
        observed = datetime.fromisoformat(reading["observedAt"])
        age = (now - observed).total_seconds()
    except (KeyError, ValueError, TypeError, OverflowError):
        return False
    return (
        -15 <= age <= 60
        and reading.get("ok") is True and reading.get("source") == "training-device"
        and reading.get("revision") == "coldroom-recovery-v1"
        and type(reading.get("setpointC")) is int and reading["setpointC"] == 4
        and type(reading.get("simulatedSampleC")) is int and reading["simulatedSampleC"] == sample
    )


def grade(simulator, function, parameter, mode, role, now=None):
    checks = dict.fromkeys(
        ("repairedApplication", "maintenanceClosed", "protectedOperation", "freshKitchenReading"), False,
    )

    def reviewed(config):
        return (
            config.get("CodeSha256") == REPAIRED_DIGEST
            and isinstance(config.get("RevisionId"), str) and bool(config["RevisionId"])
            and config.get("State") == "Active"
            and config.get("LastUpdateStatus") == "Successful"
            and config.get("Role") == role
            and config.get("Runtime") == "python3.12"
            and config.get("Handler") == "index.handler"
            and config.get("Environment", {}).get("Variables") == {
                "SETPOINT_PARAMETER": parameter, "MODE_PARAMETER": mode,
            }
        )

    current = simulator.configuration(function)
    if not reviewed(current):
        return {"passed": False, "checks": checks}

    parameter_value = simulator.call("ssm", "get-parameter", "--name", parameter)
    mode_value = simulator.call("ssm", "get-parameter", "--name", mode)
    samples = (4, 3, 5)
    readings = []
    for sample in samples:
        # Stop before any invocation once a changed revision is visible.
        observed = simulator.configuration(function)
        if not reviewed(observed) or observed["RevisionId"] != current["RevisionId"]:
            return {"passed": False, "checks": checks}
        readings.append(simulator.invoke(function, {**fridge.NORMAL, "sampleC": sample}))
    unsupported = simulator.invoke(function, {"operation": "unsupported-example"})
    invalid = simulator.invoke(function, {**fridge.NORMAL, "sampleC": True})
    latest = simulator.configuration(function)
    now = now or datetime.now(timezone.utc)
    checks.update(
        repairedApplication=reviewed(latest) and latest["RevisionId"] == current["RevisionId"],
        maintenanceClosed=(
            mode_value.get("Parameter", {}).get("Value") == fridge.MODE
            and all(reading.get("readyForKitchenService") is True for reading in readings)
        ),
        protectedOperation=(
            unsupported == {"ok": False, "status": "unsupported-operation"}
            and invalid == {"ok": False, "status": "invalid-sample"}
        ),
        freshKitchenReading=(
            parameter_value.get("Parameter", {}).get("Value") == "4"
            and all(recent_reading(reading, sample, now) for sample, reading in zip(samples, readings))
        ),
    )
    return {"passed": all(checks.values()), "checks": checks}


def main():
    role = os.environ.get("FRIDGE_CONTROLLER_ROLE_ARN", "")
    if not ROLE_ARN.fullmatch(role):
        raise ValueError("Set FRIDGE_CONTROLLER_ROLE_ARN from the trusted deployment output")
    function, parameter, mode = fridge.target_names()
    result = grade(fridge.Simulator(verify=True), function, parameter, mode, role)
    print(json.dumps(result, ensure_ascii=False, indent=2))
    return 0 if result["passed"] else 1


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except (OSError, ValueError, subprocess.TimeoutExpired) as error:
        raise SystemExit(str(error)) from None
