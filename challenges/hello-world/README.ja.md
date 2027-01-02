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

AWS の画面で **Systems Manager** を開き、パラメータストアで名前が `/hello` で終わる項目を選びます。**値**（Value）の欄を見てください。 値を `TC{` から最後の `}` まで、そのまま提出します。正しければ 100 点です。

個人プレイでは **「環境を開く」** を押し、AWS の画面で進めます。

**大会でコマンドを使う場合**　参加者画面に **「SSO 資格情報」** があり、**「CLI / SDK の一時資格情報」** が表示される場合に限り、画面の案内に沿ってターミナルを準備します。表示されなければ AWS の画面で進めてください。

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

新しい大会では、その場で減点される。0 点からヒントを順に開くと -20 点、-50 点になり、正解すると 100 点加わって 50 点になる。

## 学習目的

- AWS のパラメータストアに置かれた値を読み出せるようになる
- 値を読んで提出すると点が入る、という競技の流れをひととおり体験する

## 関連ファイル

- [`metadata.json`](./metadata.json) — 問題メタデータ
- [`template.yaml`](./template.yaml) — CFn ペライチ (SSM Parameter + 限定 IAM Role のみ)
