# Reception infrastructure review

These are disabled CloudFormation definitions for review. No catalog registration, AWS client construction, live credentials, network callbacks, release digest or executable distribution is supplied.

## Resource boundary

- The generated team template embeds the exact sources from runtime.py and judge_handler.py. A team stack owns two Lambda functions with separate service roles. The judge has no policy grants, public URL or invocation route. The lifecycle role can inspect four bucket settings and read or conditionally update one object. It cannot list the bucket, delete data, read prior versions or provision other resources.
- The team object key includes the validated NamePrefix and UUID segment of the stack ARN. A replacement stack with the same name receives a different key. The account and Region determine the bucket. Each request supplies ExpectedBucketOwner. The lifecycle record carries the same ownership tuple, epoch, request sequence, operation, start time, target fingerprint, status and a small receipt of resource counts and presence flags. It contains no scoring data or Terraform payload.
- state.yaml is the separate account/Region bucket design. The bucket and policy use Retain to preserve recovery information. All four public-access blocks, owner-enforced objects, versioning and AES256 encryption are required. Explicit denies cover insecure transport, missing or different encryption and writes lacking both conditional headers. The lifecycle role has no permission to administer this bucket.
- Both templates require a value outside the allowed Delivery set through [CloudFormation Rules](https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/rules-section-structure.html). The functions independently reject all invocations. There is no supported switch that enables this draft.

## Tested interface

The base ObjectStore uses the six operations modeled by the lifecycle role. The separately tested SDK adapter has additional requirements below. Initial creation uses If-None-Match with a wildcard. Each later write supplies the previous quoted ETag as If-Match, including lease changes. This follows the [S3 conditional write contract](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html) and [bucket policy condition keys](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes-enforce.html). A conflict or lost receipt is propagated to the caller. Reconcile by reading the scoped record. A missing or unreadable object never authorizes an unconditional overwrite.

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

The [paired fixture](../test/terraform/README.md) uses an independent local database in each private test directory. It checks the actual TLS fake's ownership before projecting counts. Only a leased create releases the first apply. The [internal test handler](../test/internal.py) checks request and context ownership. Blue interrupts post-apply plan and restores an independently checked synthetic checkpoint from a separate temporary SQLite database into a fresh working directory. A new plan verifies recovery after simulated lease expiry. Green reconciles a committed insert after a synthetic 503 only after matching ownership and live records. Unknown app identity requires operator review. Reset and removal release fixed test steps. Blue and green share the test database with separate scoped keys. A terminal record preserves deletion evidence after Terraform resource counts reach zero. The test prunes older versions only. It retains the terminal record for replay.

## Injected S3 persistence

[The SDK adapter](s3_store.py) implements the existing ObjectStore contract for a single typed dispatcher. No client is constructed. Bind an already trusted boto-style S3 client, the immutable Scope and the expected target fingerprint outside the event. This stores a lifecycle ledger only. The synthetic Terraform checkpoint remains a separate test object. The SDK adapter is excluded from inline Lambda code and has no deployment route.

- The adapter checks client Region and standard HTTPS endpoint, bucket location, versioning, all public blocks, owner enforcement and AES256 defaults. Every call carries ExpectedBucketOwner. Object operations use exactly `teams/{NamePrefix}/{StackUuid}/state.json` in the account-and-Region bucket.
- A first write requires IfNoneMatch. A successor must match the current version, ETag and permitted lifecycle transition. Its write uses IfMatch. Each successful put is verified by reading back the current encrypted version. The canonical body is bounded at 4096 bytes. Metadata contains the predecessor version link and, for coordinated deliveries, the immutable allocation ID. No user-defined destinations, credentials, participant data or Terraform state are fields of the ledger.
- Only an explicit NoSuchKey with HTTP 404 and no delete marker can indicate initial absence. Denial, an ambiguous 404, malformed data, missing receipts and conflicts cannot authorize creation. Reopen the client and reconcile after a lost acknowledgement. The adapter returns fixed failure messages.
- A separate coordinator calls `prune_history` with the terminal version. It requires the exact current receipt, confirmed deletion and zero remaining instances and rows. It checks the associated chain of up to 128 earlier versions before deleting any, checks the terminal receipt again before every deletion, and uses only DeleteObject with an explicit predecessor VersionId. It verifies each removal by a version-specific read. A precise NoSuchVersion 404 is the boundary of an earlier oldest-first pass. An interruption can be retried with the same receipt. This procedure cannot discover unlinked versions, enumerate a bucket or remove the latest replay receipt. The count is only for versions verified by that invocation.
- Run `python3 -m unittest test.test_s3_store`. The injected [local SDK fixture](../test/sdk_storage.py) uses SQLite and boto-shaped requests and responses. Tests cover concurrent writers, owner/Region/endpoint errors, permission denial, interrupted writes and cleanup, foreign history, restart and replay. No boto client, real encryption, AWS network request or live authorization was exercised.

## Coordinated first write and retirement

[The internal delivery contract](coordination.py) requires a trusted authority outside the stack. It reserves a fresh allocation for one immutable scope and target, serializes every writer for that scope and persists transitions by compare-and-swap. A request cannot reserve an allocation or issue a receipt.

1. Move from `reserved` to `starting` before the first conditional put with `IfNoneMatch="*"`. Verify the initial body, allocation, absence of a predecessor, ETag and version by readback. If the response is lost, resume only a matching initial record. Retry the conditional put only on explicit absence. Never adopt another allocation.
2. Persist and reread `open` before invoking create. A lost admission response can leave an action unstarted. After expiry only inspect its outcome. Missing state in this phase cannot restart creation.
3. Require the recorded owned deletion with zero resources and rows, plus independent acceptance of the exact terminal delivery and confirmation that writers have drained. Match scope, physical ID, target, allocation, sequence, ETag and version. Persist `sealed` outside the team key before pruning predecessors and removing the verified terminal version by ID.
4. Require explicit NoSuchVersion and NoSuchKey before `retired`. A lost delete response or denied read leaves the seal in place for reconciliation. The external receipt survives retirement, permits replay of the same deletion and blocks reuse of the stack.

Run `python3 -m unittest test.test_coordination`. The [local authority](../test/coordinator.py) uses a file lock and atomic rename to model restarts. It provides no distributed or power-loss guarantee. Tests use synthetic deletion evidence and the fake SDK only. The earlier paired Terraform fixture still retains its last receipts.

**X-3 remains incomplete.** A per-stack lock cannot exclude new allocations and in-flight writes across the account and Region. The linked history cannot prove that unlinked versions or delete markers are absent. Even an empty inventory would race new writers. Keep the shared bucket. This adapter has no bucket listing or bucket deletion operation.

### Account and Region coordination in the local fixture

[SharedRegistry](../test/shared_registry.py) models a challenge-owned authority outside every team stack. Run `python3 -m unittest test.test_shared_registry`. A fresh fake bucket and the authority share one SQLite database. One immediate transaction checks the immutable account, Region, bucket and generation before admitting each reservation or writer. Every writer commits a unique token before acting and clears it after returning. A lost process can strand a token or reservation, which blocks completion pending operator review. The file-based slot and SQLite commits are separate. A slot alone cannot authorize a writer.

An explicit seal transaction requires at least one assignment, all assignments retired through the scoped procedure and zero active writers. It closes admission atomically. A racing reservation either commits first and blocks sealing or is refused. The final transaction checks the same generation and uses a storage-local existence test without returning any keys. A remaining version keeps the seal in place. The only terminal effect is a simulated `removed` state with admission permanently closed. No file, table or actual bucket is dropped. This test is separate from the paired Terraform run.

The challenge can own this interface without modifying core if all writers, including recovery jobs, must use it and it outlives all team stacks. The local transaction cannot span AWS services. Production still needs authenticated membership and delivery receipts, durable exclusion of outstanding writes, and independent confirmation that the owned bucket generation has no objects, old versions or markers. A missing proof requires retention. No production authority or AWS deletion path is installed.

### Integration work still required

The team and stack binding is available for storage. TenkaCloud [engine.rs at d6ef426e](https://github.com/susumutomita/TenkaCloud/blob/d6ef426eb425f0b8764bbd5c15fa7283d547fb06/rust/crates/cloud/src/engine.rs#L506-L561) derives the stack name from the job, problem and team and passes NamePrefix. CloudFormation supplies account, Region and stack UUID. The prefix may be truncated and is never proof of a browser identity. The storage interface needs no core change. An authenticated participant-to-team route for the live judge is a separate unresolved integration.

The disabled template grants neither GetBucketLocation nor version-specific maintenance operations. Packaging, scoped location verification and a separate maintenance identity limited to GetObjectVersion and DeleteObjectVersion on the same exact key still need review and implementation. There is no bucket list grant. S3 can return 403 on a missing key without ListBucket. A denied read cannot prove absence during recovery or final verification. A production implementation must supply an unambiguous absence signal without widening team access.

The present team template cannot provide a durable authority that outlives stack deletion. A separate challenge-level service could own reservations, authenticated terminal acceptance, writer coordination and replay protection. If core owns that responsibility it must persist acceptance tied to the stack UUID, request sequence and exact version, and provide an account/Region barrier that drains writers and blocks new allocations during last-team cleanup. Stack identity and a successful handler return alone cannot supply these guarantees. No policy was expanded.

External acceptance must then verify the actual SDK service model, TLS and Region configuration, request timeouts, ownership enforcement, S3 conflict and error responses, role separation, crash recovery and teardown in an authorized isolated environment.

## Missing before event use

1. A trusted account/Region bootstrap must verify the shared bucket and its policy before any team work. It must also coordinate safe cleanup of all versions after the last verified team removal. Retain alone does not do this. The separate state design does not implement the automatic Lambda bootstrap in X-2.
2. The public lifecycle entry point still needs trusted stack context, mapping of real request IDs to durable sequences, a time-bounded SDK client, a trusted source of ownership fingerprints, fixed production actions and an authenticated response channel. Budgets are checked before and after actions. The adapters must enforce their own I/O limits. No watchdog interrupts a stalled client. A lost lease-write acknowledgment before any action can leave no external evidence to inspect. It stays pending until authoritative reconciliation. No production Terraform backend or process runner exists.
3. The official provider version and release digest are unavailable. The local source revisions and synthetic digest tests are not release pins. The isolated Terraform CLI fixture remains independent of these AWS templates.
4. Role-specific kintone reads, team authorization, application customization, a read-only judge integration and real catalog outputs remain absent. No participant role or scoring endpoint is registered. Existing flag scoring interfaces are sufficient for the local design. Production compatibility is unverified.
