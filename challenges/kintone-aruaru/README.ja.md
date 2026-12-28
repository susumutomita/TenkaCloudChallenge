# kintoneあるある：守ったつもりの受付アプリ（kintone-aruaru）

[English](README.md)

**3人を笑顔にしたらクリア。** kintone のアクセス権の「あるある」を体験する、3分ほどの Challenge です。AWS に配置します。難易度1、100点、`flag` 採点。

イベントの受付アプリで、個人情報を守った「つもり」が、守れていませんでした。参加者は、困っている3人の話を聞き、kintone の設定だけで直します。直るたびに、3人の顔が変わります。

| 困っている人 | あるある | 直し方 |
| --- | --- | --- |
| お客さま「隠したはずの電話番号が見えている」 | 押し忘れ | 「アプリを更新」を押す |
| 責任者「受付の人が名簿を消せてしまう」 | 許しすぎ | Everyone の「レコード削除」を外す |
| 受付「お名前まで隠れて、受付できない」 | 隠しすぎ | 「お名前」の閲覧を戻す |

サイボウズ株式会社とは関係のない、非公式の教材です。kintone はサイボウズ株式会社の登録商標です。

## 参加者の道筋

1. 問題のページの下のほう、「アクセス先 URL」にある **PlayUrl** を開く。ログインも準備もいりません。
2. **スタート** を押し、設定を直す。
3. 3人とも笑うと、合言葉 `TC{…}` が出る。問題のページに貼って提出する。

## 本物の kintone と、練習モード

| | 本物の kintone | 練習モード（既定） |
| --- | --- | --- |
| 参加者が直す場所 | kintone のアプリの設定画面。別のウィンドウで開く | 問題の画面の左側 |
| 必要なもの | kintone 環境と、ユーザー2人 | なし |
| 画面の表示 | 「本物のkintone」 | 「練習モード（kintoneではありません）」 |
| 始め方 | 下の「本物の kintone で動かす」 | そのまま配置 |

練習モードは、この問題に要る設定だけをまねたものです。kintone には接続しません。

## テンプレートが作るもの

| リソース | 役割 |
| --- | --- |
| `AWS::Lambda::Function` | 画面の表示、アプリの用意、判定。Python 3.12、1,024 MB、タイムアウト28秒 |
| `AWS::ApiGateway::RestApi`、`Method`、`Deployment`、`Stage`、`AWS::Lambda::Permission` | 参加者が開く URL。毎秒10件（瞬間20件）を超えるアクセスは断る |
| `AWS::IAM::Role`（関数用） | 接続情報のパラメータ1つを読むだけ |
| `AWS::IAM::Role` `ParticipantViewerRole` | 参加者がコンソールにサインインするための基本権限だけ。この問題では使わない |

VPC、サーバー、データベース、バケット、ロググループは作りません。

遊んでいる途中の状態は、署名を付けて参加者のブラウザに持たせます。サーバー側には残りません。ブラウザを替えると最初からになります。

## 採点

- `flag` 採点です。答えの `SmileCode` Output は、TenkaCloud が参加者の画面から取り除きます。合言葉は、配置ごとに変わる `FlagSeed` から作り、3人が笑うまで参加者のブラウザには送りません。
- 判定は、受付のひなたさんから見た結果で行います。**設定の書き方は読みません。** 本物の kintone では、ひなたさんのログインで「レコードの取得」と「レコードのアクセス権の評価」を呼びます。
- 次の4つが同時にそろうと、合言葉が出ます。6人のお名前が見える。「来場」を付けられる。電話番号が見えない。レコードを消せない。
- アプリごと閉じる、編集まで止める、電話番号そのものを消す、といった近道では出ません。それぞれテストがあります。
- ヒントを全部開くと50点の減点、まちがえて提出すると1回5点の減点です。

## 安全のための境界

- URL にログインはありません。知っている人はだれでも開けます。チームの URL を外に出さないでください。
- 合言葉と途中の状態は、チームごとに別の鍵で作ります。ほかのチームの状態を持ち込んでも、最初からになります。
- 本物の kintone のパスワードは、Parameter Store の SecureString だけに置きます。画面にも返事にも出ません。関数はログを書きません。送る先は `https://*.cybozu.com`、`*.kintone.com`、`*.cybozu.cn` に限ります。
- 同じ AWS アカウントで Parameter Store を読める人は、接続情報も読めます。ほかの問題と同じアカウントに置くときは、その問題の参加者の権限を確かめてください。
- お客さま6人は架空の人物で、電話番号も作りものです。

## 確認できていること

| 確かめたこと | 結果 |
| --- | --- |
| TenkaCloud のクラウド用配布コードで、TenkaCloudSimulator に2チーム分を配置 | 8つのリソースが全部 `CREATE_COMPLETE`。参加者に見える Output に答えは無い |
| 配置した URL をブラウザで開き、クリアまで | 出た合言葉が `SmileCode` と一致。ほかのチームの答えとしては不一致 |
| 同じ配布コードで削除 | スタック、関数、API がすべて消え、URL は 404 |
| TenkaCloud の開催者画面と参加者画面で、大会を1回分通す（作成、配置、開始、クリア、提出、撤去。配置先は Simulator） | 2チームとも約10秒で準備完了。自分のチームの合言葉で +100、ほかのチームの合言葉で −5。ほかのチームのページは開けない。撤去後、この問題の資源は残らない |
| Terraform 1.14（`aws_cloudformation_stack`、AWS プロバイダー 6.75）で作成と破棄 | 作成後に動き、破棄後は何も残らない |
| 「この問題だけを AWS で試す」の以前の手順（Rust に移る前の TenkaCloud、配置先は Simulator） | 配置、クリア、削除、もう一度配置まで動いた。変更セットに未対応の Simulator に合わせ、配置の命令だけスタックの作成に置き換えた |
| 接続情報の読み込み（Simulator の SecureString） | 項目が欠けていると、理由を画面に出して止まる。練習モードには切り替わらない |

大会を1回分通した確認には、Rust に移る前の TenkaCloud（[TenkaCloud #3695](https://github.com/susumutomita/TenkaCloud/pull/3695)）の `make local` と、公開版の Simulator v0.2.0 を使いました。Rust 版では、[TenkaCloud #3760](https://github.com/susumutomita/TenkaCloud/pull/3760) の `make local`（Simulator v0.3.7）で、1チーム分の作成、配置、クリア、提出までを通しています。撤去と、2チームの間の分離は、Rust 版では確かめていません。ほかの Simulator の行では、テスト用の中継を挟んでブラウザから URL を開いています。クラウド用の両画面には、変更なしでこの問題が載ります。Terraform での確認には、`GetTemplate` に対応した Simulator が必要です。

**実際の AWS と、本物の kintone では、まだ動かしていません。** 本物の kintone の処理で確かめたのは、公式の [OpenAPI 定義](https://github.com/kintone/openapi-spec) に合わせた模擬環境でのテストまでです。使う前に、下の点検を必ず通してください。

## シミュレーターで大会を開く

AWS のアカウントは要りません。手元の PC だけで動きます。[TenkaCloud #3760](https://github.com/susumutomita/TenkaCloud/pull/3760) を含む TenkaCloud と、[ビルドに要るもの](https://github.com/susumutomita/TenkaCloud/blob/main/docs/local-host.ja.md)（Rust など）が必要です。`TenkaCloud` のフォルダで実行します。初めてのときはビルドに数分かかります。

```bash
make local
```

1. 開催者画面 `http://127.0.0.1:5174` を開き、ターミナルに出た Organizer key で入ります。
2. 「クラウド連携」→ **連携を追加** → **追加**。アカウント `000000000000` は入力済みです。続けて **Verify** を押します。
3. **新規 Event 作成** で `kintone` を検索して選び、配置して、開始します。
4. 参加者画面 `http://127.0.0.1:5175` にチームのキーで入り、問題のページの下のほうにある **環境を開く** を押します。

この問題がカタログの `main` に入る前は、次の内容の `kintone.json` を作り、`make local CATALOG_SOURCES=kintone.json` で起動します。

```json
{
  "schemaVersion": 1,
  "sources": [
    {
      "url": "https://github.com/susumutomita/TenkaCloudChallenge.git",
      "ref": "claude/gallant-cannon-jnoh5e"
    }
  ]
}
```

動くのは練習モードだけです。Simulator の Python は TLS を使えないので、本物の kintone にはつながりません。参加者画面を開けるのも、起動した PC のブラウザだけです。

## この問題だけを AWS で試す

大会を開く前に、スタック1つだけを配置して遊べます。提出と採点は確かめられません。`TenkaCloud` のフォルダで、配置先のアカウントにログインした AWS CLI バージョン2を使って実行します。CloudFormation、Lambda、API Gateway、IAM ロールを作れる権限が必要です。

```bash
make local-build
eval "$(aws configure export-credentials --format env)"
AWS_REGION=ap-northeast-1 make deploy-battles BATTLES="problems/challenges/kintone-aruaru" TEAM_SLUG=booth
WAIT_FOR_DELETE=true AWS_REGION=ap-northeast-1 make destroy-battles BATTLES="problems/challenges/kintone-aruaru" TEAM_SLUG=booth
```

1行目には、上と同じように `CATALOG_SOURCES=kintone.json` を付けられます。2行目は、ログイン中の一時的なキーをこのターミナルに読み込みます。最初に出るアカウント番号が、使うつもりのものか確かめてください。

3行目のあとに出る `PlayUrl` をブラウザで開きます。3人が笑うと出る合言葉が、同じところに出る `SmileCode` と一致すれば成功です。4行目で削除します。この手順は、Rust 版の TenkaCloud ではまだ動かしていません。

## 本物の kintone で動かす

### 先に確かめること

- **契約。** kintone 開発者ライセンスは、公開されている規約でデモでの利用と、1つのアカウントを複数人で使うことを認めていません。展示で使う場合は、契約中の環境か、サイボウズに用途を確認した環境を使ってください。30日間の無料お試しは、当日まで期限が残るように始めます。
- **ユーザー2人。** アプリを作り、来場者のブラウザでログインしておく人（`user`）と、ひなた役（`staffUser`）。どちらも、この展示のために作ったふつうのユーザーにします。cybozu.com の管理者は使わないでください。ひなた役を kintone のシステム管理者にすると、権限の結果が変わります。
- 来場者用のユーザーを、アプリを作る人と分けたいときは、`playerUser` も入れます。
- **二要素認証、SAML、IP アドレス制限** があると、API のパスワード認証が通らないことがあります。

### 手順

1. 競技者アカウントの、問題を配置するリージョンで、AWS コンソールの Systems Manager → パラメータストア → **パラメータの作成** を開きます。
   - 名前：`/tenkacloud/kintone-aruaru`
   - 利用枠：標準、タイプ：**安全な文字列**、KMS キー：既定の `alias/aws/ssm`
   - 値：次の JSON。チャットやファイルには残さないでください。

   ```json
   {
     "baseUrl": "https://<サブドメイン>.cybozu.com",
     "user": "…", "password": "…",
     "staffUser": "…", "staffPassword": "…"
   }
   ```

2. 点検します。AWS CLI と Python 3 だけで動きます。

   ```bash
   login() { aws ssm get-parameter --name /tenkacloud/kintone-aruaru --with-decryption --query Parameter.Value --output text; }
   login | python3 tools/preflight.py         # 2人でログインするだけ
   login | python3 tools/preflight.py --full  # アプリを1つ作り、1つずつ直して、3人の顔を確かめる
   ```

3. TenkaCloud から問題を配置します。先に配置してあっても、1分ほどで切り替わります。
4. 来場者のブラウザで、先に `user`（または `playerUser`）で kintone にログインしておきます。

パラメータを消すと、練習モードに戻ります。

### 制約

- **1チームずつ、1つのブラウザで使います。** 来場者用のユーザーは全チームで共通なので、ほかのチームのアプリも変えられます。別のブラウザで同じ URL を開くと、同じアプリを初めの状態に戻してしまいます。
- チームごとに「イベント受付 xxxx」というアプリが1つできます。「最初から」を押すと、同じアプリを元に戻して使い回します。kintone にはアプリを削除する公開 API がないため、**終わったら手で削除してください。** スタックを消しても、アプリは残ります。
- kintone の API は、1つのアプリにつき1日のリクエスト数に上限があります（スタンダードコースで10,000件）。この問題は、時計が動いている間、3秒ごとに2件使います。1つのアプリで遊べるのは、合わせて4時間ほどです。長い展示では、途中でチームを替えてください。

## 費用と後片付け

- 費用がかかるのは、Lambda の実行と API Gateway へのアクセスです。待っているだけなら、どちらも課金されません。接続情報は標準のパラメータで、追加料金はありません。
- リージョンは、主催者が決めます。Python 3.12 の Lambda と API Gateway の REST API が使えるところにします。
- 1人3分ほどを想定しています。
- 大会の **撤去** でスタックを消すと、AWS のリソースはすべて消えます。手で消すのは、作った場合のパラメータ `/tenkacloud/kintone-aruaru` と、kintone のアプリだけです。

展示ブースでの進め方と答えは [BOOTH.ja.md](BOOTH.ja.md) にあります。

## 作者向け

```
app/                画面と関数の元のコード
template.yaml       app/ を埋め込んだ、配置に使うテンプレート
tools/build.py      app/ を template.yaml に埋め込む（--check で差を確かめる）
tools/serve.py      同じ関数を手元で動かす。AWS も Docker もいらない
tools/preflight.py  本物の kintone の事前点検
test/               テスト
```

```bash
python3 tools/serve.py                 # http://127.0.0.1:8080/
python3 -m unittest discover -s test
node --test test/*.test.mjs
```

`app/` を変えたら `python3 tools/build.py` を実行します。テストは、リポジトリの `make agent-gate` でも実行されます。
