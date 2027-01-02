"""S3 lifecycle records for an injected, trusted regional SDK client.

No SDK construction, environment lookup, endpoint selection or handler wiring.
Historical deletion is a separate maintenance operation. The terminal receipt
stays current so a replay can never bootstrap a second creation after pruning.
"""
from base64 import b64decode, b64encode
from dataclasses import dataclass, field, replace
import json
import re

from infra.runtime import MissingState, ObjectStore, Record, Refused, Scope, Snapshot, validate


@dataclass(frozen=True)
class Version(Snapshot):
    version_id: str
    parent: str | None


class _Gone(Exception):
    pass


def _version(value):
    if (type(value) is not str or value == "null" or not 1 <= len(value.encode()) <= 1024
            or not value.isprintable() or not value.strip()):
        raise Refused("invalid version identifier")
    return value


def _parent(metadata):
    encoded = metadata["previous"]
    if encoded == "-":
        return None
    return _version(b64decode(encoded, validate=True).decode())


def _link(version):
    return "-" if version is None else b64encode(_version(version).encode()).decode("ascii")


def _error(exc, code):
    response = getattr(exc, "response", {})
    return (response.get("Error", {}).get("Code") == code
            and response.get("ResponseMetadata", {}).get("HTTPStatusCode") == 404
            and "x-amz-delete-marker" not in response["ResponseMetadata"].get("HTTPHeaders", {}))


def _get(client, location, version):
    try:
        return client.get_object(**location, **({"VersionId": version} if version else {}))
    except Exception as exc:
        if version is None and _error(exc, "NoSuchKey"):
            raise MissingState() from None
        if version is not None and _error(exc, "NoSuchVersion"):
            raise _Gone() from None
    raise Refused("state read not confirmed")


def _transition(old, new):
    if old.status == "removed" or new.started < old.started:
        return False
    if new.status != "active":
        return old.status == "active" and new == replace(
            old, status=new.status, observation=new.observation)
    if new.epoch != old.epoch + 1:
        return False
    if old.status == "active":
        return (new.sequence == old.sequence and new.operation == old.operation
                and new.started - old.started > 960)
    return (new.sequence == old.sequence + 1 and new.operation in ("reset", "remove")
            and (old.status == "ready" or new.operation == "remove"))


@dataclass(frozen=True)
class S3Store(ObjectStore):
    """Boto-style adapter for one typed Dispatcher, one stack and one target."""
    client: object = field(repr=False)
    scope: Scope
    target: str
    allocation: str = ""

    def __post_init__(self):
        if (type(self.scope) is not Scope or type(self.target) is not str
                or not re.fullmatch("[0-9a-f]{64}", self.target)
                or type(self.allocation) is not str
                or (self.allocation and not re.fullmatch("[0-9a-f]{32}", self.allocation))):
            raise Refused("invalid binding")

    def _metadata(self, parent):
        data = {"previous": _link(parent)}
        if self.allocation:
            data["allocation"] = self.allocation
        return data

    def _check_bucket(self):
        region = self.scope.region
        endpoints = {f"https://s3.{region}.amazonaws.com"}
        if region == "us-east-1":
            endpoints.add("https://s3.amazonaws.com")
        if self.client.meta.region_name != region or self.client.meta.endpoint_url not in endpoints:
            raise Refused("unexpected SDK configuration")
        loc = self.scope.location()
        response = self.client.get_bucket_location(
            Bucket=loc["Bucket"], ExpectedBucketOwner=self.scope.account)
        location = response["LocationConstraint"]
        if {None: "us-east-1", "EU": "eu-west-1"}.get(location, location) != region:
            raise Refused("wrong bucket region")
        super()._check_bucket()

    def _encode(self, record):
        if (type(record) is not Record or record.scope != self.scope
                or record.target != self.target or not 1 <= record.sequence < 2**63
                or record.epoch < record.sequence or type(record.observation) is not tuple
                or (record.sequence == 1) != (record.operation == "create")):
            raise Refused("unbound lifecycle record")
        validate(record)
        raw = json.dumps({**vars(record), "scope": vars(self.scope)},
                         sort_keys=True, separators=(",", ":")).encode()
        if len(raw) > 4096:
            raise Refused("oversized state")
        return raw

    def _load(self, version=None):
        obj = _get(self.client, self.scope.location(), version)
        with obj["Body"] as stream:
            size = obj["ContentLength"]
            if (type(size) is not int or not 0 < size <= 4096 or obj.get("DeleteMarker")
                    or obj["ResponseMetadata"]["HTTPStatusCode"] != 200):
                raise Refused("invalid state response")
            raw = stream.read(4097)
        received = _version(obj["VersionId"])
        parent = _parent(obj["Metadata"])
        if ((version is not None and received != version) or received == parent
                or len(raw) != size or obj["Metadata"] != self._metadata(parent)):
            raise Refused("unconfirmed version")
        values = json.loads(raw)
        if values.pop("scope") != vars(self.scope) or type(values["observation"]) is not list:
            raise Refused("invalid state scope")
        values["observation"] = tuple(values["observation"])
        record = Record(self.scope, **values)
        if raw != self._encode(record) or (parent is None) != (
                record.epoch == 1 and record.status == "active"):
            raise Refused("unexpected record")
        return Version(record, self._snapshot(record, obj).etag, received, parent)

    def read(self):
        try:
            self._check_bucket()
            return self._load()
        except MissingState:
            if self.allocation:
                # Once admitted, disappearance is never permission to re-create.
                raise Refused("allocated state missing") from None
            raise MissingState() from None
        except Exception:
            pass
        raise Refused("state unavailable")

    def _write(self, record, previous):
        try:
            raw = self._encode(record)
            self._check_bucket()
            if previous is None:
                if record != Record(self.scope, 1, "create", record.started, "active", 1, self.target):
                    raise Refused("invalid first record")
                parent = None
                condition = {"IfNoneMatch": "*"}
            else:
                if (type(previous) is not Version or self._load() != previous
                        or not _transition(previous.record, record)):
                    raise Refused("stale or invalid predecessor")
                parent = previous.version_id
                condition = {"IfMatch": previous.etag}
            result = self.client.put_object(**self.scope.location(), **condition, Body=raw,
                                            ServerSideEncryption="AES256",
                                            Metadata=self._metadata(parent))
            receipt = Version(record, self._snapshot(record, result).etag,
                              _version(result["VersionId"]), parent)
            if result["ResponseMetadata"]["HTTPStatusCode"] == 200 and self._load() == receipt:
                return receipt
        except Exception:
            pass
        raise Refused("conditional write unconfirmed")


def prune_history(store: S3Store, terminal: Version) -> int:
    """Remove verified predecessors oldest first. Never delete the replay receipt."""
    try:
        if (type(store) is not S3Store or type(terminal) is not Version
                or terminal.record.status != "removed" or terminal.record.operation != "remove"
                or terminal.record.observation != (False, False, 0, 0, True)
                or store.read() != terminal):
            raise Refused("unverified removal")
        chain = []
        seen = {terminal.version_id}
        head = terminal
        while head.parent is not None:
            if head.parent in seen or len(chain) >= 128:
                raise Refused("unconfirmed history")
            try:
                prior = store._load(head.parent)
            except _Gone:
                # Completed pruning or an interrupted oldest-first pass.
                break
            if not _transition(prior.record, head.record):
                raise Refused("inconsistent history")
            seen.add(prior.version_id)
            chain.append(prior)
            head = prior
        for prior in reversed(chain):
            if store.read() != terminal:
                raise Refused("terminal state changed")
            result = store.client.delete_object(**store.scope.location(), VersionId=prior.version_id)
            if (result["ResponseMetadata"]["HTTPStatusCode"] != 204
                    or result.get("VersionId") != prior.version_id or result.get("DeleteMarker")):
                raise Refused("unconfirmed deletion")
            try:
                store._load(prior.version_id)
            except _Gone:
                continue
            raise Refused("version still present")
        if store.read() == terminal:
            return len(chain)
    except Exception:
        pass
    raise Refused("history cleanup unconfirmed")
