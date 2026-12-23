# The Roster That Shows Too Much (kintone-open-roster)

[日本語](README.ja.md)

A local Challenge of about ten minutes on the theme of kintone permissions. Difficulty 2, 100 points, `multi-verify` scoring.

A staff roster everyone uses has a "support note" about hospital visits and family matters, and everyone can read it. Closing the roster would stop the work. Participants keep the roster open, protect only the support notes, and finally hand each note back to the person it is about. Every change of settings changes the screens, faces and words of three colleagues at once.

This is unofficial material, not affiliated with Cybozu, Inc. kintone is a registered trademark of Cybozu, Inc.

## The practice server and a real kintone

The same exercise runs in two places, and the same code judges both.

| | Practice server (default) | Real kintone |
| --- | --- | --- |
| Needs | Docker only; no Internet, no kintone contract | A kintone environment and five users |
| Where participants change settings | Left side of the check desk | "App settings" in kintone |
| Label on the page | "Running on a practice server (this is not kintone)" | "Running on kintone" |
| How to start | Just start it | See "Run it on a real kintone" |

The practice server implements only the API calls this exercise needs, following [kintone's official OpenAPI description](https://github.com/kintone/openapi-spec). It does not reproduce kintone's screens or its other features.

**What has been checked:** on the practice server, a browser run on Linux through `make local` covered creating an event, starting, all three checkpoints, scoring, stopping and resuming, and teardown, also with three teams and with the Internet cut after start-up. macOS and Windows are unchecked. For a real kintone there are only tests against a stand-in built from the official description, and a check that a failed connection is shown. It has not yet run against an actual kintone environment. Pass `tools/preflight.mjs --full` before you rely on it.

## Participant route

1. Select **Start / resume** in Participant Portal, then open **Web**.
2. Find HR's reference number `TC{…}` in the support notes on Haruka's screen and submit it (30 points).
3. Make other people's notes readable by Misaki in HR only, with every other item still visible to all. Submit the stamp that appears (40 points).
4. Let each note be rewritten only by the person it is about. Submit the stamp that appears (30 points).

Opening every hint costs 40 points in total. Each wrong submission costs 2.

## Scoring

- The check desk logs in as Haruka, Kenta and Misaki and calls kintone's "evaluate record permissions" and "get records". **It never reads how the settings are written.** Any settings with the same effect pass.
- Shortcuts earn no stamp: closing the app, emptying the notes, clearing the "Person" field, listing people by name, or hiding names too. Each has a test.
- On submission the three screens are checked again. A stamp taken before the settings were undone is not accepted.
- The reference number and the stamps are derived from `FLAG_SEED`, which differs on every start. They are not in the repository or in the `web` image the participant's browser talks to.
- When the app cannot be read (a kintone outage, for example), the answer is an error and not "wrong", so no points are lost.

## Components and safety boundary

```
local/
├── docker-compose.yml   two services, listening on 127.0.0.1 only
├── web/                 the participant's page; holds no login and no answer
└── desk/                prepares the app, looks through three logins, /verify, practice server
tools/preflight.mjs      the organizer's check of a real kintone environment
test/                    node --test
```

- Both services run as a non-root user with a read-only file system and no capabilities.
- The participant's practice login (`tantou` / `practice`) is public on purpose. It can change only the settings of that team's practice app.
- Passwords for a real kintone go to `desk` only. They appear neither on the page nor in the logs. They are sent only to `https://*.cybozu.com`, `*.kintone.com` or `*.cybozu.cn`.
- The six people in the roster are fictional.

## Start it

From TenkaCloud:

```bash
make local
```

Open the printed organizer URL, create an event, and choose this problem and your teams. Each participant enters through their own join link and selects **Start / resume**. Docker and Docker Compose are required.

To run only this problem (for authors):

```bash
FLAG_SEED=dev docker compose -f local/docker-compose.yml up --build
# http://127.0.0.1:18080
```

### At a booth

Staff notes for the day (flow, what to say, answers, troubleshooting) are in [BOOTH.ja.md](BOOTH.ja.md), in Japanese.

- **Start it once on the event computer before the day.** The first start downloads the base image. `make local` also needs the Internet every time it starts. Once it is up, play continues without a connection.
- Prepare **one team per visitor**. Opening the next team's link always begins from the initial state, and answers differ per team.
- There is a limit on how many exercises run at once (by default 3 per team and 12 overall). Stop finished teams' exercises in the portal.
- Once started, a team stays on the practice server or on the real kintone. Changing the variables later does not switch it.
- Open Participant Portal on the computer running `make local`. Using Docker problems from another device needs extra options; see TenkaCloud's README.

## Run it on a real kintone

### Check first

- **Contract.** The published terms of the kintone developer license do not allow use for demonstrations or one account shared by several people. For a booth or an event, use an environment under contract, or one whose use you have confirmed with Cybozu. Start a 30-day free trial late enough that it still covers the day.
- **Five users.** The organizer (may create apps), the visitor, and one each for Haruka, Kenta and Misaki. Do not use an everyday user or an administrator as the visitor.
- **Two-factor authentication, SAML or IP address restrictions** can block password authentication for the API.

### Steps

1. Set these variables in the terminal that will run `make local`. Do not save the passwords in a file or paste them into a chat.

   ```bash
   export KINTONE_BASE_URL=https://<subdomain>.cybozu.com
   export KINTONE_ADMIN_USER=…  KINTONE_PLAYER_USER=…
   export KINTONE_HARUKA_USER=…  KINTONE_KENTA_USER=…  KINTONE_MISAKI_USER=…
   read -rs KINTONE_ADMIN_PASSWORD;  export KINTONE_ADMIN_PASSWORD
   read -rs KINTONE_HARUKA_PASSWORD; export KINTONE_HARUKA_PASSWORD
   read -rs KINTONE_KENTA_PASSWORD;  export KINTONE_KENTA_PASSWORD
   read -rs KINTONE_MISAKI_PASSWORD; export KINTONE_MISAKI_PASSWORD
   ```

   With only some of them set, the problem does not start. It never falls back to the practice server silently.

2. Check the environment (Node.js 22.18 or later).

   ```bash
   node tools/preflight.mjs         # only logs in as everyone
   node tools/preflight.mjs --full  # builds one app, solves it and compares the verdicts
   ```

3. Start `make local` in the same terminal. Log in to kintone as the visitor in the browser beforehand.

### Limits

- A team's first **Start / resume** creates one app in kintone. kintone has no public API that deletes an app, so **delete them by hand afterwards.** They are named "社員名簿 xxxxxx".
- All teams share the visitor's user, which can also change another team's app. Run one team at a time.
- There is no "Start over" button. Continue with the next team instead.
- If preparing the app fails, fix the cause, stop the problem and select **Start / resume**. It continues with the same app.

## Cost and teardown

- Practice server: no cloud resources. **Teardown** in the event removes the containers and the volume. Built images remain.
- Real kintone: runs within your contract or free trial. Delete the created apps by hand.
- Plan for 5 to 10 minutes per person.

## Tests

```bash
node --test test/*.test.mjs
```

The repository's `make agent-gate` runs them too.
