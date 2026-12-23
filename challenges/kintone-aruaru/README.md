# kintone Classics: The Reception App We Thought Was Safe (kintone-aruaru)

[日本語](README.ja.md)

**Make all three people smile to win.** A local Challenge of about three minutes on classic slip-ups with kintone permissions. Difficulty 1, 100 points, `verify` scoring.

In an event reception app, the personal details everyone thought were safe were not. Participants listen to three people in trouble and fix the app with kintone settings only. The faces change with every fix.

| Who is in trouble | Slip-up | Fix |
| --- | --- | --- |
| Guest: "My number still shows, though it was hidden" | Forgot to publish | Press "Update app" |
| Organizer: "The receptionist can delete the guest list" | Allowed too much | Clear "Delete records" for Everyone |
| Receptionist: "Even the names are hidden, I cannot check anyone in" | Hid too much | Give "View" on the name back |

This is unofficial material, not affiliated with Cybozu, Inc. kintone is a registered trademark of Cybozu, Inc.

## A real kintone, and the practice server

| | Real kintone | Practice server (default) |
| --- | --- | --- |
| Where participants fix the app | kintone's own app settings, in a second window | Left side of the exercise page |
| Needs | A kintone environment and two users | Docker only |
| Label on the page | "Real kintone" | "Practice server (not kintone)" |
| How to start | See "Run it on a real kintone" | Just start it |

The same code prepares the app and judges it in both. The practice server implements only the API calls this exercise needs, following [kintone's official OpenAPI description](https://github.com/kintone/openapi-spec).

**What has been checked:** on the practice server, a browser run on Linux through `make local` covered creating an event, starting three teams (about 5 seconds each), solving, scoring, stopping and resuming, starting over, and teardown. With the base image cached, starting and solving work while Docker has no Internet. macOS and Windows are unchecked. **It has not yet run against a real kintone.** What has been checked is a stand-in built from the official description, that the connection details arrive through `make local`, and that a failed connection is shown on the page. Pass `tools/preflight.mjs --full` before you rely on it, and open the settings link in a browser too.

## Scoring

- The judge calls kintone's "get records" and "evaluate record permissions" with the login of Hinata, the receptionist. **It never reads how the settings are written.** Any settings with the same effect are right.
- The code appears when four things hold at once: the six names are visible, "Came" can be ticked, phone numbers are hidden, and records cannot be deleted.
- Shortcuts do not work: closing the app, taking editing away as well, or erasing the numbers. Each has a test.
- The code is derived from `FLAG_SEED`, which differs on every start. It is not sent to the participant's browser until all three smile.
- Opening every hint costs 50 points. Each wrong submission costs 5.

## Components and safety boundary

```
local/
├── docker-compose.yml   two services, listening on 127.0.0.1 only
├── web/                 the participant's page; holds no password and no answer
└── desk/                prepares the app, looks through Hinata's login, /verify, practice server
tools/preflight.mjs      the organizer's check of a real kintone
test/                    node --test
```

- Both services run as a non-root user with a read-only file system and no capabilities.
- The participant's practice login (`kanri` / `practice`) is public on purpose. It can change only that team's practice app.
- Passwords for a real kintone go to `desk` only. They appear neither on the page nor in the logs. They are sent only to `https://*.cybozu.com`, `*.kintone.com` or `*.cybozu.cn`.
- The six guests are fictional and their phone numbers are made up.

## Start it

Run `make local` in TenkaCloud, create an event at the organizer URL it prints, and choose this problem. Participants select **Start / resume**, then **Open environment**. Docker and Docker Compose are required.

- `make local` needs the Internet at every start.
- Practice or real is decided when a team first starts. Changing the environment variables later does not switch it.
- Notes for an exhibition booth, with the answer, are in [BOOTH.ja.md](BOOTH.ja.md) (Japanese).

To run this problem alone (for authors):

```bash
FLAG_SEED=dev docker compose -f local/docker-compose.yml up --build
# http://127.0.0.1:18080
```

## Run it on a real kintone

### Check first

- **Contract.** The published terms of the kintone developer license do not allow demo use, or one account shared by several people. For an exhibition, use an environment you have a contract for, or one whose use Cybozu has confirmed. Start a 30-day free trial late enough to cover the day.
- **Two users.** One creates the app and is logged in on the visitors' browser (`KINTONE_USER`); the other plays Hinata (`KINTONE_STAFF_USER`). Make both ordinary users created for the exhibition. Do not use a cybozu.com administrator. If Hinata's user is a kintone system administrator, permissions give different results.
- To keep the visitors' user apart from the one that creates the app, also set `KINTONE_PLAYER_USER`.
- **Two-factor authentication, SAML or IP address restrictions** can block password authentication for the API.

### Steps

1. In the terminal that runs `make local`, set the following. Do not leave passwords in files or paste them into a chat.

   ```bash
   export KINTONE_BASE_URL=https://<subdomain>.cybozu.com
   export KINTONE_USER=…  KINTONE_STAFF_USER=…
   read -rs KINTONE_PASSWORD;       export KINTONE_PASSWORD
   read -rs KINTONE_STAFF_PASSWORD; export KINTONE_STAFF_PASSWORD
   ```

   With only some of them set, the problem does not start. It never falls back to the practice server silently.

2. Check it (Node.js 22.18 or later).

   ```bash
   node tools/preflight.mjs         # only logs in as both users
   node tools/preflight.mjs --full  # builds one app, fixes it step by step, compares the faces
   ```

3. Run `make local` in the same terminal. Log in to kintone as `KINTONE_USER` in the browser beforehand.

### Limits

- A team's first start creates one app named 「イベント受付 xxxx」. **Start over** puts that same app back and uses it again. kintone has no public API that deletes an app, so **delete it by hand afterwards.**
- All teams share the visitors' user, who can also change other teams' apps. Run one team at a time.
- kintone limits API requests per app and day (10,000 on the Standard course). The exercise uses two requests every 3 seconds while the clock runs and two every 30 seconds otherwise, so one app lasts for about four hours of play. Change teams during a long exhibition.

## Cost and teardown

- Practice server: no cloud resources. The event's **Teardown** removes containers and data. Built images stay.
- Real kintone: runs within your contract or free trial. Delete the app by hand.
- Plan about three minutes per person.

## Tests

```bash
node --test test/*.test.mjs
```

The repository's `make agent-gate` runs them too.
