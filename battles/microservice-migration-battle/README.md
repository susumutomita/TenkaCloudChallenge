# Microservice Migration Battle

> Japanese: [README.ja.md](./README.ja.md)

Three services share one old server. The participants move them, one at a time, to AWS Lambda or Amazon ECS. The team that moves without stopping a service and answers fast to the end wins.

| Item | Value |
| --- | --- |
| Category | Battle |
| Difficulty | 3 / 5 |
| Expected time | 120 minutes |
| Runs on | AWS only |

## What the participants do

1. Press "Start scoring" on the page of the problem. All three services start to earn points on the old server.
2. In CloudShell, which opens in the browser, make a Lambda function or an ECS service from the image of a service. They install nothing.
3. Paste the new URL into "Endpoint registration".
4. Find the services that are slow to answer the question of the second half, repair the program, and roll out a new image.

## Scoring

| That minute | Points for one service |
| --- | --- |
| EC2 answered | +100. From 60 minutes after the start, +10 |
| Lambda answered | +1,000 |
| ECS answered | +1,200 |
| The answer took longer than 1.5 seconds | another -300 |
| No answer | -100 |
| All three are on Lambda or ECS | +5,000, once |

There are no points and no penalties before a team presses "Start scoring". The address of the URL decides where a service runs.

From 90 minutes after the start, a service must also answer `/score?legacy=true` fast. The text tells the participants both times. [OPERATOR.md](./OPERATOR.md) describes the disruption that it does not mention.

## What is created

| Who | What |
| --- | --- |
| The template | A VPC, one EC2 t3.small, three ECR repositories, roles |
| The participants | Lambda functions or ECS services, three in total |

With an ECS service, AWS also creates a Fargate task and an ALB. EC2, Fargate and the ALB cost money while they run. Everything is created in the AWS Region that TenkaCloud uses. "Cloud connections" on the organizer's screen shows which one.

Remove the environment after the event. What the participants created goes with it. Clearing ECS can take about 10 minutes. Only the ECS cluster `default` stays, and it costs nothing.

## Answer

<details>
<summary>Open</summary>

The text contains every command for moving a service. What is left to work out: the order, the places, and how to repair the slow answer.

With `legacy=true` each service waits 2 seconds before it answers. The comment in `src/app.ts` gives the reason: a fault of an app that has been repaired since. Set the wait to 0 inside the old server.

```bash
sed -i 's/2_000/0/' /opt/shop/*/src/app.ts
for name in users orders catalog; do sudo /opt/shop/publish.sh $name; done
```

Then give each place its new image, in CloudShell.

```bash
aws lambda update-function-code --function-name $SHOP-users --image-uri $IMAGES-users:v2
aws ecs update-express-gateway-service --service-arn $ECS_SERVICES-orders --primary-container image=$IMAGES-orders:v2,containerPort=8080
```

</details>
