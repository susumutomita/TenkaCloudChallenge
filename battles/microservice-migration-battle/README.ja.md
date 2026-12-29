# Microservice Migration Battle

> English: [README.md](./README.md)

3 つのサービスが、古いサーバー 1 台に同居しています。参加者は、1 つずつ AWS Lambda か Amazon ECS へ移します。止めずに移し、最後まで速く応答させたチームが勝ちます。

| 項目 | 値 |
| --- | --- |
| カテゴリ | Battle |
| 難易度 | 3 / 5 |
| 想定時間 | 120 分 |
| 動く場所 | AWS だけ |

## 参加者がすること

1. 問題のページで「採点を始める」を押します。3 つとも、古いサーバーで得点が入り始めます。
2. ブラウザーで開く CloudShell で、サービスのイメージから Lambda の関数か ECS のサービスを作ります。何もインストールしません。
3. 新しい URL を「Endpoint 登録」に貼り付けます。
4. 後半の問い合わせに遅いサービスを見つけ、プログラムを直し、新しいイメージに入れ替えます。

## 採点

| その 1 分の状態 | 1 つのサービスの得点 |
| --- | --- |
| EC2 が応答した | +100。開始から 60 分後は +10 |
| Lambda が応答した | +1,000 |
| ECS が応答した | +1,200 |
| 応答に 1.5 秒より長くかかった | さらに -300 |
| 応答しなかった | -100 |
| 3 つとも Lambda か ECS に移った | 1 回だけ +5,000 |

「採点を始める」を押すまでは、得点も減点もありません。どこで動いているかは、URL のアドレスで決まります。

開始から 90 分後は、`/score?legacy=true` にも速く答える必要があります。この 2 つの時刻は、問題文で参加者に知らせています。知らせていない障害は [OPERATOR.md](./OPERATOR.md) にあります。

## 作られるもの

| だれが | 何を |
| --- | --- |
| テンプレート | VPC、EC2 t3.small 1 台、ECR のリポジトリ 3 つ、ロール |
| 参加者 | Lambda の関数か ECS のサービスを、合わせて 3 つまで |

ECS のサービスを作ると、AWS が Fargate のタスクと ALB も作ります。EC2、Fargate、ALB は、動いている時間だけ料金がかかります。どれも、TenkaCloud が使っているリージョンに作られます。どこかは、主催者の画面の「クラウド連携」に出ます。

競技が終わったら環境を撤去してください。参加者が作ったものも一緒に消えます。ECS の片付けには 10 分ほどかかることがあります。料金のかからない ECS のクラスター `default` だけは残ります。

## 答え

<details>
<summary>開く</summary>

移すコマンドは、すべて問題文にあります。考えるのは、移す順番と行き先、そして遅い応答の直し方です。

3 つのサービスは、`legacy=true` が付くと 2 秒待ってから答えます。理由は、`src/app.ts` のコメントにある、もう直っているアプリの不具合です。古いサーバーの中で、待つ時間を 0 にします。

```bash
sed -i 's/2_000/0/' /opt/shop/*/src/app.ts
for name in users orders catalog; do sudo /opt/shop/publish.sh $name; done
```

CloudShell で、置き場のイメージを替えます。

```bash
aws lambda update-function-code --function-name $SHOP-users --image-uri $IMAGES-users:v2
aws ecs update-express-gateway-service --service-arn $ECS_SERVICES-orders --primary-container image=$IMAGES-orders:v2,containerPort=8080
```

</details>
