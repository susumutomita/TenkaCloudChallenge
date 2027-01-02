"""Local durable stand-in for a trusted external lifecycle receiver."""
from contextlib import contextmanager
from dataclasses import asdict, replace
from fcntl import flock, LOCK_EX, LOCK_NB
from hashlib import sha256
import json
from uuid import uuid4

from infra.coordination import Acknowledgment, Slot
from infra.runtime import Refused, Scope


class Registry:
    def __init__(self, directory):
        self.directory = directory

    def _path(self, scope):
        key = json.dumps(asdict(scope), sort_keys=True).encode()
        return self.directory / sha256(key).hexdigest()

    @contextmanager
    def exclusive(self, scope):
        # Hold a per-stack lock across separately committed phase changes.
        with self._path(scope).with_suffix(".lock").open("ab") as lock:
            flock(lock, LOCK_EX | LOCK_NB)
            yield

    def read(self, scope):
        data = json.loads(self._path(scope).read_bytes())
        data["scope"] = Scope(**data["scope"])
        if data["acknowledged"] is not None:
            ack = data["acknowledged"]
            ack["scope"] = Scope(**ack["scope"])
            data["acknowledged"] = Acknowledgment(**ack)
        return Slot(**data)

    def _commit(self, slot):
        path = self._path(slot.scope)
        pending = path.with_suffix(".pending")
        pending.write_text(json.dumps(asdict(slot)))
        pending.replace(path)

    def advance(self, before, after):
        transitions = {"reserved": "starting", "starting": "open",
                       "open": "sealed", "sealed": "retired"}
        if (self.read(before.scope) != before or after != replace(before, phase=transitions[before.phase])
                or (after.phase == "sealed" and not after.acknowledged)):
            raise Refused("invalid phase")
        self._commit(after)

    # Only the test lifecycle authority has these two operations.
    def reserve(self, scope, target, started):
        with self.exclusive(scope):
            if self._path(scope).exists():
                raise Refused("assignment already exists")
            slot = Slot(scope, target, uuid4().hex, started)
            self._commit(slot)
            return slot

    def acknowledge(self, ack):
        with self.exclusive(ack.scope):
            slot = self.read(ack.scope)
            if slot.phase != "open" or slot.acknowledged is not None:
                raise Refused("not awaiting a receipt")
            self._commit(replace(slot, acknowledged=ack))
