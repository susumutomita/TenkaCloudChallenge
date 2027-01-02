"""Internal lifecycle boundary for one externally reserved stack.

All writers must use the same durable coordinator. Both production entry points
remain disabled. Nothing here creates an SDK client or acquires credentials.
"""
from dataclasses import dataclass, replace
from typing import ContextManager, Protocol

from infra.runtime import Dispatcher, MissingState, Record, Refused, Reply, Request, Scope, deadline
from infra.s3_store import S3Store, Version, _Gone, prune_history


@dataclass(frozen=True)
class Acknowledgment:
    """Independent lifecycle receiver's accepted terminal delivery."""
    scope: Scope
    target: str
    allocation: str
    physical_id: str
    sequence: int
    version_id: str
    etag: str
    accepted: bool
    writers_drained: bool


@dataclass(frozen=True)
class Slot:
    scope: Scope
    target: str
    allocation: str
    started: int
    phase: str = "reserved"
    acknowledged: Acknowledgment | None = None


class Coordinator(Protocol):
    """Trusted lock and durable CAS. No request can reserve or acknowledge."""
    def exclusive(self, scope: Scope) -> ContextManager: ...
    def read(self, scope: Scope) -> Slot: ...
    def advance(self, before: Slot, after: Slot) -> None: ...


def _bound(store, coordinator):
    slot = coordinator.read(store.scope)
    if (type(store) is not S3Store or not store.allocation or type(slot) is not Slot
            or slot.scope != store.scope or slot.target != store.target
            or slot.allocation != store.allocation or type(slot.started) is not int
            or slot.started < 0):
        raise Refused("unconfirmed reservation")
    return slot


def _advance(store, coordinator, slot, phase):
    updated = replace(slot, phase=phase)
    coordinator.advance(slot, updated)
    if _bound(store, coordinator) != updated:
        raise Refused("unconfirmed coordination")
    return updated


def _matches(slot, receipt):
    return (type(receipt) is Acknowledgment and receipt.scope == slot.scope
            and receipt.accepted is True and receipt.writers_drained is True
            and receipt.target == slot.target and receipt.allocation == slot.allocation
            and receipt.physical_id == slot.scope.physical_id()
            and type(receipt.sequence) is int and receipt.sequence > 1)


def _first(store, coordinator, slot):
    # The reservation is committed independently before the S3 write. There is
    # no absence inference from a denied GET. The first operation is a CAS put.
    lease = None
    if slot.phase == "reserved":
        slot = _advance(store, coordinator, slot, "starting")
    elif slot.phase == "starting":
        store._check_bucket()
        try:
            lease = store._load()
        except MissingState:
            pass
    else:
        raise Refused("no first-write reservation")
    if lease is None:
        lease = store.create(slot.started, sequence=1, target=slot.target)
    expected = Record(slot.scope, 1, "create", slot.started, "active", 1, slot.target)
    if lease.record != expected or lease.parent is not None or store.read() != lease:
        raise Refused("unconfirmed first version")
    return slot, lease


def deliver(dispatcher: Dispatcher, coordinator: Coordinator, request: Request) -> Reply:
    """First write or normal delivery, fenced by the same durable assignment."""
    store = dispatcher.store
    scope = store.scope
    if type(request) is not Request:
        raise Refused("internal request required")

    def reply(status):
        return Reply(status, request.sequence, scope.physical_id())

    if (request.scope != scope or dispatcher.actions.scope != scope
            or dispatcher.actions.target != store.target):
        return reply("rejected")
    try:
        with coordinator.exclusive(scope):
            slot = _bound(store, coordinator)
            if slot.phase in ("sealed", "retired"):
                ack = slot.acknowledged
                if (_matches(slot, ack) and request.operation == "delete"
                        and request.sequence == ack.sequence):
                    return reply("removed")
                return reply("rejected")
            if slot.phase == "open":
                return dispatcher.handle(request)
            if request.operation != "create" or request.sequence != 1 or slot.acknowledged:
                return reply("rejected")
            if dispatcher.remaining_ms() <= 120000:
                return reply("pending")
            slot, lease = _first(store, coordinator, slot)
            deadline(lease.record, dispatcher.clock(), dispatcher.remaining_ms())
            # A crash beyond this point permits inspection only, never another create.
            _advance(store, coordinator, slot, "open")
            budget = dispatcher._budget(lease.record)
            proof = dispatcher.actions.create(request, budget)
            result = store.complete(lease, request, proof, dispatcher.clock(), dispatcher.remaining_ms())
            return reply(result.record.status)
    except Exception:
        return reply("pending")


def _absent(store, ack):
    """Require both the version and the current object to be explicitly absent."""
    store._check_bucket()
    try:
        store._load(ack.version_id)
    except _Gone:
        try:
            store._load()
        except MissingState:
            return True
        raise Refused("unexpected current version")
    return False


def _retire(store, coordinator):
    slot = _bound(store, coordinator)
    ack = slot.acknowledged
    if slot.phase not in ("open", "sealed", "retired") or not _matches(slot, ack):
        raise Refused("missing external acknowledgment")
    if slot.phase == "retired":
        return _absent(store, ack)
    if slot.phase == "sealed" and _absent(store, ack):
        _advance(store, coordinator, slot, "retired")
        return True
    terminal = store.read()
    if (type(terminal) is not Version or terminal.version_id != ack.version_id
            or terminal.etag != ack.etag or terminal.record.sequence != ack.sequence
            or terminal.record.status != "removed" or terminal.record.operation != "remove"
            or terminal.record.observation != (False, False, 0, 0, True)):
        raise Refused("unverified deletion")
    if slot.phase == "open":
        # Durable and irreversible. Subsequent deliveries can only replay the
        # acknowledged deletion or be rejected, even after the key disappears.
        slot = _advance(store, coordinator, slot, "sealed")
    prune_history(store, terminal)
    if _bound(store, coordinator) != slot or store.read() != terminal:
        raise Refused("terminal version changed")
    result = store.client.delete_object(**slot.scope.location(), VersionId=terminal.version_id)
    if (result["ResponseMetadata"]["HTTPStatusCode"] != 204
            or result.get("VersionId") != terminal.version_id or result.get("DeleteMarker")
            or not _absent(store, ack)):
        raise Refused("retirement unconfirmed")
    _advance(store, coordinator, slot, "retired")
    return True


def retire(store: S3Store, coordinator: Coordinator) -> bool:
    """Separate maintenance invocation. Never list or delete a bucket."""
    try:
        with coordinator.exclusive(store.scope):
            return _retire(store, coordinator)
    except Exception:
        pass
    raise Refused("team retirement unconfirmed")
