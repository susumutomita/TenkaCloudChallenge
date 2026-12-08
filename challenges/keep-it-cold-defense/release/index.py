"""Approved controller for the fictional training fridge. Reads two private exercise parameters."""

import os
from datetime import datetime, timezone

import boto3


def handler(event, context):
    if event != {"operation": "read-temperature"}:
        return {"ok": False, "status": "unsupported-operation"}

    ssm = boto3.client("ssm")
    value = ssm.get_parameter(Name=os.environ["SETPOINT_PARAMETER"])
    if value["Parameter"]["Value"] != "4":
        return {"ok": False, "status": "setpoint-outside-service-range"}

    mode = ssm.get_parameter(Name=os.environ["MODE_PARAMETER"])["Parameter"]["Value"]
    return {
        "ok": True,
        "readyForKitchenService": mode == "kitchen-service",
        "revision": "coldroom-recovery-v1",
        "source": "training-device",
        "setpointC": 4,
        "simulatedSampleC": 4,
        "observedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
    }
