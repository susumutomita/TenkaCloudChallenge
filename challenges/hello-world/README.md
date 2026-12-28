# Hello World (Sample)

> 日本語版: [README.ja.md](./README.ja.md)

The minimal sample for Challenge / flag submission. Participants read one value from the Parameter Store of AWS and submit it for 100 points. Use it to show newcomers how a competition works, and to check that environments, answers and scoring work together.

| Field          | Value                                                       |
| -------------- | ----------------------------------------------------------- |
| Category       | Challenge (self-paced)                                      |
| Difficulty     | 1 / 5 (beginner)                                            |
| Estimated time | 5 to 10 min                                                 |
| status         | `ready`                                                     |
| Scoring        | `flag` (`points`: 100, `wrongAnswerPenalty`: 5)             |

## Story

It is the first day at TenkaCloud Inc. The predecessor left last week, and all that is left is a note with one line: "look at hello in SSM". Participants read the value at `/{NamePrefix}/hello` in the Parameter Store and submit it as it is.

## What gets deployed

- `AWS::SSM::Parameter` (`/{NamePrefix}/hello`, Standard tier, per-deploy value `TC{…}`)
- `ParticipantViewerRole` — IAM Role competitors AssumeRole into for read-only AWS Console access
  - `ssm:GetParameter` / `GetParameters` / `GetParametersByPath` scoped only to their own prefix
  - `ssm:DescribeParameters` allowed only inside the team's dedicated AWS account so the Console detail view works

No EC2 / VPC / public endpoint is created. SSM Standard tier is free. Everything is created in the AWS Region that TenkaCloud uses. "Cloud connections" on the organizer's screen shows which one.

## How to solve

**In an event on AWS:** select **Open in AWS** at `ParameterConsoleUrl` on the problem page. It signs in with this problem's role and lands on the page of this stack's parameter. Submit the `TC{…}` in the field "Value".

**In a local competition:** select **Open Simulator Console** at the top of the page, then **Systems Manager**, then the name that ends with `/hello`, and look at the field "Value".

**With a command:** issue keys under **SSO Credentials**, **CLI / SDK temporary credentials**, prepare a terminal as the page says, and type:

```bash
aws ssm get-parameter --name /{NamePrefix}/hello --query Parameter.Value --output text
# → "TC{random value of this deployment}"
```

The value is random for every deployment and cannot be derived from `NamePrefix`. The keys have the rights of this problem's role and expire at the time shown.

The role's permissions for the Console and CloudShell are meant for an account that one team has to itself.

## Hints (cost points)

| Hint   | Content | Penalty |
| ------ | ------- | ------- |
| hint-1 | If `hello` is not there, check the region of the screen | -20 |
| hint-2 | Paste all of the field "Value", not the name | -30 |

## Scoring

| State                         | Score |
| ----------------------------- | ----- |
| Correct (= value matches)     | +100  |
| Wrong                         | -5    |

The score on the page does not go below 0, but what was lost is taken off the 100 points for the right answer.

## Learning goals

- Read a value that is stored in the Parameter Store of AWS
- Go once through what every problem asks for: read something, submit it, and get points

## Related files

- [`metadata.json`](./metadata.json) — problem metadata
- [`template.yaml`](./template.yaml) — one-page CFn template (SSM Parameter + a scoped IAM Role only)
