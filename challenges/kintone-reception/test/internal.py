"""Synthetic invocation and short-lived Terraform checkpoint. Excluded from Lambda."""
from dataclasses import dataclass, field
from hashlib import sha256
import re
from time import monotonic

from infra.runtime import Dispatcher, ObjectStore, Refused, Reply, Request, Scope
from test.storage import DiskS3


@dataclass(frozen=True)
class Context:
    scope: Scope
    physical_id: str
    started: float = field(default_factory=monotonic)

    def get_remaining_time_in_millis(self):
        return 900000 - int(1000 * (monotonic() - self.started))


class InternalHandler:
    """Only a test coordinator can bind a store, action set and clock."""
    def __init__(self, store: ObjectStore, actions, clock):
        self.store = store
        self.actions = actions
        self.clock = clock

    def __call__(self, event: Request, context: Context) -> Reply:
        scope = self.store.scope
        if (type(event) is not Request or type(context) is not Context
                or type(event.scope) is not Scope or type(context.scope) is not Scope
                or event.scope != scope or context.scope != scope
                or context.physical_id != scope.physical_id()
                or self.actions.scope != scope
                or type(context.started) is not float or not 0 <= context.started <= monotonic()):
            raise Refused("unconfirmed internal invocation")
        return Dispatcher(self.store, self.actions, self.clock,
                          context.get_remaining_time_in_millis).handle(event)


class Checkpoint:
    """One synthetic blue readback per run, outside the durable operation ledger."""
    def __init__(self, directory, request, target):
        if (type(request) is not Request or request.operation != "create"
                or request.sequence != 1 or request.scope.team != "tc-reception-blue"
                or not re.fullmatch(r"[0-9a-f]{64}", target)):
            raise Refused("unexpected checkpoint")
        self.client = DiskS3(directory)
        self.loc = request.scope.location()
        self.loc["Key"] = self.loc["Key"].removesuffix("state.json") + target + "/create-1.tfstate"

    def save(self, raw):
        if not 0 < len(raw) <= 1024 * 1024:
            raise Refused("invalid checkpoint")
        result = self.client.put_object(**self.loc, Body=raw, IfNoneMatch="*",
                                        ServerSideEncryption="AES256")
        return (result["VersionId"], result["ETag"], sha256(raw).digest())

    def restore(self, receipt):
        obj = self.client.get_object(**self.loc)
        data = obj["Body"].read(1024 * 1024 + 1)
        if (obj.get("ServerSideEncryption") != "AES256" or not 0 < len(data) <= 1024 * 1024
                or (obj["VersionId"], obj["ETag"], sha256(data).digest()) != receipt):
            raise Refused("checkpoint mismatch, operator review required")
        return data
