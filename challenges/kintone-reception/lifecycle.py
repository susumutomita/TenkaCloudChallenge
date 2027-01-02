"""Immutable local Terraform lifecycle model. Events represent fictional observations."""
from dataclasses import dataclass, replace
from typing import Literal

from judge import INITIAL, simulate


@dataclass(frozen=True)
class Identity:
    team: str
    origin: str
    creator: str
    space: str
    thread: str

    def __post_init__(self):
        if not all((self.team, self.origin, self.creator, self.space, self.thread)):
            raise ValueError("Incomplete synthetic identity")


@dataclass(frozen=True)
class State:
    owner: Identity
    phase: Literal["new", "creating", "ready", "resetting", "reset_failed",
                   "removing", "remove_failed", "verified", "removed", "rolled_back"] = "new"
    generation: int = 0
    attempt: int = 0
    delete_attempts: int = 0
    queued: bool = False
    retained: bool = False
    error: str = ""
    rollback: bool = False
    published: tuple[bool, ...] = ()

    @property
    def app(self):
        if self.phase == "ready":
            return self.owner, self.generation
        return None


def publish(state, app, choices):
    if state.app is None or app != state.app:
        return state
    if choices.keys() != INITIAL.keys() or any(type(v) is not bool for v in choices.values()):
        raise ValueError("Invalid synthetic choices")
    return replace(state, published=tuple(choices[k] for k in INITIAL))


def observe(state, app):
    if state.app is None or app != state.app:
        return None
    return simulate(dict(zip(INITIAL, state.published, strict=True)))["result"]


def apply_start(state):
    if state.phase in ("new", "rolled_back"):
        return State(state.owner, "creating", state.generation + 1, retained=True)
    if state.phase in ("ready", "reset_failed"):
        return replace(state, phase="resetting", generation=state.generation + 1, error="")
    return state


def remove(state):
    if state.phase in ("creating", "resetting"):
        return replace(state, queued=True)
    if state.phase in ("ready", "reset_failed", "remove_failed"):
        return replace(state, phase="removing", attempt=1, error="",
                       generation=state.generation + 1)
    return state


# These are fixture labels. No connection, user input or authorization is involved.
FAILURES = ("missing_setup", "invalid_setup", "insufficient_rights",
            "missing_template", "partial_creation", "interrupted")


def apply_finish(state, generation, error=""):
    if state.phase not in ("creating", "resetting") or generation != state.generation:
        return state
    if error and error not in FAILURES:
        raise ValueError("Unknown outcome")
    rollback = bool(error and state.phase == "creating")
    if state.queued or rollback:
        return replace(state, phase="removing", queued=False, attempt=1,
                       error=error, rollback=rollback)
    return replace(state, phase="reset_failed" if error else "ready", error=error,
                   published=state.published if error else tuple(INITIAL.values()))


def removal_result(state, generation, attempt, observed, outcome):
    """Require the complete recorded identity even for confirmed prior removal."""
    if (state.phase != "removing" or generation != state.generation
            or attempt != state.attempt):
        return state
    if observed != state.owner:
        return replace(state, phase="remove_failed", error="identity_mismatch")
    if outcome == "confirmed_absent":
        return replace(state, phase="verified")
    if outcome not in ("still_present", "unknown"):
        raise ValueError("Unknown observation")
    if state.attempt == 4:  # first attempt plus three retries
        return replace(state, phase="remove_failed",
                       error=f"{outcome}: {state.owner.space}")
    return replace(state, attempt=attempt + 1)


def release(state):
    """Only this transition drops the fictional local state allocation."""
    if state.phase != "verified":
        return state
    return replace(state, phase="rolled_back" if state.rollback else "removed",
                   retained=False, published=())
