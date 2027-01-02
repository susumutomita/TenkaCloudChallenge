"""Local read-only role adapter. No credentials, transport or write capability."""
from dataclasses import asdict, dataclass
from secrets import token_hex
import re
from threading import Lock
from typing import Callable

from host.reader import Identity, Published, Reader
from judge import Guest, Observation, ROSTER


@dataclass(frozen=True)
class Publication:
    identity: Identity
    revision: int
    stage: str = "published"


@dataclass(frozen=True)
class Original:
    record: str
    guest: Guest


@dataclass(frozen=True)
class Visible:
    record: str
    name: str | None
    phone: str | None
    check_in: bool
    removable: bool


@dataclass(frozen=True)
class View:
    publication: Publication
    principal: str
    rows: tuple[Original, ...] | tuple[Visible, ...]
    complete: bool
    opened: bool


@dataclass(frozen=True)
class Reads:
    """Each method is bound to one trusted synthetic source before serving a page."""
    current: Callable[[], Publication]
    administrator: Callable[[], View]
    reception: Callable[[], View]


def same_identity(actual, expected):
    return (type(actual) is Identity and actual == expected
            and type(actual.app) is int and actual.app > 0
            and type(actual.generation) is int and actual.generation > 0
            and all(type(s) is str and s for s in (actual.team, actual.viewer)))


def check_publication(value, identity, floor):
    if (type(value) is not Publication or not same_identity(value.identity, identity)
            or type(value.revision) is not int or not floor <= value.revision <= 2**53 - 1
            or value.stage != "published"):
        raise ValueError("unconfirmed publication")


def index(view, publication, principal, kind):
    if (type(view) is not View or view.principal != principal or view.complete is not True
            or type(view.opened) is not bool or type(view.rows) is not tuple
            or view.publication != publication or (not view.opened and view.rows)):
        raise ValueError("inconsistent role read")
    check_publication(view.publication, publication.identity, publication.revision)
    result = {}
    for row in view.rows:
        if type(row) is not kind or type(row.record) is not str or row.record in result:
            raise ValueError("ambiguous record")
        result[row.record] = row
    return result


def combine(publication, ids, administrator, reception):
    originals = index(administrator, publication, "setup", Original)
    shown = index(reception, publication, "hinata", Visible)
    if not administrator.opened or set(originals) != set(ids) or not shown.keys() <= originals.keys():
        raise ValueError("unconfirmed roster")
    rows = []
    for record, expected in zip(ids, ROSTER, strict=True):
        guest = originals[record].guest
        if type(guest) is not Guest or guest != expected or type(guest.surprise) is not bool:
            raise ValueError("original changed")
        row = shown.get(record)
        if row is None:
            rows.append(Observation(guest, False, False, False, False, False))
            continue
        if (row.name not in (None, guest.key) or row.phone not in (None, guest.phone)
                or type(row.check_in) is not bool or type(row.removable) is not bool):
            raise ValueError("unconfirmed field")
        rows.append(Observation(guest, True, row.name is not None, row.phone is not None,
                                row.check_in, row.removable))
    return Published(publication.identity, publication.revision, reception.opened, tuple(rows))


class RoleJudge:
    """One synthetic deployment. The caller identity comes from the local harness."""
    def __init__(self, identity: Identity, ids: tuple[str, ...], reads: Reads, *, answer=None):
        if (not same_identity(identity, identity) or identity.viewer in ("setup", "hinata")
                or type(ids) is not tuple or len(ids) != len(ROSTER)
                or not all(type(i) is str and i for i in ids) or len(set(ids)) != len(ids)):
            raise ValueError("invalid fixture binding")
        self.identity = identity
        self.ids = ids
        self.reads = reads
        if answer is None:
            answer = "TC{" + token_hex(16) + "}"
        if type(answer) is not str or not re.fullmatch(r"TC\{[a-zA-Z0-9_-]{16,128}\}", answer):
            raise ValueError("invalid scoring binding")
        self._phrase = answer
        self._floor = 1
        self._lock = Lock()

    def _current(self):
        value = self.reads.current()
        check_publication(value, self.identity, self._floor)
        self._floor = value.revision
        return value

    def response(self, caller: Identity):
        if not same_identity(caller, self.identity):
            return None
        # Serialize observations so that an older delivery cannot roll back the floor.
        with self._lock:
            try:
                before = self._current()
                report = combine(before, self.ids, self.reads.administrator(), self.reads.reception())
                verdict = Reader(self.identity, lambda: report).read()
                if self._current() != before:
                    return None
                payload = asdict(verdict)
                if all(ok for _, ok in verdict.events):
                    payload["phrase"] = self._phrase
                return payload
            except Exception:
                # The adapter may have sensitive diagnostic text. Never echo it.
                return None

    def panel(self, caller: Identity):
        # The pinned panel displays observations only. Scoring is server-side.
        payload = self.response(caller)
        if payload is not None:
            payload.pop("phrase", None)
        return payload
