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
