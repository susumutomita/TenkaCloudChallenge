# StackStack — Vibe to Production

> English: [README.md](./README.md)

AI が作った社内掲示板が、AWS で動いています。まだ公開できません。参加者は、用意済みの部品を設定でつなぎ、足りない 6 つを直して、終わりまで保ちます。

| 項目 | 値 |
| --- | --- |
| カテゴリ | Battle |
| 難易度 | 4 / 5 |
| 想定時間 | 90〜120 分 |
| 動く場所 | AWS だけ |

## 参加者がすること

1. 問題のページで「採点を始める」を押します。
2. ブラウザーで開く CloudShell からサーバーに入り、`vibe-status` で 6 つの項目を見ます。何もインストールしません。
3. 1 つずつ直します。順番は自由です。新しい AWS のリソースは作りません。

| 項目 | 最初の状態 | 直った状態 |
| --- | --- | --- |
| `db_present` | 投稿が空 | S3 の控えを、アプリのデータベースに入れた |
| `auth_enabled` | だれでも書き込める | 初期値でない合言葉を必須にした |
| `rate_limited` | WAF がつながっていない | 用意済みの WAF を ALB に関連付けた |
| `audit_on` | 記録が残らない | 記録が S3 に書かれている |
| `on_rds` | SQLite を使っている | 投稿を RDS に移し、つなぎ先を変えた |
| `ssh_closed` | 22 番が全世界に開いている | セキュリティグループの許可を消した |

値は申告ではなく、アプリが実際の状態を測ったものです。

## 採点

| その 1 分の状態 | 得点 |
| --- | --- |
| 直した項目 1 つにつき | +100 |
| 6 つ全部が直っている | +600。初めて達したときは、さらに +30,000 |
| 掲示板が応答しない | -100 |
| 応答に 5 秒より長くかかる | -25 |

「採点を始める」を押すまでは、得点も減点もありません。障害の時刻と、後半の配点の変化は [OPERATOR.md](./OPERATOR.md) にあります。

## 作られるもの

ALB、EC2 1 台、WAF、S3 のバケット 2 つ、RDS PostgreSQL (db.t3.micro) 1 台です。動いている時間だけ料金がかかります。どれも、TenkaCloud が使っているリージョンに作られます。どこかは、主催者の画面の「クラウド連携」に出ます。競技が終わったら環境を撤去してください。参加者は新しいリソースを作らないので、残るものはありません。

## 答え

<details>
<summary>開く</summary>

サーバーの中で実行します。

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

SSH を閉じる操作は CloudShell で行います。ID は `vibe-status` の `ssh_closed` の行に出ます。

```bash
aws ec2 revoke-security-group-ingress --group-id <sg-...> --protocol tcp --port 22 --cidr 0.0.0.0/0
```

</details>
