# 冷蔵庫を守れ：クラウド復旧編

ブラウザ版の続き。寿司店のクラウド管理下にある**演習用の冷蔵庫**が 70℃に設定され、
厨房へ温度が届かなくなりました。参加者は運用当番として、障害の記録を読み、
承認された版へ戻し、厨房に新しい温度が届くことを確認します。

## 参加者の最初の一手

開催者が配布したこの問題のフォルダを、演習用 Linux のターミナルで開きます。
`ls` で `logs/`・`release/`・`deploy.sh` を確認し、まず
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

## 主催者向け：復旧と判定

1. 付属の `./deploy.sh` で承認済みの版を Simulator の Lambda に反映します。
   `python3 fridge.py cool` でこの演習の設定値だけを 4℃に戻し、
   `python3 fridge.py read` で新しい演習用計測値を確認します。
2. 温度は読めるようになっても、厨房への引き渡しはまだ完了していません。
   `python3 fridge.py mode` でクラウド側の運用設定を調べ、
   `python3 fridge.py close-maintenance` で通常運用に戻します。
   もう一度 `python3 fridge.py read` で、厨房で使える状態になったことを確認します。

主催者は、信頼できる配布元の別コピーと認証済み Simulator セッションで
`python3 fridge.py verify` を実行します。コマンドは JSON と合否を終了コードで返します。
ZIP のハッシュとリビジョン、クラウドの運用設定が計測結果にも反映されたこと、
許可されていない操作の拒否、最新の 4℃の演習用計測値を確認します。
設定温度を戻しただけでは合格しません。
これは**判定コマンド**です。参加者画面の自動採点にはまだ接続していません。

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
