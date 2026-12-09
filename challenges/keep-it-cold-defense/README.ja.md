# 冷蔵庫を守れ：クラウド復旧編

ブラウザ版の続き。寿司店のクラウド管理下にある**演習用の冷蔵庫**が 70℃に設定され、
厨房へ温度が届かなくなりました。参加者は運用当番として、障害の記録を読み、
Lambda のアプリを修正し、厨房に新しい温度が届くことを確認します。

## 参加者の最初の一手

開催者が配布したこの問題のフォルダを、演習用 Linux のターミナルで開きます。
`ls` で `logs/`・`app/`・`deploy.sh` を確認し、まず
`cat logs/handover.ja.txt` を実行します。演習用の一時セッションを設定したら、
`python3 fridge.py read` で現在の状態を確認します。

| 環境変数 | 値 |
| --- | --- |
| `FRIDGE_SIMULATOR_URL` | 専用の、数値ループバック HTTP URL（ポートを含む） |
| `FRIDGE_FUNCTION` | デプロイ出力の `FunctionName` |
| `FRIDGE_PARAMETER` | デプロイ出力の `RequestedSetpointParameter` |
| `FRIDGE_MODE_PARAMETER` | デプロイ出力の `OperationsModeParameter` |
| `FRIDGE_REGION` | 開催リージョン（既定: `ap-northeast-1`） |

TenkaCloudSimulator で発行した一時セッションのみを使います。実 AWS の認証情報は使いません。
この問題では `aws`（AWS CLI v2）と Python 3.10 以降が動く Linux を想定しています。

## 冷蔵庫を直す

1. `app/index.py` の TODO コメントを読み、その直下の代入を 1 行だけ修正します。
   コメントどおりに空白も含めて直し、それ以外のコードやコメントは変えません。
   `./deploy.sh` はそのファイルを Simulator の Lambda に反映します。スクリプトは
   元の版と指定された 1 行修正だけを受け付け、コード自体は直しません。
   `python3 fridge.py cool` で設定値を 4℃に戻し、`python3 fridge.py read` で計測を確認します。
2. 温度は読めるようになっても、厨房への引き渡しはまだ完了していません。
   `python3 fridge.py mode` でクラウド側の運用設定を調べ、
   `python3 fridge.py close-maintenance` で通常運用に戻します。
   もう一度 `python3 fridge.py read` で、厨房で使える状態になったことを確認します。

## 主催者向けの判定

参加者には `app/index.py`、`fridge.py`、`deploy.sh`、架空のログだけを配布します。
判定とテストはホストに残します。主催者は信頼できる別コピーと演習用 Simulator の
セッションを使い、`FRIDGE_CONTROLLER_ROLE_ARN` にスタック出力 `ControllerRoleArn`
を設定して `python3 organizer/verify.py` を実行します。判定中はデプロイを止めます。
公開版やエイリアスは使いません。修正版 ZIP のハッシュ、リビジョン ID、元の実行ロールを
観測の前後で確認します。3℃・4℃・5℃の計測を正しく返せること、不正な形式の値や
未対応の操作を拒むこと、厨房が通常運用に戻ったことを確認します。
コードを直さずに再デプロイして設定だけ戻しても合格しません。
参加者画面の自動採点にはまだ接続していません。

## 境界と後片付け

- ログは架空の事後記録です。攻撃コード、ログの入力値、認証情報、公開エンドポイントは
  ありません。ブラウザ版の演出と異なり、この問題の第2ラウンドは非公開の
  SSM 運用設定を扱います。S3 の公開や鍵の漏えいは再現しません。
- テンプレートは Simulator の疑似運用アカウントだけを前提に、Lambda 関数 1 件、
  SSM Standard パラメータ 2 件、IAM ロール 2 件を使用します。演習の目安は 10〜15 分。
  実 AWS への配置は対象外です。Simulator のローカル実行自体に AWS 料金はかかりません。
- 演習が終わったら一時セッションを無効にし、専用 Simulator のスタックと使い捨て状態を
  ホスト側の正規手順で破棄します。他の演習や実アカウントには接続しません。
- 現時点ではテンプレート・ファイル・判定の候補です。問題ページからの Linux 起動、
  作業ディレクトリの配布、Linux からのチーム専用 Simulator 接続、採点表示はホスト統合が
  必要です。現行の VM 付き Battle を、この問題の Linux 入口としては確認していません。
  草案メタデータのポート 1 は現行スキーマを満たすための仮の値で、何も待ち受けていません。
  待受なしの構成を表現できるまで、ポータルに掲載・起動しないでください。

## ローカル検証

```sh
python3 -m unittest discover -s challenges/keep-it-cold-defense -p 'test_*.py'
make install
make agent-gate
python3 challenges/keep-it-cold-defense/smoke_local.py /path/to/verified/tenkacloud-simulator
```

最後のコマンドは数値ループバックだけに起動した Simulator を一時作成し、未修復・部分修復・
全復旧を AWS CLI v2 で検証して破棄します。ブラウザの Linux を検証するコマンドではありません。
