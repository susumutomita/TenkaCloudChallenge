"""Trusted in-process mock operations. No CLI, network, file access or real artifacts."""
from dataclasses import dataclass, replace
from hashlib import sha256
from math import isfinite
from threading import Lock

from lifecycle import State, apply_finish, apply_start, publish, removal_result, remove, release
from observations import App

# Digests of short test strings, intentionally unrelated to executable archives.
PINS = {
    "terraform": ("1.14.3", "f2d48895a866205122bfecd438542eed496411ea2f8228d0ac7ca3f24c9866be"),
    "provider": ("0601d4748bef14a5b66bdd680e2cb289a0e6e6cc",
                 "75474c729a06dffc8eba08ee5ec383c9f046adf11af1fc61a30f2b47bbe08b71"),
}
FIXTURES = {name: (version, f"fixture:{name}:{version}".encode())
            for name, (version, _) in PINS.items()}


def verify(artifacts):
    if artifacts.keys() != PINS.keys():
        raise ValueError("missing or extra mock component")
    for name, (version, digest) in PINS.items():
        actual, data = artifacts[name]
        if actual != version or type(data) is not bytes or sha256(data).hexdigest() != digest:
            raise ValueError("unverified mock component")


@dataclass(frozen=True)
class Lease:
    app: App
    sequence: int
    started: float
    operation: str

    def status(self, now):
        elapsed = now - self.started
        if not isfinite(elapsed) or elapsed < 0:
            raise ValueError("clock moved backwards")
        if elapsed >= 17 * 60:
            return "response_timeout"
        if elapsed > 16 * 60:
            return "stale"
        if elapsed >= 15 * 60:
            return "expired"
        if elapsed >= (180 if self.operation == "reset" else 13 * 60):
            return "stop"
        return "running"


class Store:
    """One synthetic account/region. Never stores the scoring code or web session."""
    def __init__(self, account, region):
        self._scope = (account, region)
        self._guard = Lock()
        self._entries = {}
        self._leases = {}
        self._sequence = 0

    def _check(self, scope, app: App):
        if scope != self._scope:
            raise ValueError("wrong mock store")
        existing = self._entries.get(app.owner.team)
        if existing and existing[0] != app:
            raise ValueError("wrong mock owner")
        return existing[1] if existing else None

    def read(self, scope, app):
        with self._guard:
            return self._check(scope, app)

    @property
    def allocated(self):
        with self._guard:
            return bool(self._entries)

    def publish(self, scope, app, generation, settings):
        with self._guard:
            state = self._check(scope, app)
            if state is None or state.app != (app.owner, generation):
                raise ValueError("app unavailable")
            updated = publish(state, state.app, settings)
            self._entries[app.owner.team] = (app, updated)
            return updated

    def begin(self, scope, app, operation, now, artifacts=FIXTURES):
        verify(artifacts)
        if not isfinite(now) or now < 0:
            raise ValueError("invalid start time")
        with self._guard:
            state = self._check(scope, app)
            team = app.owner.team
            old = self._leases.get(team)
            if old:
                if old.status(now) not in ("stale", "response_timeout"):
                    raise ValueError("operation in progress")
                # Recover the interrupted operation only. Never start another creation.
                if old.operation != operation:
                    raise ValueError("resume interrupted operation first")
            elif operation == "create" and state is None:
                state = apply_start(State(app.owner))
            elif operation == "reset" and state and state.phase in ("ready", "reset_failed"):
                state = apply_start(state)
            elif operation == "remove" and state and state.phase in (
                    "ready", "reset_failed", "remove_failed", "removing"):
                state = remove(state)
            else:
                raise ValueError("unexpected operation")
            self._sequence += 1
            lease = Lease(app, self._sequence, now, operation)
            self._leases[team] = lease
            self._entries[team] = (app, state)
            return lease

    def finish(self, scope, lease, now, report):
        with self._guard:
            app = lease.app
            team = app.owner.team
            state = self._check(scope, app)
            if self._leases.get(team) != lease:
                raise ValueError("stale completion")
            status = lease.status(now)
            if status not in ("running", "stop"):
                raise ValueError(status)
            if lease.operation == "remove":
                if status == "stop":
                    state = replace(state, phase="remove_failed", error="interrupted")
                else:
                    state = replace(state, delete_attempts=state.delete_attempts + 1)
                    outcome = app.removal(report, state.delete_attempts)
                    owner = None if outcome == "identity_mismatch" else app.owner
                    state = removal_result(state, state.generation, state.attempt, owner, outcome)
            else:
                error = "interrupted"
                if status == "running":
                    try:
                        app.roster(report)
                        error = ""
                    except (TypeError, ValueError, KeyError, AttributeError):
                        error = "partial_creation"
                state = apply_finish(state, state.generation, error)
            if state.phase == "verified":
                state = release(state)
                del self._entries[team]
            else:
                self._entries[team] = (app, state)
            if not (lease.operation == "remove" and state.phase == "removing"):
                del self._leases[team]
            return state
