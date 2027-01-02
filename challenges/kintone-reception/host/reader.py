"""Synthetic host binding. Only a trusted fixture may construct the reader."""
from dataclasses import asdict, dataclass
from typing import Callable

from judge import Guest, Observation, ROSTER, judge


@dataclass(frozen=True)
class Identity:
    team: str
    app: int
    viewer: str
    generation: int


@dataclass(frozen=True)
class Published:
    identity: Identity
    revision: int
    opened: bool
    rows: tuple[Observation, ...]


@dataclass(frozen=True)
class Verdict:
    identity: Identity
    revision: int
    events: tuple[tuple[str, bool], ...]
    desk: tuple[tuple[str | None, bool, str | None, bool, bool], ...]


@dataclass(frozen=True)
class Reader:
    expected: Identity
    observe: Callable[[], Published]

    def read(self) -> Verdict:
        report = self.observe()
        if (type(report) is not Published or type(report.identity) is not Identity
                or report.identity != self.expected or type(report.identity.app) is not int
                or type(report.identity.generation) is not int
                or type(report.revision) is not int or report.revision < 0
                or type(report.opened) is not bool or type(report.rows) is not tuple
                or len(report.rows) != len(ROSTER)):
            raise ValueError("unconfirmed published context")
        for row in report.rows:
            if (type(row) is not Observation or type(row.guest) is not Guest
                    or type(row.guest.surprise) is not bool
                    or any(type(x) is not bool for x in (row.visible, row.named, row.number,
                                                         row.check_in, row.removable))
                    or (not report.opened and row.visible)
                    or (not row.visible and any((row.named, row.number, row.check_in, row.removable)))):
                raise ValueError("inconsistent observation")
        result = judge(report.opened, report.rows)
        if result is None:
            raise ValueError("unconfirmed roster")
        desk = tuple((r.guest.key if r.named else None, r.guest.surprise,
                      r.guest.phone if r.number else None, r.check_in, r.removable)
                     for r in report.rows if r.visible)
        return Verdict(self.expected, report.revision, tuple(result["events"]), desk)

    def response(self):
        try:
            return asdict(self.read())
        except Exception:
            return None
