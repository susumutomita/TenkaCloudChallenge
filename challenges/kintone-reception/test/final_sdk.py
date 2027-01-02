"""Fixed local inventory for the organizer rehearsal and paired Terraform test."""
from contextlib import closing
import sqlite3

from infra.cleanup import Item
from infra.runtime import Refused
from test.sdk_storage import SDKStorage


class FinalSDK(SDKStorage):
    """Synthetic directory of historical versions and markers after scoped retirement."""
    def __init__(self, path):
        super().__init__(path)
        self.entries = []
        self.owner = "kintone-reception"
        self.deleted = []
        self.present = True
        self.fail = None

    def get_bucket_tagging(self, **loc):
        self.check(**loc)
        return {"ResponseMetadata": {"HTTPStatusCode": 200},
                "TagSet": [{"Key": "Challenge", "Value": self.owner}]}

    def list_object_versions(self, MaxKeys, KeyMarker=None, VersionIdMarker=None, **loc):
        self.check(**loc)
        with closing(sqlite3.connect(self.path)) as db:
            rows = db.execute("SELECT key, version FROM versions ORDER BY key, version").fetchall()
        items = self.entries + [Item(key, str(v), False) for key, v in rows]
        start = 0
        if KeyMarker:
            start = [(v.key, v.version) for v in items].index((KeyMarker, VersionIdMarker)) + 1
        if self.fail == start:
            raise TimeoutError
        page = {"Name": loc["Bucket"], "IsTruncated": start + 1 < len(items),
                "ResponseMetadata": {"HTTPStatusCode": 200}}
        if start < len(items):
            v = items[start]
            page["DeleteMarkers" if v.marker else "Versions"] = [{
                "Key": v.key, "VersionId": v.version,
                "IsLatest": not any(i.key == v.key for i in items[:start])}]
            if page["IsTruncated"]:
                page.update(NextKeyMarker=v.key, NextVersionIdMarker=v.version)
        return page

    def delete_object(self, Key, VersionId, **loc):
        self.check(**loc)
        if not self.entries:
            return super().delete_object(Key=Key, VersionId=VersionId, **loc)
        item, = [i for i in self.entries if i.key == Key and i.version == VersionId]
        self.entries.remove(item)
        self.deleted.append(item)
        return dict(VersionId=VersionId, DeleteMarker=item.marker, ResponseMetadata={"HTTPStatusCode": 204})

    def delete_bucket(self, **loc):
        self.check(**loc)
        with closing(sqlite3.connect(self.path)) as db:
            remaining = db.execute("SELECT 1 FROM versions LIMIT 1").fetchone()
        if remaining or self.entries or not self.present:
            raise Refused("not empty")
        self.present = False
        return {"ResponseMetadata": {"HTTPStatusCode": 204}}
