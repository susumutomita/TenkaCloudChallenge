"""Local S3 response shapes around the existing transactional test fixture."""
import json
from contextlib import closing
from io import BytesIO
from types import SimpleNamespace
import sqlite3

from test.storage import DiskS3, SCOPE


class SDKError(Exception):
    def __init__(self, code, status, headers=None):
        super().__init__("synthetic private diagnostic")
        self.response = {"Error": {"Code": code}, "ResponseMetadata": {
            "HTTPStatusCode": status, "HTTPHeaders": headers or {}}}


class SDKStorage(DiskS3):
    def __init__(self, directory):
        super().__init__(directory)
        self.meta = SimpleNamespace(region_name=SCOPE.region,
                                    endpoint_url=f"https://s3.{SCOPE.region}.amazonaws.com")
        self.region = SCOPE.region
        self.calls = []

    def get_bucket_location(self, *, Bucket, ExpectedBucketOwner):
        self.check(Bucket, ExpectedBucketOwner)
        return {"LocationConstraint": self.region}

    def put_object(self, *, Bucket, ExpectedBucketOwner, Key, Body, Metadata,
                   ServerSideEncryption, IfMatch=None, IfNoneMatch=None):
        self.calls.append(("put", Key, IfMatch, IfNoneMatch))
        # Keep metadata and payload in the same fake transaction.
        data = json.dumps([Metadata, Body.decode()]).encode()
        result = super().put_object(Bucket=Bucket, ExpectedBucketOwner=ExpectedBucketOwner,
                                    Key=Key, Body=data, ServerSideEncryption=ServerSideEncryption,
                                    IfMatch=IfMatch, IfNoneMatch=IfNoneMatch)
        return dict(result, ResponseMetadata={"HTTPStatusCode": 200})

    def get_object(self, *, Bucket, ExpectedBucketOwner, Key, VersionId=None):
        self.check(Bucket, ExpectedBucketOwner)
        self.calls.append(("get", Key, VersionId))
        with closing(sqlite3.connect(self.path)) as db:
            if VersionId is None:
                row = db.execute("SELECT version, body FROM versions WHERE key=? "
                                 "ORDER BY version DESC LIMIT 1", (Key,)).fetchone()
            else:
                row = db.execute("SELECT version, body FROM versions WHERE key=? AND version=?",
                                 (Key, VersionId)).fetchone()
        if row is None:
            raise SDKError("NoSuchKey" if VersionId is None else "NoSuchVersion", 404)
        metadata, text = json.loads(row[1])
        data = text.encode()
        return dict(self.receipt(row[0]), Metadata=metadata, ContentLength=len(data),
                    Body=BytesIO(data), ResponseMetadata={"HTTPStatusCode": 200})

    def delete_object(self, *, Bucket, ExpectedBucketOwner, Key, VersionId):
        self.check(Bucket, ExpectedBucketOwner)
        self.calls.append(("delete", Key, VersionId))
        with closing(sqlite3.connect(self.path)) as db, db:
            db.execute("DELETE FROM versions WHERE key=? AND version=?", (Key, VersionId))
        return {"VersionId": VersionId, "ResponseMetadata": {"HTTPStatusCode": 204}}
