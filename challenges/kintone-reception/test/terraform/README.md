# Fixed loopback acceptance test

This exercises the reception roster and a fixed desktop customization in private, operator-only fixtures. The Go overlay adapts the pinned provider's TLS fake to return the additional phone field and substitutes the three-row Terraform fixture. It does not modify the provider checkout or executable. The TLS server must bind to 127.0.0.1. Its numeric port is the only substitution. The client rejects redirects. The child receives a private HOME and the upstream synthetic fixture settings with local dev overrides. No init, remote backend or provider registry is used.

## Current release fixture (v0.1.0)

Use the [official release](https://github.com/susumutomita/terraform-provider-kintone/releases/tag/v0.1.0) from now on. The following archive SHA-256 values are fixed by Issue 1029 and were independently matched on the Dot PC:

| Linux archive | SHA-256 |
| --- | --- |
| `terraform-provider-kintone_0.1.0_linux_amd64.zip` | `474d047a40b822b933b7720d5a6e4da42510a2d1cd55a6fcc011d105226e38e0` |
| `terraform-provider-kintone_0.1.0_linux_arm64.zip` | `be8ce7df896392e42aad713bd1014dfbd11ba75507a2f530d1d5c7d49de85c49` |

In a fresh private operator workspace, place the unmodified amd64 ZIP at `/tmp/reception-tools/archives/terraform-provider-kintone_0.1.0_linux_amd64.zip`. Use the detached final source checkout at `/tmp/provider1029-final` (6b2b300511b59b621aa419ad73c742afba85999e) only for the existing Go mock, not for building the executable. `python3 test/terraform/overlay.py --release` verifies the archive and exact ELF member before staging the release executable. The Go fixture independently verifies the extracted executable digest before execution. Add `--browser` for the paired test; use the same normal commands below with the final source checkout and generated overlay. No registry or real service is used. The arm64 ZIP is verified but has not been executed. Released-binary lifecycle execution remains unverified.

## Historical source-build evidence

The checkout at /tmp/provider1029 must be clean at 9d3a11056ba97d6a63000a3d9deb74d0edc51681 from [PR 11](https://github.com/susumutomita/terraform-provider-kintone/pull/11). Use a fresh private workspace. The following Linux amd64 archives were verified against their publishers' SHA-256 lists before extraction into /tmp/reception-tools.

- Go 1.26.2, `990e6b4bbba816dc3ee129eaeaf4b42f17c2800b88a2166c265ac1a200262282`
- Terraform 1.14.3, `178b2a602251bb68b94732aceca2cc1023d87597cb83dba92cab31b6689edb4d`

Build the provider separately with its pinned go.mod and go.sum and only the standard Go module proxy for dependency installation. Keep the bin directory exclusive to this build. Check the reported revision and unmodified status before proceeding.

```sh
cd /tmp/provider1029
git status --short
git rev-parse HEAD
env -i PATH=/tmp/reception-tools/go/bin:/usr/bin:/bin HOME=/tmp/reception-tools GOPATH=/tmp/reception-tools/modules GOTOOLCHAIN=local GOPROXY=https://proxy.golang.org go build -mod=readonly -o /tmp/reception-tools/bin/terraform-provider-kintone .
/tmp/reception-tools/go/bin/go version -m /tmp/reception-tools/bin/terraform-provider-kintone
```

From the challenge directory run `python3 test/terraform/overlay.py`. Use its printed overlay path in place of OVERLAY below. The script pins both input files by digest and writes a temporary test overlay only.

```sh
cd /tmp/provider1029
env -i PATH=/tmp/reception-tools/go/bin:/usr/bin:/bin HOME=/tmp/reception-tools GOPATH=/tmp/reception-tools/modules GOTOOLCHAIN=local GOPROXY=off go test -overlay=OVERLAY -mod=readonly -count=1 -v -run '^TestTerraformManagedAppCLI$/^maintainer_synthetic_fixture$' ./internal/provider
```

Checks apply, empty plan, three fictional rows, destroy, empty destroy plan, disappearance of both fake resources and absence of the synthetic credential marker from output, trace and state. No real credentials, user-provided URL, UI integration, participant ACL changes, timed retries or remote deletion are exercised. These observations predate the official release.

## Two-team browser test

Earlier runs of the original fixture and the browser test used detached, unmodified provider builds. The three tested revisions of `claude/project-thread-fubqgr` are pinned independently.

| Selection | Provider revision | Checkout | Binary directory under /tmp/reception-tools |
| --- | --- | --- | --- |
| default | `9d3a11056ba97d6a63000a3d9deb74d0edc51681` | /tmp/provider1029 | bin |
| `--head` | `0601d4748bef14a5b66bdd680e2cb289a0e6e6cc` | /tmp/provider1029-head | latest |
| `--final` | `6b2b300511b59b621aa419ad73c742afba85999e` | /tmp/provider1029-final | final |

For the final build use `--final` with either overlay. The final source models automatic title selection and implicit Everyone denial and checks the dropdown operator. The fixed reception configuration has no dropdown filter. Its permissions and HCL are unchanged. The upstream Go test file is pinned independently at `e916a411129abcdc5fa266355d04b4b7f4c4e43edb9e2f3402babd1ea809be76`. Both the single fixture and the paired browser test passed. This evidence is local only.

For each additional build use the corresponding checkout and output directory in the build commands above. The second revision changes proxy handling in a separate maintainer test. That test is outside this exercise. The paired fixture uses a private environment and the same pinned provider test source digest for the first two builds.

### Executable checks

The test runner checks the exact local Linux amd64 bytes below before running any Terraform command. The Go test writes verified copies to private directories and only the isolated provider directory is visible to dev overrides. The binary hashes are independent of the archive and source pins. All three provider builds were reproduced offline in clean detached checkouts with the paths and Go version above. Different build paths or toolchains can change the output. A mismatch stops the test. These local builds have no official release status.

| Executable | SHA-256 |
| --- | --- |
| Terraform 1.14.3 extracted from the verified ZIP | `8f3ada6edab121eeed886edb2adff2584cec65fe8d245377d4d0d01a1198447e` |
| Provider 9d3a1105 | `0a1f6ef01d02e8a3611226cff048b578964e8b0ec909ba5f78e41d3a3307a215` |
| Provider 0601d474 | `97c145d3c7685904307d87aee2afeb8b1100d6e99183e7929f5bf67a3d983a60` |
| Provider 6b2b3005 | `f9323d715d46e210b511790e6b1a2f154accd6a3eb2a7321ea23646f3666068a` |

Only the exact apply, plan, destroy and destroy-plan argument lists in overlay.py are accepted. Each CLI process gets 15 seconds, then an interrupt and up to four seconds of grace before forced termination. The intentional blue readback timeout uses two seconds. Each Go signal wait is capped at 90 seconds. Use a trusted test checkout and a new private directory for each run.

### Run the paired test

Run `python3 test/terraform/overlay.py --browser` in the challenge directory, adding `--head` for the second revision or `--final` for the final one. Use the newly printed file path for OVERLAY, its parent for DIRECTORY, and the absolute challenge directory for CHALLENGE. Start the second terminal while the first waits. Use a fresh overlay per run.

Terminal 1, in the corresponding provider checkout

```sh
env -i PATH=/tmp/reception-tools/go/bin:/usr/bin:/bin HOME=/tmp/reception-tools GOPATH=/tmp/reception-tools/modules GOTOOLCHAIN=local GOPROXY=off go test -overlay=OVERLAY -mod=readonly -count=1 -v -run '^TestReceptionBrowser$' ./internal/provider
```

Terminal 2, with Python Playwright and Chromium installed

```sh
cd DIRECTORY
PYTHONPATH=CHALLENGE python3 CHALLENGE/test/terraform/paired.py
```

Require both exits to succeed. The Go fixture writes atomic snapshots of its TLS mock and selected Terraform state attributes under the private directory. It never sends raw state to the player. Each Python server reads only its team's snapshot. The normal browser entry point displays those rows and scores hypothetical permissions. The browser cannot select a team, destination, executable or Terraform argument. The fixed test waits for creation, recovery, reset and organizer cleanup signals. Only the harness can request removal and retry.

| Observed checkpoint on all three builds | Rows in TLS fake | Terraform instances | Other observations |
| --- | ---: | ---: | --- |
| Before typed create | 0 | 0 | No state file, no space or app |
| Blue after interrupted plan | 3 | 2 | Byte-identical state before and after interruption |
| Green after committed POST returns 503 | 3 | 2 | Apply exits 1. Owner confirmed, IDs 20, 21, 22 |
| Green after one reconciliation apply | 3 | 2 | Same owner, IDs and rows. Exactly one insert batch in total |
| Separate pre-insert rejection | 0 | 2 | Known owner, zero inserts. Destroy and empty destroy plan leave zero instances |
| Created per team | 3 | 2 | Empty plan, separate TLS origins, 100 / 100 in each UI |
| Reset per team | 3 | 2 | A simulated check-in makes plan exit 2, apply updates one row, next plan exits 0 |
| Blue removal denied four times | 3 | 1 | Parent identity retained, browser shows failure |
| Green removed while blue failed | 0 | 0 | One delete attempt |
| Blue removed after retry | 0 | 0 | Five total attempts, status refresh confirms removal |

The fake models the space deletion cascade by clearing its record and revision arrays only in its successful deletion handler. Each snapshot checks the actual arrays and Terraform instance list. The fixture reuses numeric IDs across distinct TLS origins. Team isolation here means distinct servers, Terraform working directories and state within the test, without user authentication. The browser receives snapshots at lifecycle checkpoints. Permission choices remain educational booleans in the local server. No real kintone ACLs or hosted grading are exercised.

The injected Lifecycle adapter validates the typed request, context scope, physical ID and available time before dispatch. The typed dispatcher acquires its lease before signaling the first apply. Every operation is delivered twice with fresh clients against the same private fixture.sqlite. A duplicate must leave the stored receipt unchanged. The versioned test record keeps a target fingerprint and counts without roster contents. Replay is checked before the team record is retired.

The paired flow exercises the [injected S3 adapter](../../infra/README.md#injected-s3-persistence) through a fresh SQLite-backed client on every delivery. On all three builds green removed five predecessor versions while blue retained its failed receipt and history. After the organizer retry blue removed eight predecessor versions. A second maintenance pass returned zero and replaying the terminal delete kept the same receipts. The original run retained green version 6 and blue version 9. The current final-source run removes each verified terminal record separately before the offline organizer rehearsal. This does not test S3 network calls or retirement of a shared bucket.

After the first blue apply, the TLS fake delays a GET during plan. The test requires a deadline, a graceful error exit, unchanged Terraform state bytes and matching live resources. The active lease remains pending through redelivery. The harness discards the app binding and advances the dispatcher clock by 961 seconds. A new adapter, dispatcher and storage client recover the same request by running only a fresh plan and comparing the entire observation. Final counters require exactly one space creation, app creation, roster insert batch and reset update per team.

### Desktop customization readback

The paired test alone adds [panel_override.tf.in](panel_override.tf.in) as a Terraform override in the dedicated blue directory. It sets the existing `kintone_app.fixture.desktop_js_json` attribute to one local file. The provider describes this as the complete desktop customization for all app users. Only the synthetic operator belongs to this private fixture. No app permissions change. Green and the two failure fixtures do not receive this file. The original standalone Terraform test still uses only reception.tf.in.

The script is the exact [fake-host browser artifact](../../host/README.md). The overlay embeds verified bytes as data and writes a fixed file alongside the configuration. A fresh directory after the blue timeout receives the same inputs. The script contains only the synthetic loopback origin and a fixed local settings path. Its contents are present in Terraform state. Keep all secrets and scoring material out of this artifact. The build digest is reviewed separately from the source of the HCL override. Any edit requires another review before updating a pin.

The original observations below used all three pinned builds. The updated host script adds success-only code display and was rechecked with `--final` only. Creation and reset both returned 18,047 bytes, SHA-256 `3eca0a86922d15bf0267944381286c26452e06c6cd81513b0670a2e61fb61931`. The exact file ran through the synthetic authenticated judge bridge. Both response codes matched the blue exercise answer after success. Snapshots reject the answer prefix in Terraform state. The earlier digest below is historical.

| Step | Verified result |
| --- | --- |
| First clean plan | Published `reception.js`, one attachment, 17,372 bytes |
| Remove only the script from the fake's preview and published lists | Detailed plan exits 2 before any attendance change |
| Simulate check-in, then reset | Apply updates one row, assigns a new attachment key, next plan exits 0 |
| Inspect the restored script | Same bytes and filename. SHA-256 at both checkpoints is `91cb6d16c0f9003308bbc50c10be4806e389a8f7e2c8146871098fa6f0e23d32` |
| Four failed blue removal attempts | Published script and owner still match, three rows and one Terraform instance remain |
| Retry removal | No app, space, rows or Terraform instances. No claim about file retention in a real service |

The overlay observes the provider's existing GET of the published customization for app 42 and the successful file GET for that attachment. It compares the returned bytes with the pinned input, Terraform state, preview and published attachment. Chromium accepts the two private readback files only after comparing every byte to the reviewed build. It runs the Japanese 1280 px host flow after creation and English 1280 px after reset. The host test starts with the matching blue mock roster, original IDs and published revision from the Go snapshot (4 at creation and 6 after reset on all three builds). The subsequent draft and publication transitions and reception observations are supplied in memory by the [role fixture](../role_fixture.py). No kintone role is changed or logged in. The 100-point browser tests still exercise the standalone server. No live tenant or authenticated role is involved.

These provider versions support only desktop JavaScript in this field. The 390 px screenshots cover the separate simulated mobile host, without Terraform mobile delivery. State and readback checks do not establish native loading on a real device. All three provider checkouts and binaries remain unchanged.

### Recovery boundaries

Blue saves its synthetic Terraform state to a separate, temporary DiskS3 database. This checkpoint can contain the fictional roster. It is excluded from the operation ledger and the browser. The upstream marker checks cover the state before saving it. The coordinator quarantines the old working directory for Go test cleanup, starts with an empty directory and regenerates the trusted inputs. A new client retrieves the checkpoint by scope, target and create sequence. Version, ETag and digest must match. The Go coordinator independently verifies the original byte digest before installing it. The temporary database and transfer files are discarded on success. The fixture and coordinator retain the TLS identity and receipt. Total coordinator loss, an actual host crash, real S3 encryption and production latency remain unverified.

Green uses the pinned mock's post-insert failure hook. It commits the records and returns a synthetic 503 instead of a success acknowledgement. The fixed create action may issue one reconciliation apply within its live lease only after checking the created parent, app ID, live roster, IDs and operation counts. The complete observation must match afterward. This exercises a lost success response. It does not simulate a process crash during the write.

Two additional Go-only cases run in separate TLS fakes. The cleanup case rejects the write before insertion and destroys the positively identified resources. The unknown case withholds the app creation acknowledgement. Terraform records `app_creation_submitting`. Stop for operator review. Neither apply nor destroy is retried, even though the fake can see an app. Test shutdown discards that in-memory fake. No deletion is claimed for the unresolved app. Missing or inconsistent recovery evidence must also block further effects. No deployed handler can start this runner.
