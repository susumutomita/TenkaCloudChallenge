# ストップ高の LP を疑え

**Draft。** TenkaCloud から Docker で起動し、スクリプトで最初から最後まで解けることを確かめた。人はまだ遊んでいない。`status` を `ready` にする前に、だれかに遊んでもらうこと。

守る側の演習。架空のセキュリティ製品の会社「カゲロウシールド」は、話題だけでストップ高になっている。その名前で、無料のセキュリティ診断の案内が、架空の「ひなた食品」の経理部に届いた。同僚は、申し込んでよいかを聞いてくる。参加者はひなた食品のセキュリティ担当として、1 つの問いに答える。この案内は、本当にその会社から来たのか。

答えは「違う」。だれかが会社の名前を使い、管理者パスワードとワンタイムコードを集めようとしている。届いたものは、うそか、飾り立てたもの。確かめる資料は、本物。

会社、人物、製品、認証機関、ドメインはすべて架空で、ドメインはすべて予約済み TLD の `.example` を使う。実在の会社、銘柄、ブランドは登場しない。

## 参加者の道筋と採点の証拠

`scoring.kind` は `multi-verify`。チェックポイント 6 つ、合計 100 点 (Easy ティア)、誤答 1 回につき 1 点減点、ヒントは各 2 つ (全ヒントで 48 点、50% 上限以内)。

| チェックポイント | 参加者がすること | 場所 | 答え |
| --- | --- | --- | --- |
| `campaign-timer` (15) | ページを再読み込みし、残り時間が最初に戻るのを見る | `/` | 残り時間が始まる分数 |
| `customer-count` (15) | うすい色の注記を読み、本当の数を探す | `/`、`/news` | 有償で契約している会社の数 |
| `cert-badges` (15) | 3 つのバッジを台帳で調べる | `/`、`/registry` | 別の会社のものだった番号 |
| `customer-voices` (15) | 3 人のお客様の写真を見比べる | `/` | 2 回使われた写真の番号 |
| `support-line` (20) | 案内された電話番号を、会社の番号と比べる | `/`、`/mail`、`/chat`、`/company`、`/news` | 会社が公開していない番号 |
| `mail-sender` (20) | 差出人のドメインを、会社のものと 1 文字ずつ比べる | `/mail`、`/news`、`/domains` | 差出人のドメイン |

残り時間は、最初の画面だけで解ける。メールは最後に解く問題で、「送信元の検査 (SPF): 合格」の行が差出人を本物らしく見せる。それが理由にならないことは、解説で説明する。

どのページにも、「届いたもの」と「確かめる資料」の 2 組のリンクを並べた帯がある。どのページも日本語と英語の両方を持ち、ブラウザの設定に合うほうが表示される。

## 構成

- `local/app/scenario.mjs` (verifier イメージのみ): 実行ごとの値 (分数、有償社数、バッジ番号とどれが偽か、素材番号、電話番号、似せたドメイン) を `FLAG_SEED` から HMAC-SHA256 で導出する。答えも既定の seed もコミットしていない。seed が無い・形式が違う場合は起動しない。
- `local/app/site.mjs`: `:8080` の参加者向け中継。許可した公開ページと顔写真だけを verifier から受け取り、参加者のヘッダー・本文は転送せず、リダイレクトや任意の取得先 URL も受け付けない。seed・シナリオ生成・回答表を持たず、取得できなければ 503 を返す。
- `local/app/presentation.mjs` と `answers.mjs` (verifier イメージのみ): 公開ページの描画と非公開の採点対応表を担う。verifier の `/surface` は読み取り専用のページを返し、参加者側の中継は `/verify` を転送しない。
- `local/app/verifier.mjs`: `:8081` の別コンテナ。`POST /verify` で `{ checkpointId, submission, context }` を受け、`{ checkpointId, correct, message }` を返す。未知のチェックポイントや壊れた本文は 4xx。message に期待値は含めない。全角数字、`23分`、`00:23:00`、ドメインを含む URL やメールアドレスといった書き方の違いは正規化する。
- `local/Dockerfile`: 2 つの target。`challenge` イメージには `site.mjs` だけを入れ、scenario・presentation・answers・verifier・テスト・metadata・writeup は入れない。`FLAG_SEED` は verifier だけに渡す。
- `local/tests/site.test.mjs`: 複数の seed で 6 つすべてを HTTP の画面だけから解き、受け付ける書き方、おとりの拒否、フォームが何も保存しないこと、`.example` 以外のドメインが出ないことを確かめる。

## 安全の境界

- 「無料診断」フォームは学ぶ対象としての資格情報収集の罠で、動くフィッシングキットではない。送信先は同じコンテナの `/diagnosis` だけで、本文 (最大 16 KiB) は読み捨て、ログ・保存・表示・転送のいずれもせず、訓練用の案内を返す。
- どのページも、いちばん上で「訓練であり、本物の ID、パスワード、個人情報を入力しない」と伝える。フォームでも、最初の入力欄の上で同じことを伝える。
- Compose は両ポートを `127.0.0.1` に bind し、非 root の `node` ユーザー、読み取り専用ルート、capability 削除、`no-new-privileges`、リソース上限、ヘルスチェック付きで動かす。volume、ホストのマウント、Docker ソケットは無い。

## TenkaCloud で動かす

TenkaCloud のカタログソース設定 (`CATALOG_SOURCES=my-catalogs.json make local`) でこのカタログの版を選び、この問題を含むイベントを作って Participant Portal から起動する。**Web** のアクセス先 URL を開く。Docker Engine と Compose が必要。ポートの割り当てと `FLAG_SEED` の注入はプラットフォームが行うので、固定の開発用ポートを配らないこと。

## ローカルでの確認

リポジトリのルートで (Node 22 以上):

```bash
make install
make agent-gate
node --test challenges/security-hype-lp/local/tests/site.test.mjs
```

テストは合成した seed と一時的なループバックのリスナーだけを使う。ブラウザ、Docker、クラウド、本物の秘密は不要。

Docker スモークテスト:

```bash
cd challenges/security-hype-lp/local
export FLAG_SEED="$(node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))')"
docker compose up --build -d --wait
curl -fsS http://127.0.0.1:18080/ | grep -q 'カゲロウシールド'
curl -fsS -X POST http://127.0.0.1:18081/verify -H 'content-type: application/json' \
  -d '{"checkpointId":"campaign-timer","submission":"0"}'   # "correct":false を期待
docker compose down
unset FLAG_SEED
```

## リソース・コスト・後片付け

AWS などのクラウドリソースは使わず、Region も無い。ローカルコンテナ 2 つ (それぞれ 128 MiB、0.5 CPU、32 プロセスまで) とループバックのポート 2 つ。ビルド時に固定した Node イメージを取得する。1 回あたり 40 分を見込む。永続 volume は無く、`docker compose down` (または TenkaCloud の問題の後片付け) ですべて消える。同じ seed で再起動すれば答えは変わらない。
