# Hello World Battle (Sample)

> 日本語版: [README.ja.md](./README.ja.md)

The smallest problem, to learn how a Battle is played. Participants keep two programs on one small server running until the end of the round.

| Field | Value |
| --- | --- |
| Category | Battle |
| Difficulty | 1 / 5 (beginner) |
| Estimated time | 30 min |
| status | `ready` |
| Runs on | AWS, or a local competition (needs the virtual machine for servers) |

## What participants do

1. They press **Start scoring** on the page of the problem. TenkaCloud registers the URLs of the server, so nobody copies them.
2. They get into the server once. On AWS they use CloudShell in the browser and install nothing. In a local competition they open the AWS console from **SSO Credentials** and connect to the server in EC2 with Session Manager.
3. When nginx has stopped, they start it with `sudo systemctl start nginx`.

## Scoring

| Every minute | Points |
| --- | --- |
| `/` of nginx and `/healthz` of the API both return HTTP 200 | +100 |
| One of them does not | -100 |

Nothing is scored, up or down, before somebody presses **Start scoring**.

On AWS nginx may need a few minutes after the environment is ready. Starting earlier costs points, so the instructions ask participants to open the page first.

## What the organizer does

Nothing. The disruption `frontend-down` hits every team 10 minutes after the start of the event. TenkaCloud stops nginx on the servers and starts it again after 10 minutes. You can also fire it again at a chosen team from the organizer's page.

## Local competitions

Prepare the virtual machine for servers once, and this problem can be chosen. It uses no AWS account and costs nothing. See [Problems with a server](https://github.com/susumutomita/TenkaCloud/blob/main/docs/local-host.md#problems-with-a-server). The name of the server ends in `.simulator.invalid`, and a browser cannot open it.

## What is created

- A VPC with a public subnet and an Internet gateway
- One EC2 t3.micro with Amazon Linux 2023: nginx on port 80, the Python API on port 8080
- A role for controlling the server through Systems Manager, and the participants' role `ParticipantViewerRole`

EC2 and the public IPv4 address cost money while they run. Everything is created in the AWS Region that TenkaCloud uses. "Cloud connections" on the organizer's screen shows which one. Remove the environment after the round.
