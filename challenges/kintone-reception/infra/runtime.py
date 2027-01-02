"""Disabled lifecycle interface. Only the tests inject a synthetic object client."""
from dataclasses import dataclass, replace
import json
import re
from typing import Literal, Protocol
from uuid import UUID


class MissingState(KeyError):
    """Only an explicit missing-key result from a trusted adapter."""


class Refused(RuntimeError):
    pass


@dataclass(frozen=True)
class Scope:
    account: str
    region: str
    team: str
    stack: str

    def __post_init__(self):
        if not (re.fullmatch(r"[0-9]{12}", self.account)
                and re.fullmatch(r"[a-z]{2}(-[a-z]+)+-[0-9]+", self.region)
                and re.fullmatch(r"tc-[a-z0-9]+(-[a-z0-9]+)+", self.team)
                and len(self.team) <= 100
                and re.fullmatch(r"[0-9a-f-]{36}", self.stack)
                and str(UUID(self.stack)) == self.stack):
            raise Refused("invalid stack identity")

    def physical_id(self):
        return "reception-" + self.stack

    def location(self):
        return dict(Bucket=f"tc-reception-{self.account}-{self.region}",
                    Key=f"teams/{self.team}/{self.stack}/state.json",
                    ExpectedBucketOwner=self.account)


@dataclass(frozen=True)
class Record:
    scope: Scope
    epoch: int
    operation: str
    started: int
    status: str
    sequence: int = 0
    target: str = ""
    observation: tuple = ()


@dataclass(frozen=True)
class Snapshot:
    record: Record
    etag: str


def validate(record):
    if (type(record.epoch) is not int or record.epoch < 1
            or type(record.started) is not int or record.started < 0
            or type(record.sequence) is not int or record.sequence < 0
            or (record.sequence and not re.fullmatch(r"[0-9a-f]{64}", record.target))
            or (not record.sequence and record.target != "")
            or record.operation not in ("create", "reset", "remove")
            or record.status not in ("active", "failed", "ready", "removed")):
        raise Refused("invalid lifecycle record")
    if record.sequence:
        if record.status == "active":
            if record.observation:
                raise Refused("uncommitted observation")
        else:
            action = "delete" if record.operation == "remove" else record.operation
            request = Request(record.scope, action, record.sequence)
            proof = Evidence(request, record.target, *record.observation)
            if proof.outcome(request, record.target) != record.status:
                raise Refused("inconsistent completion")


class ObjectStore:
    """One versioned key for both lease and state, with no list or delete API."""
    def __init__(self, client, scope):
        self.client = client
        self.scope = scope

    def _check_bucket(self):
        loc = self.scope.location()
        bucket = dict(Bucket=loc["Bucket"], ExpectedBucketOwner=loc["ExpectedBucketOwner"])
        if self.client.get_bucket_versioning(**bucket).get("Status") != "Enabled":
            raise Refused("bucket versioning required")
        public = self.client.get_public_access_block(**bucket)["PublicAccessBlockConfiguration"]
        if not all(public.get(k) is True for k in (
                "BlockPublicAcls", "IgnorePublicAcls", "BlockPublicPolicy", "RestrictPublicBuckets")):
            raise Refused("private bucket required")
        ownership = self.client.get_bucket_ownership_controls(**bucket)["OwnershipControls"]
        if ownership["Rules"] != [{"ObjectOwnership": "BucketOwnerEnforced"}]:
            raise Refused("bucket ownership required")
        config = self.client.get_bucket_encryption(**bucket)["ServerSideEncryptionConfiguration"]
        if (len(config["Rules"]) != 1
                or config["Rules"][0]["ApplyServerSideEncryptionByDefault"]["SSEAlgorithm"] != "AES256"):
            raise Refused("bucket encryption required")

    def read(self):
        self._check_bucket()
        # Access errors and missing keys must propagate. Only create uses IfNoneMatch.
        result = self.client.get_object(**self.scope.location())
        with result["Body"] as body:
            raw = body.read(4097)
        if len(raw) > 4096:
            raise Refused("oversized state")
        data = json.loads(raw)
        if data.pop("scope") != vars(self.scope):
            raise Refused("state belongs to a different stack")
        data["observation"] = tuple(data.get("observation", []))
        record = Record(scope=self.scope, **data)
        validate(record)
        return self._snapshot(record, result)

    @staticmethod
    def _snapshot(record, result):
        etag = result.get("ETag")
        if (not isinstance(etag, str) or not re.fullmatch(r'"[A-Za-z0-9-]+"', etag)
                or result.get("ServerSideEncryption") != "AES256"
                or not isinstance(result.get("VersionId"), str)
                or result["VersionId"] in ("", "null")):
            raise Refused("unconfirmed encrypted version")
        return Snapshot(record, etag)

    def _write(self, record, previous):
        validate(record)
        if record.scope != self.scope or (previous and previous.record.scope != self.scope):
            raise Refused("wrong scope")
        if previous and not re.fullmatch(r'"[A-Za-z0-9-]+"', previous.etag):
            raise Refused("missing conditional version")
        self._check_bucket()
        condition = {"IfMatch": previous.etag} if previous else {"IfNoneMatch": "*"}
        body = json.dumps({**vars(record), "scope": vars(record.scope)},
                          sort_keys=True, separators=(",", ":")).encode()
        result = self.client.put_object(**self.scope.location(), **condition,
                                        ServerSideEncryption="AES256", Body=body)
        return self._snapshot(record, result)

    def create(self, now, *, sequence=0, target=""):
        return self._write(Record(self.scope, 1, "create", now, "active", sequence, target), None)

    def acquire(self, previous, operation, now, *, sequence=None):
        old = previous.record
        if sequence is None:
            sequence = old.sequence
        if old.status == "active" and sequence != old.sequence:
            raise Refused("another request owns this operation")
        if now < old.started or old.status == "removed":
            raise Refused("unavailable state")
        if old.status == "active":
            if now - old.started <= 960 or operation != old.operation:
                raise Refused("lease in use")
        elif old.status == "failed":
            if operation not in (old.operation, "remove"):
                raise Refused("recover the failed operation first")
        elif operation not in ("reset", "remove"):
            raise Refused("already created")
        return self._write(Record(self.scope, old.epoch + 1, operation, now, "active",
                                  sequence, old.target), previous)

    def complete(self, lease, request, proof, now, remaining_ms):
        record = lease.record
        expected = "delete" if record.operation == "remove" else record.operation
        if (record.scope != self.scope or record.status != "active"
                or request != Request(self.scope, expected, record.sequence)
                or type(proof) is not Evidence):
            raise Refused("unconfirmed lease")
        deadline(record, now, remaining_ms)
        status = proof.outcome(request, record.target)
        facts = (proof.space, proof.app, proof.instances, proof.rows, proof.deleted)
        return self._write(replace(record, status=status, observation=facts), lease)

    def fail(self, lease, now):
        record = lease.record
        if type(now) is not int or record.status != "active" or not 0 <= now - record.started < 900:
            raise Refused("expired lease")
        return self._write(replace(record, status="failed"), lease)


def deadline(record, now, remaining_ms):
    elapsed = now - record.started
    if record.status != "active" or type(now) is not int or type(remaining_ms) is not int:
        raise Refused("invalid invocation")
    if elapsed < 0 or elapsed >= 900 or remaining_ms <= 0:
        raise Refused("expired invocation")
    limit = 180 if record.operation == "reset" else 780
    if elapsed >= limit or remaining_ms <= 120000:
        raise Refused("stop and retain state")


def failure_notice(scope, lease, now, remaining_ms):
    """Synthetic adapter result only. Never accept a destination or return a success."""
    if lease.record.scope != scope:
        raise Refused("wrong scope")
    try:
        deadline(lease.record, now, remaining_ms)
    except Refused as error:
        reason = str(error)
    else:
        reason = "official provider distribution unavailable"
    return {"Status": "FAILED", "PhysicalResourceId": scope.physical_id(), "Reason": reason}


def lifecycle(event, context):
    # No SDK client, callback URL handling, credentials, subprocess or live endpoint.
    # A Lambda return value alone would not acknowledge a CFN custom resource.
    raise Refused("official provider distribution and response adapter unavailable")


@dataclass(frozen=True)
class Request:
    """Internal only. The trusted dispatcher supplies one increasing sequence per stack."""
    scope: Scope
    operation: Literal["create", "reset", "delete"]
    sequence: int

    def __post_init__(self):
        if (not isinstance(self.scope, Scope) or type(self.sequence) is not int
                or not 1 <= self.sequence < 2**63 or self.operation not in ("create", "reset", "delete")):
            raise Refused("invalid internal request")


@dataclass(frozen=True)
class Reply:
    status: Literal["ready", "removed", "failed", "pending", "rejected"]
    sequence: int
    physical_id: str


@dataclass(frozen=True)
class Evidence:
    request: Request
    target: str
    space: bool
    app: bool
    instances: int
    rows: int
    deleted: bool

    def outcome(self, request, target):
        if (self.request != request or self.target != target
                or type(self.rows) is not int or type(self.instances) is not int):
            raise Refused("unconfirmed observation")
        if request.operation == "delete":
            if (self.deleted is True and self.space is False and self.app is False
                    and self.instances == 0 and self.rows == 0):
                return "removed"
            if (self.deleted is False and self.space is True and self.app is True
                    and self.instances > 0 and self.rows == 3):
                return "failed"
        elif (self.deleted is False and self.space is True and self.app is True
              and self.instances == 2 and self.rows == 3):
            return "ready"
        raise Refused("ambiguous outcome")


class Actions(Protocol):
    scope: Scope
    target: str

    def create(self, request: Request, budget_ms: int) -> Evidence: ...
    def reset(self, request: Request, budget_ms: int) -> Evidence: ...
    def delete(self, request: Request, budget_ms: int) -> Evidence: ...
    def inspect(self, request: Request, budget_ms: int) -> Evidence: ...


class Dispatcher:
    """Injected fixed actions only. The public Lambda entry point remains blocked."""
    def __init__(self, store: ObjectStore, actions: Actions, clock, remaining_ms):
        self.store = store
        self.actions = actions
        self.clock = clock
        self.remaining_ms = remaining_ms

    def _budget(self, record):
        now, left = self.clock(), self.remaining_ms()
        deadline(record, now, left)
        limit = 180 if record.operation == "reset" else 780
        return min(left - 120000, (record.started + limit - now) * 1000)

    def handle(self, request: Request) -> Reply:
        if type(request) is not Request:
            raise Refused("internal request required")
        scope = self.store.scope

        def reply(status):
            return Reply(status, request.sequence, scope.physical_id())

        if (request.scope != scope or self.actions.scope != scope
                or not re.fullmatch(r"[0-9a-f]{64}", self.actions.target)):
            return reply("rejected")
        operation = "remove" if request.operation == "delete" else request.operation
        try:
            if self.remaining_ms() <= 120000:
                return reply("pending")
            try:
                previous = self.store.read()
            except MissingState:
                previous = None
            now = self.clock()
            recover = False
            if previous is None:
                if request.sequence != 1 or operation != "create":
                    return reply("rejected")
                lease = self.store.create(now, sequence=1, target=self.actions.target)
            else:
                old = previous.record
                if old.target != self.actions.target:
                    return reply("rejected")
                if request.sequence == old.sequence:
                    if old.operation != operation:
                        return reply("rejected")
                    if old.status != "active":
                        return reply(old.status)
                    if now - old.started <= 960:
                        return reply("pending")
                    recover = True
                elif (request.sequence != old.sequence + 1 or old.status == "removed"
                      or operation == "create"):
                    return reply("rejected")
                elif old.status == "active":
                    return reply("pending")
                lease = self.store.acquire(previous, operation, now, sequence=request.sequence)

            # A prior invocation may have performed the effect without saving a receipt.
            # Reconciliation never repeats that effect. Uncertainty keeps the lease.
            budget = self._budget(lease.record)
            if recover:
                proof = self.actions.inspect(request, budget)
            elif operation == "create":
                proof = self.actions.create(request, budget)
            elif operation == "reset":
                proof = self.actions.reset(request, budget)
            else:
                proof = self.actions.delete(request, budget)
            committed = self.store.complete(lease, request, proof, self.clock(), self.remaining_ms())
            return reply(committed.record.status)
        except Exception:
            # Provider and client errors can contain sensitive input. Return no raw
            # exception, event, URI or roster. A new delivery reads the durable key.
            return reply("pending")
