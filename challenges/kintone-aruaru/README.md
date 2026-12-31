# kintone Classics: The Reception App We Thought Was Safe (kintone-aruaru)

[日本語](README.ja.md)

**Make all four people smile to win.** A Challenge of about three minutes on classic slip-ups with kintone permissions, deployed to AWS. Difficulty 1, 100 points, `flag` scoring.

In an event reception app, the personal details everyone thought were safe were not. Participants listen to four people in trouble and fix the app with kintone settings only. The faces change with every fix.

| Who is in trouble | Slip-up | Fix |
| --- | --- | --- |
| Guest: "My number still shows, though it was hidden" | Forgot to publish | Press "Update app" |
| Organizer: "The receptionist can delete the guest list" | Allowed too much | Clear "Delete records" for Everyone |
| Receptionist: "Even the names are hidden, I cannot check anyone in" | Hid too much | Give "View" on the name back |
| Nagi wants to keep the visit a surprise | Left on the list | In Permissions for records, clear View for Everyone when Type is Surprise guest |

This is unofficial material, not affiliated with Cybozu, Inc. kintone is a registered trademark of Cybozu, Inc.

## Participant route

1. Open **PlayUrl** under "Access URLs", near the bottom of the problem page. There is no login and nothing to prepare.
2. Press **Start** and fix the settings.
3. When all four smile, the code `TC{…}` appears. Paste it into the problem page and submit it.

## A real kintone, and practice mode

| | Real kintone | Practice mode (default) |
| --- | --- | --- |
| Where participants fix the app | kintone's own app settings, in a second window | Practice app on the exercise page |
| Needs | A kintone environment and two users | Nothing |
| Label on the page | "Real kintone" | "Practice mode (not kintone)" |
| How to start | See "Run it on a real kintone" | Just deploy it |

Practice mode imitates only the settings this exercise needs. It does not connect to kintone.

The gear at the top right of the record list opens the Form tab. Select Settings and find Permissions at the bottom of the left column. Choose App, Records or Fields. Only Name and Phone have field permissions configured.

Save changes only the draft. Cancel discards the current edits. Press Update app, review the list of changed settings and confirm with the same button. Hinata’s list and the four faces reflect the change. The app returns to the record list. Use the gear again for the next change.

Use Tab and Shift+Tab to move, Space to toggle a checkbox, Enter to press a button and Esc to dismiss confirmation. The stacked mobile layout is specific to this exercise. On December 31, 2026, the maintainer checked the English kintone interface for navigation, permission items and row order, saving, updating and the return to the list. The Japanese interface and 390px layout have not been compared with a live tenant.

## What the template creates

| Resource | Purpose |
| --- | --- |
| `AWS::Lambda::Function` | Serves the page, prepares the app and judges it. Python 3.12, 1,024 MB, 28-second timeout |
| `AWS::ApiGateway::RestApi`, `Method`, `Deployment`, `Stage`, `AWS::Lambda::Permission` | The address participants open. Refuses more than 10 requests a second (bursts of 20) |
| `AWS::IAM::Role` (for the function) | Reads one parameter, the kintone login |
| `AWS::IAM::Role` `ParticipantViewerRole` | Only the common permissions to sign in to the console. Not needed for this problem |

It creates no VPC, server, database, bucket or log group.

The state of a round travels in the participant's browser, signed. Nothing stays on the server. A different browser starts from the beginning.

## Scoring

- `flag` scoring. TenkaCloud removes the answer, the `SmileCode` output, from what participants see. The code is derived from `FlagSeed`, which differs for every deployment, and is not sent to the participant's browser until all four smile.
- The judge looks at the result from the side of Hinata, the receptionist. **It never reads how the settings are written.** On a real kintone it calls "get records" and "evaluate record permissions" with Hinata's login.
- Hinata must see all five regular names and be able to check them in, without seeing phone numbers or being able to delete records. Nagi must be absent from reception while the manager still sees the original, unchanged registration.
- Shortcuts do not work: closing the app, taking editing away as well, or erasing the numbers. Each has a test.
- Opening every hint costs 50 points. Each wrong submission costs 5.

## Safety boundary

- The address has no login. Whoever knows it can open it. Keep a team's address inside the team.
- Codes and round states use a different key for each team. A state brought from another team starts from the beginning.
- Passwords for a real kintone live only in a Parameter Store SecureString. They appear neither on the page nor in any reply, and the function writes no logs. They are sent only to `https://*.cybozu.com`, `*.kintone.com` or `*.cybozu.cn`.
- Anyone in the same AWS account who can read Parameter Store can read that login. When other problems share the account, check what their participants may read.
- The six guests are fictional and their phone numbers are made up.

## What has been checked

The table below covers the earlier version. The four-person version was checked in practice mode and with a local double. Visitor completion time has not been measured.

| Check | Result |
| --- | --- |
| Deploy two teams to TenkaCloudSimulator with TenkaCloud's own cloud deployment code | All 8 resources reached `CREATE_COMPLETE`; the answer is not among the outputs participants see |
| Open the deployed address in a browser and solve it | The code matched `SmileCode`, and did not match the other team's |
| Delete with the same deployment code | Stacks, functions and APIs were gone and the address answered 404 |
| Run a whole event on TenkaCloud's organizer and participant screens, against the simulator: create, deploy, start, solve, submit, tear down | Both teams were ready in about 10 seconds. A team's own code scored +100, another team's code cost 5 points, and one team could not open the other's page. No resource of the problem was left |
| Create and destroy with Terraform 1.14 (`aws_cloudformation_stack`, AWS provider 6.75) | It worked after creation; nothing was left after destruction |
| The former steps of "Try only this problem on AWS", with TenkaCloud before its move to Rust, against the simulator | Deploy, solve, delete and deploy again worked. The simulator has no change sets, so the deploy command alone was replaced with a stack creation |
| Read the login from a SecureString in the simulator | With a field missing, the page stops and says why. It does not turn into practice mode |

The whole-event run used `make local` of TenkaCloud before its move to Rust ([TenkaCloud #3695](https://github.com/susumutomita/TenkaCloud/pull/3695)) and the released simulator v0.2.0. On the Rust version, [TenkaCloud #3760](https://github.com/susumutomita/TenkaCloud/pull/3760) with simulator v0.3.7, one team was taken through creating, deploying, solving and submitting. Teardown and the separation of two teams were not checked there. In the other simulator rows a small test relay let the browser open the address. The cloud builds of both screens list the problem without any change. The Terraform check needs a simulator that supports `GetTemplate`.

**It has not yet run on real AWS or against a real kintone.** For a real kintone, only tests against a stand-in built from the official [OpenAPI description](https://github.com/kintone/openapi-spec) have passed. Pass the check below before you rely on it.

## Hold an event on the simulator

This needs no AWS account. One computer is enough. It needs a TenkaCloud that includes [TenkaCloud #3760](https://github.com/susumutomita/TenkaCloud/pull/3760), and [what its build needs](https://github.com/susumutomita/TenkaCloud/blob/main/docs/local-host.md), such as Rust. Run it in the `TenkaCloud` folder. The first build takes several minutes.

```bash
make local
```

1. Open the organizer screen, `http://127.0.0.1:5174`, and enter the Organizer key printed in the terminal.
2. Open **Cloud connections** and press **Add connection**. Account `000000000000` is already filled in. Then press **Verify**.
3. Create an event, search for `kintone`, select the problem, deploy it and start the event.
4. Open the participant screen, `http://127.0.0.1:5175`, enter a team key, and press **Open environment** near the bottom of the problem page.

Only practice mode works there. The simulator's Python has no TLS, so it cannot reach a real kintone. Only a browser on the same computer can open the screens.

## Try only this problem on AWS

Before you hold an event, you can deploy a single stack and play it. This does not check submission and scoring. Run it in the `TenkaCloud` folder, with AWS CLI version 2 signed in to the target account. The login must be allowed to create CloudFormation stacks, Lambda functions, API Gateway APIs and IAM roles.

```bash
make local-build
eval "$(aws configure export-credentials --format env)"
AWS_REGION=ap-northeast-1 make deploy-battles BATTLES="problems/challenges/kintone-aruaru" TEAM_SLUG=booth
WAIT_FOR_DELETE=true AWS_REGION=ap-northeast-1 make destroy-battles BATTLES="problems/challenges/kintone-aruaru" TEAM_SLUG=booth
```

The second loads the temporary key of your sign-in into this terminal. Check that the account number printed first is the one you mean to use.

Open the `PlayUrl` that the third line prints. It works if the code that appears when all four smile equals the `SmileCode` printed next to it. The fourth line deletes the stack. These steps have not yet been run with the Rust version of TenkaCloud.

## Run it on a real kintone

### Check first

- **Contract.** The published terms of the kintone developer license do not allow demo use, or one account shared by several people. For an exhibition, use an environment you have a contract for, or one whose use Cybozu has confirmed. Start a 30-day free trial late enough to cover the day.
- **Two users.** One creates the app and is logged in on the visitors' browser (`user`); the other plays Hinata (`staffUser`). Make both ordinary users created for the exhibition. Do not use a cybozu.com administrator. If Hinata's user is a kintone system administrator, permissions give different results.
- To keep the visitors' user apart from the one that creates the app, also set `playerUser`.
- **Two-factor authentication, SAML or IP address restrictions** can block password authentication for the API.

### Steps

1. In the competitor account, in the Region where the problem is deployed, open Systems Manager → Parameter Store → **Create parameter** in the AWS console.
   - Name: `/tenkacloud/kintone-aruaru`
   - Tier: Standard. Type: **SecureString**. KMS key: the default `alias/aws/ssm`
   - Value: this JSON. Do not leave it in a chat or a file.

   ```json
   {
     "baseUrl": "https://<subdomain>.cybozu.com",
     "user": "…", "password": "…",
     "staffUser": "…", "staffPassword": "…"
   }
   ```

2. Check it. This needs only the AWS CLI and Python 3.

   ```bash
   login() { aws ssm get-parameter --name /tenkacloud/kintone-aruaru --with-decryption --query Parameter.Value --output text; }
   login | python3 tools/preflight.py         # only logs in as both users
   login | python3 tools/preflight.py --full  # builds one app, fixes it step by step, compares the faces
   ```

3. Deploy the problem from TenkaCloud. A stack that is already deployed switches over within about a minute.
4. Log in to kintone as `user` (or `playerUser`) in the visitors' browser beforehand.

Deleting the parameter returns to practice mode.

### Limits

- **One team at a time, in one browser.** All teams share the visitors' user, who can also change other teams' apps. Opening the same address in a second browser puts that team's app back to its first state.
- Each team gets one app named 「イベント受付 xxxx」. **Start over** puts that same app back and uses it again. kintone has no public API that deletes an app, so **delete it by hand afterwards.** Deleting the stack does not delete the app.
- kintone limits API requests per app and day (10,000 on the Standard course). While the clock runs, the exercise uses up to three requests every 3 seconds including the manager check. Allow about 2 hours 45 minutes per app before setup overhead. Change teams during a long exhibition.

## Cost and teardown

- Lambda execution and API Gateway requests cost money. Neither is charged while nobody uses the page. The login is a Standard parameter, which has no additional charge.
- The organizer chooses the Region. It needs Lambda with Python 3.12 and API Gateway REST APIs.
- Plan about three minutes per person.
- The event's **Teardown** deletes the stack and every AWS resource in it. By hand, delete only the parameter `/tenkacloud/kintone-aruaru`, if you made it, and the kintone apps.

Notes for an exhibition booth, with the answer, are in [BOOTH.ja.md](BOOTH.ja.md) (Japanese).

## For authors

```
app/                source of the page and the function
template.yaml       the template that is deployed, with app/ embedded
tools/build.py      embeds app/ in template.yaml (--check reports a difference)
tools/serve.py      runs the same function on your computer, without AWS or Docker
tools/preflight.py  the organizer's check of a real kintone
test/               tests
```

```bash
python3 tools/serve.py                 # http://127.0.0.1:8080/
python3 -m unittest discover -s test
node --test test/*.test.mjs
```

After changing `app/`, run `python3 tools/build.py`. The repository's `make agent-gate` runs the tests too.
