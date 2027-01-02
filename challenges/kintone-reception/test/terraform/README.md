# Fixed loopback acceptance test

This exercises only the reception roster in an operator-only private fixture. The Go overlay adapts the pinned provider's TLS fake to return the additional phone field and substitutes the three-row Terraform fixture. It does not modify the provider checkout or executable. The TLS server must bind to 127.0.0.1. Its numeric port is the only substitution. The client rejects redirects. The child receives a private HOME and the upstream synthetic fixture settings with local dev overrides. No init, remote backend or provider registry is used.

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

Checks apply, empty plan, three fictional rows, destroy, empty destroy plan, disappearance of both fake resources and absence of the synthetic credential marker from output, trace and state. No real credentials, user-provided URL, UI integration, participant ACL changes, timed retries or remote deletion are exercised. The provider has no official release here.

## Two-team browser test

Both the original fixture and the browser test use detached, unmodified provider builds. The two tested revisions of `claude/project-thread-fubqgr` are pinned independently.

| Selection | Provider revision | Checkout | Binary directory under /tmp/reception-tools |
| --- | --- | --- | --- |
| default | `9d3a11056ba97d6a63000a3d9deb74d0edc51681` | /tmp/provider1029 | bin |
| `--head` | `0601d4748bef14a5b66bdd680e2cb289a0e6e6cc` | /tmp/provider1029-head | latest |

For the second build use the corresponding checkout and output directory in the build commands above. The newer revision changes proxy handling in a separate maintainer test. That test is outside this exercise. The paired fixture uses a private environment and the same pinned provider test source digest for both.

Run `python3 test/terraform/overlay.py --browser` in the challenge directory, adding `--head` for the second revision. Use the newly printed file path for OVERLAY, its parent for DIRECTORY, and the absolute challenge directory for CHALLENGE. Start the second terminal while the first waits. Use a fresh overlay per run.

Terminal 1, in the corresponding provider checkout

```sh
env -i PATH=/tmp/reception-tools/go/bin:/usr/bin:/bin HOME=/tmp/reception-tools GOPATH=/tmp/reception-tools/modules GOTOOLCHAIN=local GOPROXY=off go test -overlay=OVERLAY -mod=readonly -count=1 -v -run '^TestReceptionBrowser$' ./internal/provider
```

Terminal 2, with Python Playwright and Chromium installed

```sh
cd DIRECTORY
PYTHONPATH=CHALLENGE python3 CHALLENGE/test/terraform/paired.py
```

Require both exits to succeed. The Go fixture writes atomic snapshots of its TLS mock and selected Terraform state attributes under the private directory. It never sends raw state to the player. Each Python server reads only its team's snapshot. The normal browser entry point displays those rows and scores hypothetical permissions. The browser cannot select a team, destination, executable or Terraform argument. The fixed test waits for reset and organizer cleanup signals. Only the harness can request removal and retry.

| Observed checkpoint on both builds | Rows in TLS fake | Terraform instances | Other observations |
| --- | ---: | ---: | --- |
| Created per team | 3 | 2 | Empty plan, separate TLS origins |
| Reset per team | 3 | 2 | A simulated check-in makes plan exit 2, apply updates one row, next plan exits 0 |
| Blue removal denied four times | 3 | 1 | Parent identity retained, browser shows failure |
| Green removed while blue failed | 0 | 0 | One delete attempt |
| Blue removed after retry | 0 | 0 | Five total attempts, status refresh confirms removal |

The fake models the space deletion cascade by clearing its record and revision arrays only in its successful deletion handler. Each snapshot checks the actual arrays and Terraform instance list. The fixture reuses numeric IDs across distinct TLS origins. Team isolation here means distinct servers, Terraform working directories and state within the test, without user authentication. The browser receives snapshots at lifecycle checkpoints. Permission choices remain educational booleans in the local server. No real kintone ACLs or hosted grading are exercised.

The paired test also delivers each typed operation twice through the internal dispatcher with a fresh object client and the same private fixture.sqlite. Create validates the resources the Go fixture already created. Reset and removal use one-shot file signals for the existing fixed steps. A second signal would fail the test. The original Terraform count assertions remain in force. The versioned test record stores an ownership fingerprint and observed counts without roster contents. It survives teardown as replay evidence. The AWS entry point, SDK and official artifacts are not involved.
