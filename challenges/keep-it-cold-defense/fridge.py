#!/usr/bin/env python3
"""Native AWS CLI operations against the isolated TenkaCloud Simulator only."""

import argparse
import ipaddress
import json
import os
import re
import subprocess
from urllib.parse import urlsplit

REGIONS = {"ap-northeast-1", "us-east-1", "us-west-2", "eu-west-1"}
PREFIX = re.compile(r"tc-keep-it-cold-defense-[a-z0-9]+(?:-[a-z0-9]+)*")
STORES = ("station", "harbor")
FIELDS = {
    "setpoint": tuple(str(x) for x in range(1, 9)),
    "control": ("local", "remote"),
    "alarm": ("enabled", "silenced"),
}
SESSION_KEY = re.compile(r"TCSIMASIA[A-Fa-f0-9]+")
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


    def read(self, path):
        return self.call("ssm", "get-parameter", "--name", path)["Parameter"]["Value"]

    def write(self, path, value):
        self.call("ssm", "put-parameter", "--name", path, "--value", value,
                  "--type", "String", "--overwrite")


def resource_prefix():
    prefix = os.environ.get("FRIDGE_PREFIX", "")
    if len(prefix) > 100 or not PREFIX.fullmatch(prefix):
        raise ValueError("Set FRIDGE_PREFIX from this team's deployment outputs")
    return "/" + prefix


def main():
    parser = argparse.ArgumentParser(description="Inspect and restore your team's refrigeration controls")
    verbs = parser.add_subparsers(dest="action", required=True)
    view = verbs.add_parser("inspect")
    view.add_argument("store", nargs="?", choices=STORES)
    backup = verbs.add_parser("reserve")
    backup.add_argument("destination", choices=(*STORES, "standby"))
    update = verbs.add_parser("set")
    update.add_argument("store", choices=STORES)
    update.add_argument("field", choices=FIELDS)
    update.add_argument("value")
    args = parser.parse_args()
    if args.action == "set" and args.value not in FIELDS[args.field]:
        parser.error(f"{args.field} accepts: {', '.join(FIELDS[args.field])}")
    prefix = resource_prefix()
    sim = Simulator()
    if args.action == "inspect":
        stores = (args.store,) if args.store else STORES
        result = {store: {
            "controls": {n: sim.read(f"{prefix}/{store}/{n}") for n in FIELDS},
            "observation": json.loads(sim.read(f"{prefix}/{store}/observation")),
        } for store in stores}
    elif args.action == "reserve":
        path = f"{prefix}/reserve-destination"
        sim.write(path, args.destination)
        result = {"requestedReserve": sim.read(path)}
    else:
        path = f"{prefix}/{args.store}/{args.field}"
        sim.write(path, args.value)
        result = {"store": args.store, "field": args.field, "saved": sim.read(path)}
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, subprocess.TimeoutExpired) as error:
        raise SystemExit(str(error)) from None
