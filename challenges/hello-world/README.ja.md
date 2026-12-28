# Hello World (Sample)

> English: [README.md](./README.md)

Challenge / flag-submission の最小 sample 問題。AWS のパラメータストアから値を 1 つ読み、提出すると 100 点。はじめての参加者に競技の流れを知ってもらうときと、環境作成、提出、採点がつながって動くかを確かめるときに使う。

| 項目         | 値                                                            |
| ------------ | ------------------------------------------------------------- |
| カテゴリ     | Challenge (個別演習)                                          |
| 難易度       | 1 / 5 (入門)                                                  |
| 想定時間     | 5〜10 分                                                      |
| status       | `ready`                                                       |
| 採点方式     | `flag` (`points`: 100, `wrongAnswerPenalty`: 5)               |

## ストーリー

天下クラウド株式会社への入社初日。前の担当者は先週いなくなり、「SSM の hello を見て」という 1 行のメモだけが残っていた。参加者は、パラメータストアにある `/{NamePrefix}/hello` の値を読み、そのまま提出する。

## デプロイされるもの

- `AWS::SSM::Parameter` (`/{NamePrefix}/hello`、Standard tier、値は deploy ごとの `TC{…}`)
- `ParticipantViewerRole` — 競技者が AWS Console で読み取り専用 AssumeRole するための IAM Role
  - `ssm:GetParameter` / `GetParameters` / `GetParametersByPath` を自分の prefix だけに scope
  - Parameter 詳細画面に必要な `ssm:DescribeParameters` はチーム専用 AWS account 内でのみ許可

EC2 / VPC / 公開エンドポイントは作らない。 SSM Standard tier は料金ゼロ。どれも、TenkaCloud が使っているリージョンに作られる。どこかは、主催者の画面の「クラウド連携」に出る。

## 解き方

**AWS の大会:** 問題ページの `ParameterConsoleUrl` で **「AWS で開く」** を押す。この問題のロールでサインインし、このスタックのパラメータのページに着く。「値」 (Value) の欄の `TC{…}` を提出する。

**ローカル開催:** 画面の上の **「Simulator Console を開く」** → **「Systems Manager」** → 名前が `/hello` で終わるもの、の順に開き、「値」の欄を見る。

**コマンド:** **「SSO 資格情報」** の **「CLI / SDK の一時資格情報」** で鍵を発行し、画面の手順どおりにターミナルを準備してから、次を打つ。

```bash
aws ssm get-parameter --name /{NamePrefix}/hello --query Parameter.Value --output text
# → "TC{デプロイごとのランダム値}"
```

値はデプロイごとのランダムな文字で、`NamePrefix` からは推測できない。鍵はこの問題のロールの権限を持ち、画面に出る期限で切れる。

ロールの Console / CloudShell 権限は、1 チームが AWS アカウントを専用で使う開催を前提にしている。

## ヒント (開くと減点)

| ヒント | 内容 | 減点 |
| ------ | ---- | ---- |
| hint-1 | `hello` が見つからないときは、画面の地域 (リージョン) を確かめる | -20 |
| hint-2 | 名前ではなく、「値」の欄の中身を全部貼り付ける | -30 |

## 採点

| 状態                            | 得点  |
| ------------------------------- | ----- |
| 正答 (= 値が一致)               | +100  |
| 誤答                            | -5    |

画面の点は 0 より下にならないが、引かれた分は正解の 100 点から引かれる。

## 学習目的

- AWS のパラメータストアに置かれた値を読み出せるようになる
- 値を読んで提出すると点が入る、という競技の流れをひととおり体験する

## 関連ファイル

- [`metadata.json`](./metadata.json) — 問題メタデータ
- [`template.yaml`](./template.yaml) — CFn ペライチ (SSM Parameter + 限定 IAM Role のみ)
