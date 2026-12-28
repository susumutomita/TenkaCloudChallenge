# I saw someone else's memo

A reader reported seeing a stranger's memo in a friend's new app.
This draft tests the behavior expected after the repair using a reference Worker.
The participant UI and grading are pending. The planned five checkpoints are worth 40 points each, for 200 total.

## Local verification

Run this at the repository root with Node.js and tar on Linux x64 or arm64.
Other platforms skip the test.

```sh
node --test challenges/cloudflare-memo-leak/problem.test.mjs
```

The first run downloads the official runtime archive from npm into
`$XDG_CACHE_HOME/tenka`, defaulting to `~/.cache/tenka`.
Each run checks SHA-256 before extraction into a temporary directory.
If verification fails, remove the indicated cached archive and retry.

The test registers two people in D1 and checks owner access, edits, deletion,
sharing, literal search and uniform replies for unavailable records.
It opens no listening ports. No cloud region, billable resources or session limit apply.
Test teardown removes the temporary directory and its D1 data.

The test checks that the Worker receives only D1 and that policy explicitly denies outbound requests.
It also opens the same D1 store in a fresh process to verify that a failed batch leaves the last committed value intact.
The expected duplicate key error appears as `UNIQUE constraint failed` in the log.
Docker network isolation and recovery after forced termination remain unverified.
