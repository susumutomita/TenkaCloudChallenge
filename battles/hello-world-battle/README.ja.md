# Hello World Battle (Sample)

> English: [README.md](./README.md)

Battle の遊び方を覚えるための、最小の問題です。参加者は、小さなサーバー 1 台で動く 2 つのプログラムを、競技が終わるまで動かし続けます。

| 項目 | 値 |
| --- | --- |
| カテゴリ | Battle |
| 難易度 | 1 / 5 (入門) |
| 想定時間 | 30 分 |
| status | `ready` |
| 動く場所 | AWS、またはローカル開催 (サーバー用の仮想マシンが必要) |

## 参加者がすること

1. 問題のページで「採点を始める」を押します。サーバーの URL は TenkaCloud が登録するので、書き写しません。
2. サーバーの中に一度入ります。AWS では、ブラウザーで開く CloudShell を使います。何もインストールしません。ローカル開催では、「SSO 資格情報」から AWS の画面を開き、EC2 の Session Manager で入ります。
3. nginx が止まったら、`sudo systemctl start nginx` で起こします。

## 採点

| 1 分ごとの状態 | 得点 |
| --- | --- |
| nginx の `/` と API の `/healthz` が、両方 HTTP 200 を返す | +100 |
| どちらかが返さない | -100 |

「採点を始める」を押すまでは、得点も減点もありません。

AWS では、環境ができてから nginx が動くまでに数分かかることがあります。その前に始めると減点されるので、問題文では先にページを開くように案内しています。

## 主催者がすること

何もする必要はありません。競技の開始から 10 分後に、障害 `frontend-down` が全チームで起きます。TenkaCloud がサーバーで nginx を止め、10 分後に起動します。主催者の画面から、選んだチームにもう一度起こすこともできます。

## ローカル開催

サーバー用の仮想マシンを一度準備すると、この問題を選べます。AWS アカウントも料金も使いません。手順は [TenkaCloud の「Problems with a server」](https://github.com/susumutomita/TenkaCloud/blob/main/docs/local-host.md#problems-with-a-server) にあります。サーバーの名前は `.simulator.invalid` で終わり、ブラウザーでは開けません。

## 作られるもの

- 専用の VPC、公開サブネット、インターネットゲートウェイ
- EC2 t3.micro 1 台 (Amazon Linux 2023)。80 番で nginx、8080 番で Python の API が動きます
- サーバーを Systems Manager から操作するためのロールと、参加者用のロール `ParticipantViewerRole`

EC2 と公開 IPv4 アドレスには、動いている時間だけ料金がかかります。どれも、TenkaCloud が使っているリージョンに作られます。どこかは、主催者の画面の「クラウド連携」に出ます。競技が終わったら環境を撤去してください。
