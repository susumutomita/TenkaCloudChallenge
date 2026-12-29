# I saw someone else’s memo

[日本語](README.ja.md)

A friend used AI to build a memo app overnight. A reader saw a stranger's private note. Your friend restricted some actions and left you the console. Trace the report, restore the six rules and confirm that people can still use their own notes.

This is a local exercise for one team. Allow 60–90 minutes. It has no built-in time limit, cloud region or billable resources. Participants need a browser. They need no Cloudflare account, Node.js installation or command line.

## Play

1. On the TenkaCloud problem page, choose **Start / resume**, then **管理画面 / Console**. Use the language button for English or Japanese.
2. In **Overview**, read the rules and the reporter's name. Filter the incident archive in **Logs**. Compare successful reads with the **D1** tables. Submit the private memo number and owner's name, separated by a space, on the problem page.
3. Open **Edit code** and change the single file `index.js`. **Deploy** starts the new version. The HTTP panel lets you try both practice users and signed-out requests. Open **アプリ / App** from the problem page to register a new fictional user. Use fictional data only.
4. In **Checks**, run the checks and submit the four receipts in the matching fields on the problem page. A failed check points to the rule and gives an example.
5. **Deployments** restores code without changing D1. **Reset to the initial state** erases changes, including new memos. **Stop (keep data)** preserves code and D1 for the next start.

The incident is historical. The starting Worker keeps private notes restricted. It also restricts some legitimate sharing and editing, treats some search symbols as patterns and varies the reply for unavailable records. Compare the original report with the behavior of the version you are editing.

## Scoring

Difficulty 3. Five checks at 40 points each give 200 points. Each wrong submission costs 2 points. The three hints per check cost 0, 8 and 12.

| Check | Evidence |
| --- | --- |
| `who-was-seen` | The incident archive and the two D1 tables identify one memo and owner. |
| `reading` | Readers can open shared records, owners can read their own and private records stay private. |
| `changing` | Owners can edit and delete. The owner reads back unchanged data after another user's request. |
| `searching` | Results belong to the caller and match the literal text, including punctuation. |
| `same-answer` | For each operation the status and body agree for unavailable and missing notes. |

The four live checks first require normal use. Each registers fresh users, creates notes through the deployed API and cleans up afterwards. The verifier repeats the check on submission. Changing code can invalidate a receipt. Neither the source nor the editor history determines the score.

## Components and limits

- `local/console/cloudflare/` has the editor, versions, D1 browser, logs and HTTP gateway. `local/console/problem/` supplies the app, incident, rules and grading. Only the console receives `FLAG_SEED`. Standalone Compose creates a random local seed on first use.
- TenkaCloud accepts one origin per Docker exercise. Two links on that origin open the console at `/` and a trusted page at `/app/`. The latter reads the deployed Worker's API as data. Changes to the Worker's own HTML appear only on the standalone app port. The verifier listens separately.
- `local/runner/` owns the pinned official engine and the D1 adapter. It receives no grading secret, publishes no ports and joins only a project-private internal network. The Worker gets D1 and no internet service. Both containers run as non-root with read-only roots, dropped capabilities and resource limits. Keep this exercise on loopback.
- Deployments start in a disposable store before switching the live process. Startup errors keep the previous version. A stalled request times out after ten seconds and the supervisor restarts the Worker on the same data. The console polls for long operations to fit the host's five-second gateway limit.
- D1 and versions use two Docker volumes. Live logs are transient and bounded to 500 lines. The incident archive can be reconstructed after a restart. No external web assets or cloud services are involved.

## Local verification for authors

From the repository root, use Node.js with tar on Linux x64 or arm64. The first run downloads the pinned npm archive into `$XDG_CACHE_HOME/tenka` (default `~/.cache/tenka`). Each run checks SHA-256. The integration test skips other platforms. Its reference implementation stays outside both image contexts.

```sh
make install
node --test challenges/cloudflare-memo-leak/problem.test.mjs
make agent-gate
```

For a standalone run with Docker Compose, build once while connected. The next command can run offline.

```sh
cd challenges/cloudflare-memo-leak/local
docker compose build
docker compose up -d --wait --no-build --pull never
```

Open [Console](http://127.0.0.1:18080/) or [App](http://127.0.0.1:18080/app/). The Worker's own page is at [port 18082](http://127.0.0.1:18082/). Port 18081 is for the verifier. Use `docker compose stop` and `docker compose start` to pause and resume. At the end, `docker compose down -v` removes this exercise and erases its volumes.

For a browser rehearsal, use both languages at desktop and phone widths. Trace the incident from the screen, submit a syntax error, confirm the old version answers, repair the rules and run the checks. Restore an earlier version, then reset. In a TenkaCloud event, start the environment from the participant portal, submit all five answers without hints, check for 200 points and resume after a stop. Use the event's teardown when finished.
