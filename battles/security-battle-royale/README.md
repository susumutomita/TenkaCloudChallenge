# Security Battle Royale

> Japanese: [README.ja.md](./README.ja.md)

The participants take over a small online shop with holes. Attacks arrive every minute. They close the holes while the shop stays open. The team that closes them early, without locking out customers, wins.

| Item | Value |
| --- | --- |
| Category | Battle |
| Difficulty | 3 / 5 |
| Expected time | 60 to 90 minutes |
| Runs on | AWS only |

## What the participants do

1. Press "Start scoring" on the page of the problem.
2. Open a shell on the server from CloudShell, which opens in the browser. They install nothing.
3. Read the log of the shop and find requests that no customer would make.
4. Repair the program of the API, about 70 lines of Python, and restart it with one command.

The text leads through the first hole step by step. The others are up to the participants.

## Scoring

| That minute | Points |
| --- | --- |
| The page, a picture and the staff's list of customers all came back | +100 |
| One of the three did not come back | 0 |
| An attack got through | -10 to -20 for each of seven, 95 in total |
| A customer with the right password could not sign in | -50 |

A shop that nobody repairs earns 5 points a minute. There are no points and no penalties before a team presses "Start scoring".

Every team gets the same attacks. Attacking another team earns nothing.

[OPERATOR.md](./OPERATOR.md) describes what the text does not tell the participants.

## What is created

A VPC, one EC2 t3.small and roles. EC2 and its public address cost money while they run. Everything is created in the AWS Region that TenkaCloud uses. "Cloud connections" on the organizer's screen shows which one. Remove the environment after the event.

## Files

| File | Content |
| --- | --- |
| [`shop/`](./shop/) | The shop that runs on the server |
| [`template.yaml`](./template.yaml) | What is created in the AWS account of a team |
| [`metadata.json`](./metadata.json) | Text, scoring and hints |
| [`OPERATOR.md`](./OPERATOR.md) | For organizers: rehearsal, answers and times |

To try the shop on your own machine, run this and open `http://localhost`:

```bash
docker compose -f battles/security-battle-royale/shop/docker-compose.yaml up --build
```

The program has holes on purpose. Do not run it where others can reach it.
