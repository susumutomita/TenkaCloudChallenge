"""Check the rendered stack and exercise the object protocol without an AWS SDK."""
import ast
from dataclasses import replace
from io import BytesIO
import json
import unittest

from infra import judge_handler
from infra.runtime import ObjectStore, Refused, Scope, deadline, failure_notice, lifecycle
from tools.build import BUCKET, LIMIT, ROOT, STACK, stack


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


class DesignTests(unittest.TestCase):
    def test_templates_block_every_allowed_input(self):
        self.assertEqual(STACK.read_bytes(), stack())
        for path in (STACK, BUCKET):
            self.assertLessEqual(path.stat().st_size, LIMIT)
            template = json.loads(path.read_bytes())
            guard = template["Rules"]["NotReleased"]["Assertions"][0]["Assert"]
            param, required = guard["Fn::Equals"]
            delivery = template["Parameters"][param["Ref"]]
            self.assertEqual(delivery["AllowedValues"], ["disabled"])
            self.assertNotIn(required, delivery["AllowedValues"])
            self.assertNotIn("Outputs", template)
        self.assertFalse((ROOT / "metadata.json").exists())

    def test_handlers_and_service_deadlines(self):
        resources = json.loads(STACK.read_bytes())["Resources"]
        self.assertEqual(set(resources), {"LifecycleRole", "JudgeRole", "Judge",
                                           "Lifecycle", "Reception"})
        for name, source, handler in (("Lifecycle", "runtime.py", lifecycle),
                                      ("Judge", "judge_handler.py", judge_handler.judge)):
            props = resources[name]["Properties"]
            inline = props["Code"]["ZipFile"]
            self.assertEqual(inline, (ROOT / "infra" / source).read_text())
            self.assertEqual(props["Handler"], "index." + handler.__name__)
            self.assertIn(handler.__name__, [node.name for node in ast.parse(inline).body
                                             if isinstance(node, ast.FunctionDef)])
            with self.assertRaises(RuntimeError):
                handler({}, None)
        self.assertEqual(resources["Lifecycle"]["Properties"]["Timeout"], 900)
        self.assertEqual(resources["Reception"]["Properties"]["ServiceTimeout"], "1020")

    def test_roles_and_bucket(self):
        resources = json.loads(STACK.read_bytes())["Resources"]
        self.assertNotIn("StateBucket", resources)
        for name in ("JudgeRole", "LifecycleRole"):
            role = resources[name]["Properties"]
            self.assertNotIn("ManagedPolicyArns", role)
            self.assertEqual(role["AssumeRolePolicyDocument"]["Statement"], [
                {"Effect": "Allow", "Principal": {"Service": "lambda.amazonaws.com"},
                 "Action": "sts:AssumeRole"}])
        self.assertNotIn("Policies", resources["JudgeRole"]["Properties"])
        policies = resources["LifecycleRole"]["Properties"]["Policies"]
        self.assertEqual(len(policies), 1)
        bucket, obj = policies[0]["PolicyDocument"]["Statement"]
        self.assertEqual(set(bucket["Action"]), {"s3:GetBucketVersioning",
                         "s3:GetBucketPublicAccessBlock", "s3:GetBucketOwnershipControls",
                         "s3:GetEncryptionConfiguration"})
        self.assertEqual(set(obj["Action"]), {"s3:GetObject", "s3:PutObject"})
        for grant in (bucket, obj):
            self.assertNotIn("*", json.dumps(grant))
            self.assertEqual(grant["Condition"]["Bool"], {"aws:SecureTransport": "true"})
            self.assertEqual(grant["Condition"]["StringEquals"]["s3:ResourceAccount"],
                             {"Ref": "AWS::AccountId"})
        arn, variables = obj["Resource"]["Fn::Sub"]
        self.assertEqual(variables["StackUuid"]["Fn::Select"],
                         [2, {"Fn::Split": ["/", {"Ref": "AWS::StackId"}]}])
        rendered = (arn.replace("${AWS::Partition}", "aws").replace("${AWS::Region}", SCOPE.region)
                    .replace("${AWS::AccountId}", SCOPE.account).replace("${NamePrefix}", SCOPE.team)
                    .replace("${StackUuid}", SCOPE.stack))
        self.assertEqual(rendered, "arn:aws:s3:::{Bucket}/{Key}".format(**SCOPE.location()))
        shared = json.loads(BUCKET.read_bytes())["Resources"]
        for resource in shared.values():
            self.assertEqual(resource["DeletionPolicy"], "Retain")
            self.assertEqual(resource["UpdateReplacePolicy"], "Retain")
        policy = shared["StatePolicy"]["Properties"]["PolicyDocument"]["Statement"]
        self.assertTrue(all(s["Effect"] == "Deny" for s in policy))
        tls, encryption, conditional = policy
        self.assertEqual(tls["Condition"], {"Bool": {"aws:SecureTransport": "false"}})
        self.assertEqual(len(tls["Resource"]), 2)
        self.assertEqual(encryption["Condition"]["StringNotEquals"],
                         {"s3:x-amz-server-side-encryption": "AES256"})
        self.assertEqual(conditional["Condition"]["Null"],
                         {"s3:if-match": "true", "s3:if-none-match": "true"})


class ProtocolTests(unittest.TestCase):
    def setUp(self):
        self.client = SyntheticS3()
        self.store = ObjectStore(self.client, SCOPE)

    def test_create_once_recover_and_fence_old_writer(self):
        with self.assertRaises(KeyError):
            self.store.read()
        first = self.store.create(0)
        with self.assertRaises(Conflict):
            self.store.create(0)
        self.assertEqual(self.store.read(), first)
        for age in (900, 960):
            with self.assertRaises(Refused):
                self.store.acquire(first, "create", age)
        resumed = self.store.acquire(first, "create", 961)
        with self.assertRaises(Conflict):
            self.store.acquire(first, "create", 962)
        with self.assertRaises(Refused):
            self.store.fail(first, 962)
        failed = self.store.fail(resumed, 963)
        retry = self.store.acquire(failed, "create", 964)
        with self.assertRaises(Conflict):
            self.store.acquire(failed, "create", 965)
        self.assertEqual(retry.record.epoch, 3)
        self.assertEqual(len(self.client.versions[SCOPE.location()["Key"]]), 4)

    def test_no_write_for_noncompliant_bucket(self):
        for name in ("versioning", "public", "ownership", "encryption"):
            client = SyntheticS3()
            setattr(client, name, {"Rules": []})
            with self.assertRaises(Refused):
                ObjectStore(client, SCOPE).create(0)
            self.assertFalse(client.versions)
        with self.assertRaises(PermissionError):
            ObjectStore(self.client, replace(SCOPE, account="000000000000")).create(0)
        self.assertFalse(self.client.versions)

    def test_missing_or_wildcard_condition_cannot_update(self):
        first = self.store.create(0)
        for etag in ("", "*", "unquoted"):
            with self.assertRaises(Refused):
                self.store.fail(replace(first, etag=etag), 1)
        self.assertEqual(self.store.read(), first)

    def test_uncertain_write_is_reconciled_by_reading(self):
        class LostReceipt(SyntheticS3):
            def put_object(self, **request):
                super().put_object(**request)
                raise TimeoutError("synthetic receipt lost")

        store = ObjectStore(LostReceipt(), SCOPE)
        with self.assertRaises(TimeoutError):
            store.create(1)
        with self.assertRaises(Conflict):
            store.create(2)
        recovered = store.read()
        self.assertEqual(recovered.record.epoch, 1)
        self.assertEqual(recovered.record.status, "active")

    def test_isolated_keys_scope_checks_and_unconfirmed_version(self):
        first = self.store.create(0)
        other = replace(SCOPE, stack="00000000-0000-4000-8000-000000000002")
        second = ObjectStore(self.client, other)
        second.create(0)
        with self.assertRaises(Refused):
            second.fail(first, 1)
        self.assertNotEqual(SCOPE.physical_id(), other.physical_id())
        self.client.versions[other.location()["Key"]] = self.client.versions[SCOPE.location()["Key"]]
        with self.assertRaises(Refused):
            second.read()
        self.client.versions[SCOPE.location()["Key"]][-1]["VersionId"] = "null"
        with self.assertRaises(Refused):
            self.store.read()

    def test_no_synthetic_success_or_timeout_acknowledgment(self):
        lease = self.store.create(0)
        deadline(lease.record, 779, 121000)
        for elapsed, remaining, reason in [(1, 899000, "unavailable"), (780, 120000, "stop"),
                                            (1, 119999, "stop"), (900, 0, "expired")]:
            result = failure_notice(SCOPE, lease, elapsed, remaining)
            self.assertEqual(result["Status"], "FAILED")
            self.assertIn(reason, result["Reason"])
            self.assertEqual(result["PhysicalResourceId"], SCOPE.physical_id())
        with self.assertRaises(Refused):
            deadline(replace(lease.record, operation="reset"), 180, 720000)
