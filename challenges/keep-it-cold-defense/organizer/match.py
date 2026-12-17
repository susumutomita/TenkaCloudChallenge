"""Trusted match runner: exercise-only physics, observations and outcome scoring."""

import argparse
from dataclasses import dataclass
import json
from pathlib import Path
import subprocess
import sys
import time

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from fridge import FIELDS, STORES, Simulator, resource_prefix  # noqa: E402

TICKS = 30
INTERVAL = 25
STABLE_TICKS = 3


@dataclass
class Store:
    temp: int  # Tenths of a degree, so deterministic across hosts.
    batches: int
    exposure: int = 0
    lost: int = 0
    stable: int = 0

    def advance(self, controls, pressure):
        target = controls["setpoint"]
        safe_control = target in FIELDS["setpoint"] and 2 <= int(target) <= 5
        local = controls["control"] == "local"
        alarm = controls["alarm"] == "enabled"
        # A staged fault causes loss of remote regulation; no attack traffic is generated.
        cooling = safe_control and (local or not pressure)
        if cooling:
            self.temp += max(-12, min(12, 10 * int(target) - self.temp))
        else:
            self.temp = min(300, self.temp + 10)
        self.exposure = self.exposure + max(0, self.temp - 60)
        self.lost = min(self.batches, self.exposure // 80)
        safe = cooling and 20 <= self.temp <= 60 and local and alarm
        self.stable = self.stable + 1 if safe else 0
        return {
            "independentTemperatureC": self.temp / 10,
            "retainedBatches": self.batches - self.lost,
            "alarm": ("not-reporting" if not alarm else
                      "high-temperature" if self.temp > 60 else "normal"),
            "cooling": "running" if cooling else "not-regulating",
            "stable": self.stable >= STABLE_TICKS,
        }


class Match:
    def __init__(self):
        self.stores = {"station": Store(70, 18), "harbor": Store(40, 30)}
        self.tick = 0

    def advance(self, controls):
        if self.tick >= TICKS:
            raise ValueError("match already completed")
        self.tick += 1
        result = {store: self.stores[store].advance(
            controls[store], pressure=(store == "station" or self.tick >= 10),
        ) for store in STORES}
        return {"tick": self.tick, "totalTicks": TICKS, "stores": result,
                "score": sum(row["retainedBatches"] for row in result.values()),
                "passed": all(row["stable"] for row in result.values())}


def read_controls(sim, prefix):
    return {store: {field: sim.read(f"{prefix}/{store}/{field}") for field in FIELDS}
            for store in STORES}


def sample(sim, prefix, match):
    result = match.advance(read_controls(sim, prefix))
    for store in STORES:
        observation = {**result["stores"][store], "tick": result["tick"],
                       "totalTicks": TICKS}
        sim.write(f"{prefix}/{store}/observation", json.dumps(observation, sort_keys=True))
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.parse_args()
    prefix, sim = resource_prefix(), Simulator(verify=True)
    # Never use a participant session to originate observations.
    if sim.env["AWS_ACCESS_KEY_ID"] != "TCSIMOPERATOR":
        raise ValueError("The match runner requires a trusted Simulator operator session")
    match = Match()
    start = time.monotonic()
    for tick in range(TICKS):
        deadline = start + tick * INTERVAL
        time.sleep(max(0, deadline - time.monotonic()))
        if time.monotonic() >= deadline + INTERVAL:
            raise RuntimeError("Sampling missed a full interval; discard the affected match")
        result = sample(sim, prefix, match)
        if time.monotonic() >= deadline + INTERVAL:
            raise RuntimeError("Sampling exceeded the interval; discard the affected match")
        print(json.dumps(result, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, RuntimeError, subprocess.TimeoutExpired) as error:
        raise SystemExit(str(error)) from None
