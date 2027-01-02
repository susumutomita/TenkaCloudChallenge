# Event reception

A real kintone subscription will be required for the planned event edition. This offline exercise needs no account and has no catalog entry.

You manage a guest list. Read the four stories, from a rumor before the event to a call that evening. Compare the two lists. Open app settings, save a change and press Update app. Prevent all four incidents to finish.

From this directory with Python 3.11 or later, run `python3 local.py` and [open the list](http://127.0.0.1:8091/). The header switches between English and Japanese. Reload to resume the same team. Start over resets the list and preserves scoring. Stop with Ctrl+C. There is no time limit, cloud resource, Region or charge.

Each server instance models one team in memory. Tabs on the same port share the draft and published list. This is for one trusted local operator, with no hosted team authentication. The loopback server accepts only hypothetical choices over fixed fictional data. The pure judge observes outcomes. No operation grants access or edits or deletes guest data. Failed checks hide the previous results until retry. Only a completed published list reveals a synthetic server-generated code. Submit it for up to 100 points. Hints cost 10, 15 and 25 points once each. Each wrong submission costs 5. A correct submission locks the score. Restart the server to start a fresh deployment. No external scoring service is connected.

## Verification

```sh
python3 -m unittest discover -s test
PYTHONPATH=. python3 test/browser.py
PYTHONPATH=. python3 test/host_browser.py
(cd ../.. && make agent-gate)
```

Both browser tests need Python Playwright and Chromium. They exercise both languages at two viewport widths and regenerate separate evidence. The [list customization fixture](host/README.md) mounts the shared cards above a preserved synthetic host list. Settings navigation ends at a fixed local placeholder. Only the standalone version includes editing and scoring. Physical devices, first-time users and live services remain untested. The root gate does not run the mock tests.

Built from [provider PR 11](https://github.com/susumutomita/terraform-provider-kintone/pull/11), claude/project-thread-fubqgr at 9d3a11056ba97d6a63000a3d9deb74d0edc51681, 0601d4748bef14a5b66bdd680e2cb289a0e6e6cc and 6b2b300511b59b621aa419ad73c742afba85999e. The owner published [v0.1.0](https://github.com/susumutomita/terraform-provider-kintone/releases/tag/v0.1.0). Both Linux archives match the owner-pinned SHA-256; the released amd64 binary is selected by the new fixed loopback `--release` fixture. Released-binary lifecycle execution is not yet verified; arm64 has not been executed. The browser never launches Terraform. A separate [loopback test](test/terraform/README.md) ran Terraform 1.14.3 with the locally built provider against a TLS fake.

The [desktop customization test](test/terraform/README.md#desktop-customization-readback) uses the pinned provider to load the reviewed script into the blue TLS fake. Chromium runs the verified file read back after creation and reset. Mobile delivery and live host integration remain unverified.

The [read-only role fixture](host/README.md#role-evidence-and-synthetic-success-gate) joins separate synthetic administrator and reception observations against one publication. The final-source paired test displays the team code in the host panel only after all four checks pass. The conventional standalone scoring flow is unchanged.

## Terraform lifecycle simulation

The server uses lifecycle.py for publication and reset. Unit tests also cover removal independently of the browser. This in-memory model covers creation, publication, reset and removal. Removal waits for any active reset. The team, origin, creator, space and thread must match. Only confirmed absence permits releasing the simulated allocation. An unknown result after the first attempt and three retries preserves state for resumption. Generation checks discard late outcomes.

The paired test uses observations.py to read mock evidence and judge.py to evaluate it without I/O. The in-memory store in operations.py checks scope and identity, serializes work per team and fences late results. It releases a record only on a matching positive deletion receipt with zero remaining resources. Tests use injected times and short synthetic byte strings for deadline and version/digest checks. These checks do not verify provider binaries or official releases.

## Disabled AWS design

The generated `template.yaml` describes the team Lambda functions, IAM roles and custom resource. The separate `infra/state.yaml` describes the shared state bucket outside team stacks. Both templates reject every allowed delivery parameter. Both handlers refuse invocation. The original inert fixture is now `test/local-bundle.json`. Use local.py for play.

```sh
python3 tools/build.py
python3 tools/build.py --check
cfn-lint template.yaml infra/state.yaml
```

The builder checks a 51,200-byte ceiling per artifact. Static validation used cfn-lint 1.64.0. No stack or paid resource was created. A future deployment could incur Lambda and S3 request and storage costs in the stack Region. Read the [design and missing interfaces](infra/README.md) and [issue checklist in Japanese](CHECKLIST.ja.md).

## Restart tests

The [S3 adapter](infra/README.md#injected-s3-persistence) checks scoped evidence, conditional versions and replay before team retirement. The last team leaves the bucket. No shared coordinator is installed.

**Organizer only. Confirm the event is over, all writers and recovery jobs have stopped and no team will start through completion.** Concurrent allocation is outside this contract. Here `make destroy` fails closed without a verified live binding. Use `make destroy REHEARSAL=1` for an isolated synthetic rehearsal. [Preflight and failure handling](infra/README.md#offline-organizer-cleanup) require verification of all versions and delete markers before any deletion. Unknown records or unfinished teams block cleanup.

`make package` builds the [disabled scoring and identity preview](infra/README.md#scoring-and-identity-package) in a new temporary directory. No registration, live handler or cloud resource is created.

## Integration scope

All three builds passed the [two-team browser test](test/terraform/README.md). The normal standalone server uses fixed data. In the paired test the same UI and judge consume the actual synthetic records at creation and reset checkpoints. Typed creation starts from empty fixtures. Blue restored a synthetic checkpoint in a new directory after plan timed out. Green reconciled a lost write acknowledgement without duplicating its roster. Separate Go cases cover cleanup with known ownership and a mandatory stop on unknown app identity. Both teams scored 100 in Chromium. After a failed removal and a successful organizer retry the participant could refresh status without gaining cleanup authority.

- C/J permission choices are local projections. Role-specific reads, live kintone.proxy, authenticated publication and hosted flag scoring remain unverified.
- P/L/X production artifact verification, timing, Lambda, durable state, locks and AWS cleanup are absent. Record deletion cascades inside the TLS fake.
- H/I distinct loopback origins with reused numeric IDs demonstrate fixture separation only. Hosted identity and team access remain unverified.
- TenkaCloud's existing flag contract covers points, penalties and hints. No core change was needed for the local tests. Catalog deployment and stack outputs remain unverified.
