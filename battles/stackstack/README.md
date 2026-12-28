# StackStack — Vibe to Production

> 日本語版: [README.ja.md](./README.ja.md)

A message board written by an AI runs on AWS. It cannot go live yet. Participants connect parts that already exist, fix the six things that are missing, and keep them fixed until the end.

| Field | Value |
| --- | --- |
| Category | Battle |
| Difficulty | 4 / 5 |
| Estimated time | 90-120 min |
| Runs on | AWS only |

## What participants do

1. They press **Start scoring** on the page of the problem.
2. They enter the server from CloudShell in the browser and look at the six items with `vibe-status`. They install nothing.
3. They fix one item at a time, in any order. They create no new AWS resources.

| Item | At first | Fixed |
| --- | --- | --- |
| `db_present` | There are no posts | The copy from S3 is in the app's database |
| `auth_enabled` | Anyone can post | A secret word that is not the default is required |
| `rate_limited` | The WAF is not connected | The existing WAF is associated with the ALB |
| `audit_on` | Nothing is recorded | Records are written to S3 |
| `on_rds` | The app uses SQLite | The posts are in RDS, and the app uses it |
| `ssh_closed` | Port 22 is open to the world | The rule is gone from the security group |

The app measures the real state. Nobody reports it.

## Scoring

| That minute | Points |
| --- | --- |
| Each item that is fixed | +100 |
| All six are fixed | +600, and +30,000 more the first time |
| The board does not answer | -100 |
| The answer takes longer than 5 seconds | -25 |

Nothing is scored, up or down, before somebody presses **Start scoring**. [OPERATOR.md](./OPERATOR.md) has the times of the disruptions and how the points change later in the round.

## What is created

An ALB, one EC2 server, a WAF, two S3 buckets and one RDS PostgreSQL database (db.t3.micro). They cost money while they run. Everything is created in the AWS Region that TenkaCloud uses. "Cloud connections" on the organizer's screen shows which one. Remove the environment after the round. Participants create no resources, so nothing stays behind.

## Answers

<details>
<summary>Open</summary>

Run these inside the server.

```bash
. /etc/tenkacloud-vibe/runtime.env
aws s3 cp "s3://$BACKUP_BUCKET/seed-sqlite.sql" ~/seed.sql && sqlite3 "$SQLITE_DB" < ~/seed.sql
sudo systemctl restart tenkacloud-vibe
```

```bash
. /etc/tenkacloud-vibe/runtime.env
tmp=$(mktemp)
jq '.auth_required=true | .auth_token="my-secret-42" | .audit_s3=true' "$CONFIG_FILE" > "$tmp" && sudo mv "$tmp" "$CONFIG_FILE"
sudo systemctl restart tenkacloud-vibe
```

```bash
. /etc/tenkacloud-vibe/runtime.env
aws wafv2 associate-web-acl --web-acl-arn "$WAF_WEB_ACL_ARN" --resource-arn "$ALB_ARN" --region "$AWS_REGION"
```

```bash
. /etc/tenkacloud-vibe/runtime.env
python3 /opt/tenkacloud/vibe/tools/export_sqlite_to_postgres.py > ~/move.sql
PGPASSWORD="$DB_PASSWORD" psql -h "$DB_ENDPOINT" -U "$DB_USER" -d "$DB_NAME" -f ~/move.sql
tmp=$(mktemp)
jq '.database="rds"' "$CONFIG_FILE" > "$tmp" && sudo mv "$tmp" "$CONFIG_FILE"
sudo systemctl restart tenkacloud-vibe
```

Close SSH from CloudShell. The `ssh_closed` line of `vibe-status` shows the ID.

```bash
aws ec2 revoke-security-group-ingress --group-id <sg-...> --protocol tcp --port 22 --cidr 0.0.0.0/0
```

</details>
