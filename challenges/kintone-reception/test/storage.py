"""Synthetic object clients. SQLite is only a local restart test fixture."""
from contextlib import closing
from io import BytesIO
import json
import sqlite3

from infra.runtime import MissingState, Scope
from tools.build import BUCKET

SCOPE = Scope("123456789012", "ap-northeast-1", "tc-reception-blue",
              "00000000-0000-4000-8000-000000000001")


class Conflict(Exception):
    pass


class SyntheticS3:
    """One synthetic bucket. Model only the six permitted methods."""
    def __init__(self):
        bucket = json.loads(BUCKET.read_bytes())["Resources"]["StateBucket"]["Properties"]
        self.versioning = bucket["VersioningConfiguration"]
        self.public = bucket["PublicAccessBlockConfiguration"]
        self.ownership = bucket["OwnershipControls"]
        # Map the CloudFormation property names to the S3 GetBucketEncryption response.
        self.encryption = {"Rules": [
            {"ApplyServerSideEncryptionByDefault": rule["ServerSideEncryptionByDefault"]}
            for rule in bucket["BucketEncryption"]["ServerSideEncryptionConfiguration"]
        ]}
        self.versions = {}

    def check(self, Bucket, ExpectedBucketOwner):
        if Bucket != SCOPE.location()["Bucket"] or ExpectedBucketOwner != SCOPE.account:
            raise PermissionError("foreign bucket")

    def get_bucket_versioning(self, **loc):
        self.check(**loc)
        return self.versioning

    def get_public_access_block(self, **loc):
        self.check(**loc)
        return {"PublicAccessBlockConfiguration": self.public}

    def get_bucket_ownership_controls(self, **loc):
        self.check(**loc)
        return {"OwnershipControls": self.ownership}

    def get_bucket_encryption(self, **loc):
        self.check(**loc)
        return {"ServerSideEncryptionConfiguration": self.encryption}

    def get_object(self, Key, **loc):
        self.check(**loc)
        latest = self.versions[Key][-1]
        return dict(latest, Body=BytesIO(latest["Body"]))

    def put_object(self, Key, Body, ServerSideEncryption, IfMatch=None, IfNoneMatch=None, **loc):
        self.check(**loc)
        versions = self.versions.get(Key, [])
        if ServerSideEncryption != "AES256":
            raise PermissionError("missing encryption")
        if versions:
            if IfMatch != versions[-1]["ETag"] or IfNoneMatch is not None:
                raise Conflict
        elif IfNoneMatch != "*" or IfMatch is not None:
            raise Conflict
        index = str(len(versions) + 1)
        receipt = dict(ETag='"version-' + index + '"', VersionId=index,
                       ServerSideEncryption=ServerSideEncryption)
        self.versions.setdefault(Key, []).append(dict(receipt, Body=Body))
        return receipt


class DiskS3(SyntheticS3):
    """Each call opens and closes a database. No lease or ETag cache in the client."""
    def __init__(self, directory):
        super().__init__()
        self.path = directory / "fixture.sqlite"
        with closing(sqlite3.connect(self.path)) as db:
            db.execute("""CREATE TABLE IF NOT EXISTS versions (
                key TEXT, version INTEGER, body BLOB, PRIMARY KEY(key, version))""")

    @staticmethod
    def receipt(version):
        return dict(ETag=f'"version-{version}"', VersionId=str(version),
                    ServerSideEncryption="AES256")

    def get_object(self, Key, **loc):
        self.check(**loc)
        with closing(sqlite3.connect(self.path)) as db:
            row = db.execute("SELECT version, body FROM versions WHERE key=? "
                             "ORDER BY version DESC LIMIT 1", (Key,)).fetchone()
        if row is None:
            raise MissingState()
        return dict(self.receipt(row[0]), Body=BytesIO(row[1]))

    def put_object(self, Key, Body, ServerSideEncryption, IfMatch=None, IfNoneMatch=None, **loc):
        self.check(**loc)
        if ServerSideEncryption != "AES256":
            raise PermissionError("missing encryption")
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("BEGIN IMMEDIATE")
            version = db.execute("SELECT max(version) FROM versions WHERE key=?",
                                 (Key,)).fetchone()[0] or 0
            if version:
                if IfMatch != self.receipt(version)["ETag"] or IfNoneMatch is not None:
                    raise Conflict
            elif IfNoneMatch != "*" or IfMatch is not None:
                raise Conflict
            db.execute("INSERT INTO versions VALUES (?,?,?)", (Key, version + 1, Body))
        return self.receipt(version + 1)
