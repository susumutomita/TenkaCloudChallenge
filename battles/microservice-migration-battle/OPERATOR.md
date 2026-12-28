# Microservice Migration Battle: operator notes

> For organizers. It contains the disruption that participants are not told about.

## Timetable

Every time counts from the start of the event.

| Minutes | What happens | Told to participants |
| --- | --- | --- |
| 40 | `ec2-latency-injection`: the old server answers on port 80 about 3 seconds later, for 10 minutes. A service that is still there loses 300 points a minute, less the 100 it earns | No. The text says that the old server can suddenly become slow |
| 60 | `support-ended`: a service on the old server earns 10 points in place of 100 | Yes |
| 90 | `old-app-returns`: the scorer asks `/score?legacy=true`. A service that was not repaired takes 2 seconds and loses 300 points a minute | Yes |

Plan an event of 120 minutes. A shorter event never reaches the later rows. The organizer's page can also fire the disruption by hand. Logging in to the server stays fast while the disruption runs, because it slows down only port 80.

## Before the event

Try one team's environment. It creates resources that cost money.

1. Deploy the problem to one team and open the page of the problem as that team.
2. Open `BaseUrlHint` under "Access URLs". It says "Your server is ready" after the server has built its images.
3. Press "Start scoring". Each of the three services earns 100 points a minute.
4. Follow the text for `users` on Lambda and for `orders` on ECS. Both addresses must earn their new points.
5. Remove the environment, and check in the AWS account that no function and no ECS service named `shop-…` is left.

ECS creates its service-linked role `AWSServiceRoleForECS` at the first use in an account. The first command can fail once with `service linked role`. It works after a minute.

## When a team is stuck

| What you see | What to check |
| --- | --- |
| `BaseUrlHint` does not open | The server is still building. After 10 minutes, open a shell on it and read `/var/log/cloud-init-output.log` |
| `AccessDenied` in CloudShell | The name. Only `$SHOP-users`, `$SHOP-orders` and `$SHOP-catalog` are allowed |
| `$SHOP` is empty | CloudShell was opened anew. Paste `SetupCommand` again |
| The Lambda URL says `Forbidden` | One of the two `add-permission` commands is missing |
| A new image changes nothing | The team built `v2` but did not give it to Lambda or ECS |
| Nothing works | "Use this address again" under "Endpoint registration" takes the service back to the old server |

## How it works

- The three images are the same everywhere. AWS's Lambda Web Adapter is in the image. Lambda starts it, the other places do not.
- The server builds the images when it starts and stores them in ECR as `v1`. `/opt/shop/publish.sh <service>` builds again, restarts the service on the server and stores the next version.
- Participants cannot create or change roles. They hand three roles of the stack to Lambda and ECS.
- When the environment is removed, the function `ClearFunction` deletes the team's Lambda functions, ECS services and logs, and waits for ECS to give back the network. If ECS takes too long, the removal of the stack fails with that reason. Remove the environment again a few minutes later.

## Checks without AWS

```bash
node --test battles/microservice-migration-battle/iam-boundary.test.mjs
```

It reads the template: what a participant may create, which roles they can hand over, and whether the removal covers all of it.
