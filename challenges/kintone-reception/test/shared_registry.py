"""Local coordination model. A single synthetic bucket shares SQLite with its ledger."""
from contextlib import closing, contextmanager
from dataclasses import dataclass
import sqlite3
from uuid import uuid4

from infra.coordination import Slot
from infra.runtime import Refused
from test.coordinator import Registry
from test.sdk_storage import SDKStorage, SCOPE


@dataclass(frozen=True)
class Binding:
    account: str
    region: str
    bucket: str
    generation: str


class SharedRegistry(Registry):
    """Only the local fixture can transact over both allocation and storage."""

    @classmethod
    def provision(cls, directory):
        # Never adopt a database whose ownership or prior use is unknown.
        (directory / "fixture.sqlite").touch(exist_ok=False)
        client = SDKStorage(directory)
        binding = Binding(SCOPE.account, SCOPE.region, SCOPE.location()["Bucket"], uuid4().hex)
        with closing(sqlite3.connect(client.path)) as db, db:
            db.executescript("""
                CREATE TABLE authority (id INTEGER PRIMARY KEY CHECK(id=1),
                    account TEXT, region TEXT, bucket TEXT, generation TEXT, phase TEXT);
                CREATE TABLE members (stack TEXT PRIMARY KEY, key TEXT UNIQUE,
                    allocation TEXT UNIQUE, writer TEXT, retired INTEGER DEFAULT 0);
                CREATE TRIGGER removal BEFORE DELETE ON versions
                WHEN NOT EXISTS (SELECT 1 FROM authority, members
                    WHERE phase='open' AND key=OLD.key AND retired=0 AND writer IS NOT NULL)
                BEGIN SELECT RAISE(ABORT, 'no writer'); END;
                CREATE TRIGGER admission BEFORE INSERT ON versions
                WHEN NOT EXISTS (SELECT 1 FROM authority, members
                    WHERE phase='open' AND key=NEW.key AND retired=0 AND writer IS NOT NULL)
                BEGIN SELECT RAISE(ABORT, 'no writer'); END;
            """)
            db.execute("INSERT INTO authority VALUES(1,?,?,?,?,'open')", (binding.account, binding.region,
                                                                            binding.bucket, binding.generation))
        return cls(directory, binding)

    def __init__(self, directory, binding):
        super().__init__(directory)
        self.binding = binding

    @contextmanager
    def _transaction(self, scope=None):
        path = self.directory / "fixture.sqlite"
        with closing(sqlite3.connect(path.as_uri() + "?mode=rw", uri=True)) as db, db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("SELECT account,region,bucket,generation,phase FROM authority WHERE id=1").fetchone()
            if not row or Binding(*row[:4]) != self.binding:
                raise Refused("unverified generation")
            if scope and (scope.account != self.binding.account or scope.region != self.binding.region
                          or scope.location()["Bucket"] != self.binding.bucket or row[4] != "open"):
                raise Refused("wrong scope or closed")
            yield db, row[4]

    def reserve(self, scope, target, started):
        # A partial file commit can strand this reservation but cannot admit a
        # writer without the corresponding committed membership.
        with self._transaction(scope) as (db, _), super().exclusive(scope):
            if db.execute("SELECT 1 FROM members WHERE stack=?", (scope.stack,)).fetchone():
                raise Refused("duplicate stack")
            slot = Slot(scope, target, uuid4().hex, started)
            if self._path(scope).exists():
                raise Refused("existing assignment")
            self._commit(slot)
            db.execute("INSERT INTO members(stack,key,allocation) VALUES(?,?,?)",
                       (scope.stack, scope.location()["Key"], slot.allocation))
            return slot

    @contextmanager
    def exclusive(self, scope):
        with super().exclusive(scope):
            token = uuid4().hex
            with self._transaction(scope) as (db, _):
                slot = self.read(scope)
                if (slot.scope != scope or db.execute(
                        "UPDATE members SET writer=? WHERE stack=? AND key=? AND allocation=? "
                        "AND writer IS NULL AND retired=0",
                        (token, scope.stack, scope.location()["Key"], slot.allocation)).rowcount != 1):
                    raise Refused("writer unavailable")
            # A process lost here leaves a durable writer. No expiry can prove
            # a stopped process or an absent external effect.
            try:
                yield
            finally:
                with self._transaction(scope) as (db, _):
                    if db.execute("UPDATE members SET writer=NULL WHERE stack=? AND writer=?",
                                  (scope.stack, token)).rowcount != 1:
                        raise Refused("lost writer")

    def advance(self, before, after):
        super().advance(before, after)
        if after.phase == "retired":
            with self._transaction(after.scope) as (db, _):
                if (self.read(after.scope) != after or db.execute(
                        "UPDATE members SET retired=1 WHERE stack=? AND allocation=? "
                        "AND writer IS NOT NULL AND retired=0",
                        (after.scope.stack, after.allocation)).rowcount != 1):
                    raise Refused("retirement not committed")

    def seal(self):
        """Only an explicit last-team maintenance call can close admission."""
        with self._transaction() as (db, phase):
            if phase == "sealed":
                return self.binding
            if (phase != "open" or not db.execute("SELECT 1 FROM members LIMIT 1").fetchone()
                    or db.execute("SELECT 1 FROM members WHERE retired IS NOT 1 "
                                  "OR writer IS NOT NULL LIMIT 1").fetchone()):
                raise Refused("missing terminal proof")
            db.execute("UPDATE authority SET phase='sealed' WHERE id=1")
            return self.binding

    def finish(self, receipt):
        """Simulate an atomic empty-only removal. No SDK DeleteBucket call."""
        with self._transaction() as (db, phase):
            if (receipt != self.binding or phase not in ("sealed", "removed")
                    or db.execute("SELECT 1 FROM versions LIMIT 1").fetchone()):
                raise Refused("unconfirmed empty bucket")
            db.execute("UPDATE authority SET phase='removed' WHERE id=1")
            return "removed"

    def phase(self):
        with self._transaction() as (_, phase):
            return phase
