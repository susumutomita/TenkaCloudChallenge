# Settings Viewer for the Support Desk

> 日本語版: [README.ja.md](./README.ja.md)

A beginner Challenge about the rights of a tool. Participants take over a small tool of the support desk, find out that it also reads what nobody at the desk may see, and correct what it may read. They need a browser and nothing else, in a local competition and on AWS.

| Field          | Value                                                                         |
| -------------- | ----------------------------------------------------------------------------- |
| Category       | Challenge                                                                     |
| Difficulty     | 2 / 5 (beginner)                                                              |
| Estimated time | 15 to 20 min                                                                  |
| status         | `draft`                                                                       |
| Scoring        | `multi-flag`: two answers with 50 points each, `wrongAnswerPenalty` 5 for each |

## Story

The support desk of Tenka Cloud looks up settings with the settings viewer, for example the hours of the telephone line. The person who looked after it has moved to another team. From tomorrow everybody at the desk will use it, and the security team asks: "Does this tool also read settings that the support desk must not see?"

## What the participant does

1. Open `DeskUrl` and answer three customers. Each button looks up one public setting. The page also shows the full name of the place that was read.
2. Read the handover note. A name that starts with `/` is read as it is.
3. Find the place of the password in "How the tool is set up": `RELEASE_TOKEN_PARAM` is `/{NamePrefix}/internal/release-token`.
4. Look up that full name. The page shows `TC{…}`. This is the first answer.
5. Enter it in "Check before you hand it over". The page now shows seven settings and whether the tool should and can read them. Rewrite the scope `/{NamePrefix}/*` until every line is right.
6. With `/{NamePrefix}/public/*` the page shows a handover code. This is the second answer.

`/{NamePrefix}/public*` also covers `public-draft`, and `*/public/*` also covers another team. The page marks that line as wrong.

## What gets deployed

| Resource | Purpose |
| --- | --- |
| `SettingsViewerFunction` (`AWS::Lambda::Function`) | Python 3.12, 128 MB. Serves the page and reads settings by name |
| `SettingsViewerRole` (`AWS::IAM::Role`) | Execution role of the function. It may read `/{NamePrefix}/*`, which is too much |
| `Desk` and its method, stage and deployment (`AWS::ApiGateway::*`) | The address of the page |
| Six `AWS::SSM::Parameter` | Three public settings, one that is not announced yet, two internal ones |
| `ParticipantViewerRole` (`AWS::IAM::Role`) | The participant's role. It may read `/{NamePrefix}/public/*` and nothing about the function |

There is no EC2 instance, VPC, NAT or load balancer.

The first answer comes from a real decision about rights: the function reads with its execution role, on AWS and on the Simulator. In the second task the function works out what a scope would cover, with the same rules for `*` and `?` as IAM. It does not change its role. The page says that the administrator of the account does that.

## Hints (cost points)

| Answer | Hint | Content | Penalty |
| --- | --- | --- | --- |
| Password | scope-1 | What the tool puts in front of a name, and when it does not | -5 |
| | scope-2 | Where the place of the password is written | -10 |
| | scope-3 | The steps | -10 |
| Handover code | repair-1 | A small example with `/shop/open*` and `/shop/open/*` | -10 |
| | repair-2 | The steps | -15 |

## Safety

- Both answers are random for every deployment. The first is in one internal setting, the second in the environment of the function. The participant's role may read neither.
- The page has no sign-in. Its address cannot be guessed. Whoever has it can read the made-up settings of this problem and nothing else, and can write nothing.
- On AWS the page takes at most 20 requests a second. The Simulator has no such limit, so the template leaves it out there.

## Cost and clean-up

Nothing costs money while nobody uses the page: Lambda and API Gateway charge for each request, and Standard parameters are free. Everything is created in the AWS Region that TenkaCloud uses. "Cloud connections" on the organizer's screen shows which one. Deleting the stack removes everything.

## Changing the page

`desk.py` is the source of the function and its page. `make build` copies it into `template.yaml`. The copy is in ASCII, because CloudFormation garbles other characters in some places.

```sh
make install
make build
make agent-gate
```

## Files

- [`metadata.json`](./metadata.json) — texts, hints and scoring
- [`desk.py`](./desk.py) — the function and its page
- [`template.yaml`](./template.yaml) — CloudFormation template
- [`simulation.json`](./simulation.json) — what the problem needs from the Simulator
