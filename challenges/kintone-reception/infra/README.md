# Reception infrastructure review

These are disabled CloudFormation definitions for review. No catalog registration, AWS client construction, live credentials, network callbacks, release digest or executable distribution is supplied.

## Resource boundary

- The generated team template embeds the exact sources from runtime.py and judge_handler.py. A team stack owns two Lambda functions with separate service roles. The judge has no policy grants, public URL or invocation route. The lifecycle role can inspect four bucket settings and read or conditionally update one object. It cannot list the bucket, delete data, read prior versions or provision other resources.
- The team object key includes the validated NamePrefix and UUID segment of the stack ARN. A replacement stack with the same name receives a different key. The account and Region determine the bucket. Each request supplies ExpectedBucketOwner. The lifecycle record carries the same ownership tuple, epoch, request sequence, operation, start time, target fingerprint, status and a small receipt of resource counts and presence flags. It contains no scoring data or Terraform payload.
- state.yaml is the separate account/Region bucket design. The bucket and policy use Retain to preserve recovery information. All four public-access blocks, owner-enforced objects, versioning and AES256 encryption are required. Explicit denies cover insecure transport, missing or different encryption and writes lacking both conditional headers. The lifecycle role has no permission to administer this bucket.
- Both templates require a value outside the allowed Delivery set through [CloudFormation Rules](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/rules-section-structure.html). The functions independently reject all invocations. There is no supported switch that enables this draft.

## Tested interface

The synthetic adapter implements only the six operations granted to the lifecycle role. Initial creation uses If-None-Match with a wildcard. Each later write supplies the previous quoted ETag as If-Match, including lease changes. This follows the [S3 conditional write contract](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html) and [bucket policy condition keys](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes-enforce.html). A conflict or lost receipt is propagated to the caller. Reconcile by reading the scoped record. A missing or unreadable object never authorizes an unconditional overwrite.

An active lease can be resumed for the same operation only after more than 960 seconds. A new epoch changes the serialized body. Old writers fail the version precondition. Deadline tests use supplied time, a 180-second reset limit, a 780-second ordinary stop limit and 120 seconds of remaining execution reserve. At 900 seconds a worker may no longer record failure. The custom resource sets a 1,020-second [service timeout](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-cloudformation-customresource.html). The local failure notice is a diagnostic subset. It is never sent as a CloudFormation response.

## Restart and replay contract

The generated lifecycle source includes an internal Dispatcher. The AWS entry point refuses every event and cannot construct a client. Only a trusted test calls the dispatcher with a typed Request, a scoped ObjectStore, a fixed Actions implementation, and clocks. Requests have three fields — scope, operation and increasing sequence. They cannot carry commands, credentials, URLs, callback destinations or raw Terraform data.

| Situation | Internal result |
| --- | --- |
| New create, sequence 1, explicit missing-key signal | Conditional first lease, then the fixed create adapter |
| Repeat of latest completed request | Return its persisted result without another effect |
| Stale sequence, gap, different operation at the same sequence or changed target | Reject |
| Prior lease active, including exactly 960 seconds old | Pending |
| Same unfinished request after 960 seconds | Fence old writes, then inspect only. Never repeat an uncertain action |
| Confirmed resources still present after deletion attempt | Record failure. A new delete sequence can retry |
| Matched deletion acknowledgment, no space or app, zero rows and instances | Commit a terminal removed record for replay |
| Missing evidence, lost response, unavailable storage or exhausted budget | Pending. Do not report success |

The object adapter uses an injected S3-like interface. The disk fixture in test/storage.py opens a fresh SQLite connection per operation and serializes conditional writes in a transaction. SQLite simulates version receipts and encryption metadata. It is test-only and does not implement S3 encryption. The tests recreate the dispatcher and client, cover a lost final write response, verify that late completion cannot commit, and run concurrent teams and competing same-team requests. No actual process crash or AWS service was tested.

The [paired fixture](../test/terraform/README.md) uses an independent local database in each private test directory. It checks the actual TLS fake's ownership before projecting counts. Only a leased create releases the first apply. The [internal test handler](../test/internal.py) checks request and context ownership. Blue interrupts post-apply plan and restores an independently checked synthetic checkpoint from a separate temporary SQLite database into a fresh working directory. A new plan verifies recovery after simulated lease expiry. Green reconciles a committed insert after a synthetic 503 only after matching ownership and live records. Unknown app identity requires operator review. Reset and removal release fixed test steps. Blue and green share the test database with separate scoped keys. A terminal record preserves deletion evidence after Terraform resource counts reach zero. Deleting all stored versions is outside the test.

## Missing before event use

1. A trusted account/Region bootstrap must verify the shared bucket and its policy before any team work. It must also coordinate safe cleanup of all versions after the last verified team removal. Retain alone does not do this. The separate state design does not implement the automatic Lambda bootstrap in X-2.
2. The public lifecycle entry point still needs trusted stack context, mapping of real request IDs to durable sequences, a time-bounded SDK client, a trusted source of ownership fingerprints, fixed production actions and an authenticated response channel. Budgets are checked before and after actions. The adapters must enforce their own I/O limits. No watchdog interrupts a stalled client. A lost lease-write acknowledgment before any action can leave no external evidence to inspect. It stays pending until authoritative reconciliation. No production Terraform backend or process runner exists.
3. The official provider version and release digest are unavailable. The local source revisions and synthetic digest tests are not release pins. The isolated Terraform CLI fixture remains independent of these AWS templates.
4. Role-specific kintone reads, team authorization, application customization, a read-only judge integration and real catalog outputs remain absent. No participant role or scoring endpoint is registered. Existing flag scoring interfaces are sufficient for the local design. Production compatibility is unverified.
