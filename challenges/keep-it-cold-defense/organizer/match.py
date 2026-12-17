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
# Synthetic exercise conditions, not an attack replay. The host picks one shared
# timeline for all teams and does not distribute this file to participants.
SCENARIOS = {
    "station-first": {
        "station": (4, 12, "compressor-service"),
        "harbor": (11, 20, "cooling-capacity-drop"),
    },
    "harbor-first": {
        "station": (12, 20, "compressor-service"),
        "harbor": (5, 13, "cooling-capacity-drop"),
    },
}


class Reserve:
    def __init__(self):
        self.active = "standby"
        self.destination = "standby"

    def advance(self, requested):
        if requested not in (*STORES, "standby"):
            requested = "standby"
        if requested != self.destination:
            self.active = "standby"  # Neither store gets help during the move.
            self.destination = requested
        else:
            self.active = requested
        return self.active



@dataclass
class Store:
    temp: int  # Tenths of a degree, so deterministic across hosts.
    batches: int
    exposure: int = 0
    lost: int = 0
    stable: int = 0

    def advance(self, controls, pressure, reduced, reserve):
        target = controls["setpoint"]
        safe_control = target in FIELDS["setpoint"] and 2 <= int(target) <= 5
        local = controls["control"] == "local"
        alarm = controls["alarm"] == "enabled"
        # A staged fault causes loss of remote regulation; no attack traffic is generated.
        cooling = safe_control and (local or not pressure)
        if cooling and (not reduced or reserve):
            self.temp += max(-12, min(12, 10 * int(target) - self.temp))
        elif reserve:
            # Backup buys time, but cannot substitute for restored primary controls.
            self.temp += max(-8, min(8, 50 - self.temp))
        else:
            self.temp = min(300, self.temp + (7 if cooling else 10))
        self.exposure = self.exposure + max(0, self.temp - 60)
        self.lost = min(self.batches, self.exposure // 80)
        safe = cooling and not reduced and 20 <= self.temp <= 60 and local and alarm
        self.stable = self.stable + 1 if safe else 0
        return {
            "independentTemperatureC": self.temp / 10,
            "retainedBatches": self.batches - self.lost,
            "alarm": ("not-reporting" if not alarm else
                      "high-temperature" if self.temp > 60 else "normal"),
            "cooling": ("reduced" if cooling and reduced else
                        "running" if cooling else "not-regulating"),
            "stable": self.stable >= STABLE_TICKS,
        }


class Match:
    def __init__(self, scenario="station-first"):
        self.stores = {"station": Store(70, 18), "harbor": Store(40, 30)}
        self.tick = 0
        self.scenario = SCENARIOS[scenario]
        self.reserve = Reserve()

    def advance(self, controls, requested_reserve="standby"):
        if self.tick >= TICKS:
            raise ValueError("match already completed")
        self.tick += 1
        active = self.reserve.advance(requested_reserve)
        result = {}
        for store in STORES:
            start, end, notice = self.scenario[store]
            reduced = start <= self.tick < end
            event = (f"upcoming-{notice}" if start - 2 <= self.tick < start else
                     notice if reduced else "primary-capacity-restored" if self.tick == end else None)
            result[store] = self.stores[store].advance(
                controls[store], pressure=(store == "station" or self.tick >= 10),
                reduced=reduced, reserve=active == store,
            )
            result[store]["event"] = event
        return {"tick": self.tick, "totalTicks": TICKS, "stores": result,
                "reserve": {"active": active, "destination": self.reserve.destination,
                            "moving": active != self.reserve.destination},
                "score": sum(row["retainedBatches"] for row in result.values()),
                "passed": all(row["stable"] for row in result.values())}


def read_controls(sim, prefix):
    return {store: {field: sim.read(f"{prefix}/{store}/{field}") for field in FIELDS}
            for store in STORES}


def sample(sim, prefix, match):
    result = match.advance(read_controls(sim, prefix), sim.read(f"{prefix}/reserve-destination"))
    for store in STORES:
        observation = {**result["stores"][store], "tick": result["tick"],
                       "totalTicks": TICKS, "reserve": result["reserve"]}
        sim.write(f"{prefix}/{store}/observation", json.dumps(observation, sort_keys=True))
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--scenario", choices=SCENARIOS, default="station-first")
    args = parser.parse_args()
    prefix, sim = resource_prefix(), Simulator(verify=True)
    # Never use a participant session to originate observations.
    if sim.env["AWS_ACCESS_KEY_ID"] != "TCSIMOPERATOR":
        raise ValueError("The match runner requires a trusted Simulator operator session")
    match = Match(args.scenario)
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
