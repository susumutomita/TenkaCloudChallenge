# Reception infrastructure review

These are disabled CloudFormation definitions for review. No catalog registration, AWS client construction, live credentials, network callbacks, release digest or executable distribution is supplied.

## Resource boundary

- The generated team template embeds the exact sources from runtime.py and judge_handler.py. A team stack owns two Lambda functions with separate service roles. The judge has no policy grants, public URL or invocation route. The lifecycle role can inspect four bucket settings and read or conditionally update one object. It cannot list the bucket, delete data, read prior versions or provision other resources.
- The team object key includes the validated NamePrefix and UUID segment of the stack ARN. A replacement stack with the same name receives a different key. The account and Region determine the bucket. Each request supplies ExpectedBucketOwner. The lifecycle record carries the same ownership tuple, a monotonically increasing epoch, operation, start time and status. It contains no scoring data or Terraform payload.
- state.yaml is the separate account/Region bucket design. The bucket and policy use Retain to preserve recovery information. All four public-access blocks, owner-enforced objects, versioning and AES256 encryption are required. Explicit denies cover insecure transport, missing or different encryption and writes lacking both conditional headers. The lifecycle role has no permission to administer this bucket.
- Both templates require a value outside the allowed Delivery set through [CloudFormation Rules](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/rules-section-structure.html). The functions independently reject all invocations. There is no supported switch that enables this draft.

## Tested interface

The synthetic adapter implements only the six operations granted to the lifecycle role. Initial creation uses If-None-Match with a wildcard. Each later write supplies the previous quoted ETag as If-Match, including lease changes. This follows the [S3 conditional write contract](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html) and [bucket policy condition keys](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes-enforce.html). A conflict or lost receipt is propagated to the caller. Reconcile by reading the scoped record. A missing or unreadable object never authorizes an unconditional overwrite.

An active lease can be resumed for the same operation only after more than 960 seconds. A new epoch changes the serialized body. Old writers fail the version precondition. Deadline tests use supplied time, a 180-second reset limit, a 780-second ordinary stop limit and 120 seconds of remaining execution reserve. At 900 seconds a worker may no longer record failure. The custom resource sets a 1,020-second [service timeout](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-cloudformation-customresource.html). The local failure notice is a diagnostic subset. It is never sent as a CloudFormation response.

## Missing before event use

1. A trusted account/Region bootstrap must verify the shared bucket and its policy before any team work. It must also coordinate safe cleanup of all versions after the last verified team removal. Retain alone does not do this. The separate state design does not implement the automatic Lambda bootstrap in X-2.
2. The lifecycle entry point needs trusted stack context, an actual bounded state client, idempotent request handling, and an authenticated custom-resource response channel. There is no successful provision, update, reset or delete path in this AWS design. The adapter records lifecycle metadata only. It does not implement a Terraform backend or run a process.
3. The official provider version and release digest are unavailable. The local source revisions and synthetic digest tests are not release pins. The isolated Terraform CLI fixture remains independent of these AWS templates.
4. Role-specific kintone reads, team authorization, application customization, a read-only judge integration and real catalog outputs remain absent. No participant role or scoring endpoint is registered. Existing flag scoring interfaces are sufficient for the local design. Production compatibility is unverified.
