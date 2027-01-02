"""Disabled lifecycle interface. Only the tests inject a synthetic object client."""
from dataclasses import dataclass, replace
import json
import re
from uuid import UUID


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


@dataclass(frozen=True)
class Snapshot:
    record: Record
    etag: str


def validate(record):
    if (type(record.epoch) is not int or record.epoch < 1
            or type(record.started) is not int or record.started < 0
            or record.operation not in ("create", "reset", "remove")
            or record.status not in ("active", "failed", "ready", "removed")):
        raise Refused("invalid lifecycle record")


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
        raw = result["Body"].read(4097)
        if len(raw) > 4096:
            raise Refused("oversized state")
        data = json.loads(raw)
        if data.pop("scope") != vars(self.scope):
            raise Refused("state belongs to a different stack")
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

    def create(self, now):
        return self._write(Record(self.scope, 1, "create", now, "active"), None)

    def acquire(self, previous, operation, now):
        old = previous.record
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
        return self._write(Record(self.scope, old.epoch + 1, operation, now, "active"), previous)

    def fail(self, lease, now):
        # This disabled design has no success path for provisioning or deletion.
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
