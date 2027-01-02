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

In the AWS console, open **Systems Manager**. In Parameter Store, select the name ending in `/hello`. Find the **Value** field. Submit the entire value, from `TC{` through the final `}`. A correct answer earns 100 points.

In solo play, select **Open the lab** and use the AWS console.

**Optional commands during an event** are available only if the participant page shows **SSO Credentials** with a **CLI / SDK temporary credentials** section. Follow the on-screen terminal setup in that case. Otherwise, use the AWS console.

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

In new events, deductions apply immediately. Starting at 0, opening both hints in order takes you to -20 and then -50. A correct answer adds 100, bringing you to 50.

## Learning goals

- Read a value that is stored in the Parameter Store of AWS
- Go once through what every problem asks for: read something, submit it, and get points

## Related files

- [`metadata.json`](./metadata.json) — problem metadata
- [`template.yaml`](./template.yaml) — one-page CFn template (SSM Parameter + a scoped IAM Role only)
