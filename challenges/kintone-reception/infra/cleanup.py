"""Offline organizer boundary. No SDK construction, configuration or credentials."""
from dataclasses import dataclass
import re

from infra.runtime import MissingState, Record, Refused, Scope, validate
from infra.s3_store import S3Store, Version, _version, _Gone, prune_history


@dataclass(frozen=True)
class Item:
    key: str
    version: str
    marker: bool


@dataclass(frozen=True)
class Removal:
    """Trusted organizer evidence, never inferred from a listing or submitted by a player."""
    terminal: Version
    remaining: tuple[Item, ...]


@dataclass(frozen=True)
class End:
    organizer: bool
    tournament_over: bool
    writers_stopped: bool
    allocations_stopped: bool


def removed(terminal):
    if type(terminal) is not Version or type(terminal.record) is not Record:
        return False
    validate(terminal.record)
    _version(terminal.version_id)
    return (terminal.record.status == "removed"
            and terminal.record.operation == "remove"
            and terminal.record.observation == (False, False, 0, 0, True)
            and terminal.record.sequence > 1)


def retire_team(store, terminal):
    """One key after verified deletion and predecessor pruning. Never touch a bucket."""
    if (type(store) is not S3Store or not removed(terminal)
            or store.read() != terminal):
        raise Refused("team deletion unconfirmed")
    prune_history(store, terminal)
    response = store.client.delete_object(**store.scope.location(), VersionId=terminal.version_id)
    if (response.get("VersionId") != terminal.version_id or response.get("DeleteMarker")
            or response["ResponseMetadata"]["HTTPStatusCode"] != 204):
        raise Refused("unconfirmed team cleanup")
    try:
        store._load(terminal.version_id)
    except _Gone:
        try:
            store._load()
        except MissingState:
            return Removal(terminal, ())
    raise Refused("unconfirmed remaining history")


def inventory(client, loc):
    result, positions, versions = set(), set(), set()
    latest, active = set(), set()
    cursor = {}
    for _ in range(1000):
        page = client.list_object_versions(**loc, MaxKeys=1000, **cursor)
        if (page["Name"] != loc["Bucket"] or page["ResponseMetadata"]["HTTPStatusCode"] != 200
                or type(page["IsTruncated"]) is not bool or page.get("CommonPrefixes")
                or page.get("Prefix") or page.get("Delimiter") or page.get("EncodingType")):
            raise Refused("incomplete inventory")
        for name in ("Versions", "DeleteMarkers"):
            for row in page.get(name, []):
                key, version = row["Key"], _version(row["VersionId"])
                if type(key) is not str or (key, version) in versions:
                    raise Refused("ambiguous inventory")
                if type(row["IsLatest"]) is not bool or (row["IsLatest"] and key in latest):
                    raise Refused("ambiguous latest version")
                if row["IsLatest"]:
                    latest.add(key)
                    if name == "Versions":
                        active.add(key)
                versions.add((key, version))
                result.add(Item(key, version, name == "DeleteMarkers"))
        if not page["IsTruncated"]:
            if "NextKeyMarker" in page or "NextVersionIdMarker" in page:
                raise Refused("uncertain inventory")
            return result, active | ({item.key for item in result} - latest)
        position = page["NextKeyMarker"], _version(page["NextVersionIdMarker"])
        if position in positions or position not in versions:
            raise Refused("ambiguous pagination")
        positions.add(position)
        cursor = dict(KeyMarker=position[0], VersionIdMarker=position[1])
    raise Refused("inventory limit")


def team(key):
    match = re.match(r"teams/(tc-[a-z0-9-]{1,97})/", key)
    return match[1] if match else "unknown"


class Blocked(Refused):
    def __init__(self, teams):
        self.teams = tuple(sorted(teams))
        super().__init__("No deletion. Unconfirmed teams " + ", ".join(self.teams))


def destroy(store, end, receipts):
    """Trusted organizer-only invocation. All receipts come from an independent operator."""
    if (type(end) is not End or not all(value is True for value in vars(end).values())
            or type(store) is not S3Store or type(receipts) is not tuple or not receipts):
        raise Refused("offline organizer confirmation required")
    try:
        return _destroy(store, receipts)
    except Blocked:
        raise
    except Exception:
        pass
    raise Refused("cleanup unconfirmed, reconcile before retry")


def _owned(client, loc):
    tags = client.get_bucket_tagging(**loc)
    return (tags["ResponseMetadata"]["HTTPStatusCode"] == 200
            and [entry["Value"] for entry in tags["TagSet"] if entry["Key"] == "Challenge"]
            == ["kintone-reception"])


def _destroy(store, receipts):
    client = store.client
    loc = store.scope.location()
    del loc["Key"]
    store._check_bucket()
    if not _owned(client, loc):
        raise Refused("unverified challenge")
    actual, active = inventory(client, loc)
    expected, keys, blocked = set(), set(), set()
    for proof in receipts:
        if type(proof) is not Removal or type(proof.terminal) is not Version:
            blocked.add("unknown")
            continue
        scope = proof.terminal.record.scope
        key = scope.location()["Key"]
        if (type(scope) is not Scope or scope.account != store.scope.account
                or scope.region != store.scope.region or key in keys or not removed(proof.terminal)
                or type(proof.remaining) is not tuple):
            blocked.add(scope.team)
            continue
        keys.add(key)
        for item in proof.remaining:
            if (type(item) is not Item or item.key != key or type(item.marker) is not bool
                    or item in expected or _version(item.version) != item.version):
                blocked.add(scope.team)
                continue
            expected.add(item)
    blocked.update(team(key) for key in active)
    blocked.update(team(i.key) for i in actual ^ expected)
    if blocked:
        raise Blocked(blocked)
    # Retain markers until the associated history has gone. No bulk/key deletion.
    for item in sorted(actual, key=lambda i: (i.marker, i.key, i.version)):
        reply = client.delete_object(**loc, Key=item.key, VersionId=item.version)
        if (reply["ResponseMetadata"]["HTTPStatusCode"] != 204
                or reply["VersionId"] != item.version or reply.get("DeleteMarker", False) is not item.marker):
            raise Refused("version removal uncertain")
    store._check_bucket()
    if not _owned(client, loc) or inventory(client, loc) != (set(), set()):
        raise Refused("remaining history")
    if client.delete_bucket(**loc)["ResponseMetadata"]["HTTPStatusCode"] != 204:
        raise Refused("bucket removal uncertain")
    return "removed"
