import { limits, fullness, ranges, traffic, type Kind, type Service, type Work } from "../game/src/rules";

export const number = (n: number) => n.toLocaleString("en-US");
export function words(locale: "ja" | "en") {
  const ja = locale === "ja";
  const t = (j: string, e: string) => (ja ? j : e);
  const marks = { tv: "TV", sale: "$", bot: "◆", calm: "·" };
  const badges: Record<Work, string> = {
    server2: "S2",
    server3: "S3",
    session: "ID",
    auto: "A",
    db2: "D2",
    db3: "D3",
    cache: "C",
    cdn: "CD",
    waf: "W",
    queue: "Q",
    standby: "B",
  };
  const cap = (n: number) => t(`月 ${number(n)} 回まで処理`, `Handle up to ${number(n)} actions/month`);
  const names = {
    photo: t("写真アルバム", "Photo album"),
    news: t("ニュース", "News"),
    ticket: t("チケット販売", "Ticket sales"),
    server1: t("サーバー小", "Small server"),
    server2: t("サーバーを中にする", "Medium server"),
    server3: t("サーバーを大にする", "Large server"),
    db1: t("DB 小", "Small database"),
    db2: t("DB を中にする", "Medium database"),
    db3: t("DB を大にする", "Large database"),
    session: t("ログイン情報を外に出す", "Move sign-ins out of the server"),
    auto: t("サーバーを自動で増やす", "Add servers automatically"),
    cache: t("キャッシュ", "Cache"),
    cdn: "CDN",
    waf: "WAF",
    standby: t("予備の DB", "Standby database"),
    queue: t("待ち行列", "Queue"),
    server: t("サーバー", "Server"),
    db: "DB",
    calm: t("ふつうの月", "Quiet month"),
    tv: t("テレビで紹介", "On TV"),
    sale: t("セール", "Sale"),
    bot: t("ボットの攻撃", "Bot attack"),
  };
  const effects = {
    server2: cap(limits.server2),
    server3: cap(limits.server3),
    db2: cap(limits.db2),
    db3: cap(limits.db3),
    session: t(
      "2 か月かけて自動増設の準備。速さは同じ",
      "Two months to prepare for automatic scaling. No speed gain.",
    ),
    auto: t("上限がなくなり、故障でも止まらない", "No server limit or downtime on failure."),
    cache: t(
      "よく読むものを手元に置き、DB の読み取りを 1/5 に",
      "Keep popular pages nearby. DB reads drop to 1/5.",
    ),
    cdn: t(
      "画像を近くから届け、サーバーへの画像の注文を 1/10 に",
      "Deliver images nearby. Only 1/10 reach the server.",
    ),
    queue: t(
      "順番に処理し、初めての客の DB 書き込みを 1/5 に",
      "Line up new guests’ writes. Only 1/5 reach the DB.",
    ),
    waf: t(
      "自動で来るボットを 1/10 にし、人は 95% だけ通す",
      "Let through 1/10 of automated visits (bots) and 95% of people.",
    ),
    standby: t("DB が故障したら代わりに動く", "Takes over if the database fails."),
  };
  const actions = [t("画像", "Image"), t("読む", "Read"), t("書く", "Write")];
  const mix = (s: Service | "sale") => traffic[s].map((n, i) => actions[i] + " " + n).join(" · ");
  const strength = (k: Kind, n: string) =>
    k === "calm" ? "" : k === "bot" ? t("強さ ", "Strength ") + n : n + t(" 倍", "×");
  const widths = (k: Kind) => ranges[k].map(([lo, hi]) => lo + "–" + hi).join(" / ");
  const waveInfo = {
    calm: t("常連だけが来ます。", "Only regulars visit."),
    tv: t(
      "初めての客も来ます。売上はなく、さばけた 5 人に 1 人が常連に。",
      "New guests visit for free. One in five served becomes a regular.",
    ),
    sale: t(
      "初めての客は書く操作が多め。1 人 1 コインで、常連にはなりません。",
      "New guests write more and pay one coin each. None stay.",
    ),
    bot: t(
      "自動でページを開くボットが、サーバーと DB を混ませます。",
      "Automated visits overload both server and database.",
    ),
  };
  return {
    names,
    marks,
    badges,
    effects,
    actions,
    mix,
    strength,
    waveInfo,
    choose: t("どのサービスを育てる？", "Which service will you grow?"),
    intro: t(
      "客 1 人の 10 回の操作です。カードを選ぶと始まります。",
      "Each person makes ten actions. Pick a card to start.",
    ),
    fault: t("故障", "Failure"),
    separator: ja ? "、" : ", ",
    span: (a: number, b: number) => a + (ja ? "〜" : "–") + b,
    fullness: (lo: number, hi: number, limit: number) => {
      if (limit === Infinity) return t("自動", "Auto");
      const a = fullness(lo, limit),
        b = fullness(hi, limit);
      return (a === b ? a : a + (ja ? "〜" : "–") + b) + "%";
    },
    letters: ja ? ["画", "読", "書"] : ["I", "R", "W"],
    loading: t("読み込み中…", "Loading…"),
    error: t("接続できません。画面を開き直してください。", "Connection failed. Reopen the panel."),
    stale: t("チームの誰かが先に進めました", "A teammate moved ahead."),
    rejected: t(
      "この操作はできません。最新の状況を確認してください。",
      "That action is unavailable. Check the latest month.",
    ),
    practice: t("練習・得点には入りません", "Practice · no points"),
    month: (n: number) => t(`${n} か月目`, `Month ${n}`),
    money: t("お金", "Coins"),
    regulars: t("常連", "Regulars"),
    score: t("得点", "Points"),
    people: t("客", "People"),
    full: t("いっぱい", "Full"),
    size: {
      server1: t("小", "S"),
      server2: t("中", "M"),
      server3: t("大", "L"),
      auto: "",
      db1: t("小", "S"),
      db2: t("中", "M"),
      db3: t("大", "L"),
    },
    pipeline: t(
      "サーバーが操作を受け、DB（データベース）が記録を読み書きします。",
      "The server receives actions. The DB (database) stores and reads records.",
    ),
    now: t("今月", "This month"),
    next: t("来月", "Next month"),
    done: t("今年の故障は終わりました", "This year’s failure is over."),
    failure: t("4〜11 か月目に 1 回、サーバーか DB が止まる", "One server or DB failure in months 4–11."),
    works: t("今月の工事", "Choose one upgrade"),
    running: t("使用中", "In use"),
    stop: t("止める", "Stop"),
    undo: t("取り消す", "Undo"),
    building: t(
      "ログイン情報を移しています。今月はほかの工事ができません。",
      "Moving sign-ins. No other work this month.",
    ),
    cost: t("費用", "Cost"),
    maintenance: t("維持費", "Monthly"),
    variable: t("＋処理分", "+ usage"),
    need: (n: number) => t(`あと ${number(n)} コイン`, `Need ${number(n)} more coins`),
    advance: t("工事をして 1 か月進める", "Build & go to next month"),
    skip: t("工事をしないで進める", "Next month without building"),
    warning: t("このまま進めると倒産するかもしれません", "You may go bankrupt if you continue."),
    confirm: t("もう一度押して進む", "Press again to continue"),
    quit: t("今年をやめる", "Quit this year"),
    quitPrompt: t("今年をやめますか？ 得点は残ります。", "Quit this year? You keep your score."),
    cancel: t("戻る", "Cancel"),
    jump: t("結果を見る", "Skip to results"),
    continue: t("次の月へ", "Next month"),
    show: t("1 年の絵を見る", "See the year"),
    served: (n: number) => t(`${n}% をさばきました。`, `Served ${n}%.`),
    outage: (name: string) =>
      t(name + " が故障し、半月止まりました。", name + " failed and stopped for half a month."),
    blocked: (name: string, limit: number, load: number) =>
      t(
        `${name} がいっぱいでした (上限 ${number(limit)} 回に ${number(load)} 回)。`,
        `${name} was full (${number(load)} actions for a limit of ${number(limit)}).`,
      ),
    revenue: t("売上", "Sales"),
    expense: t("工事", "Build"),
    unit: t(" 人", ""),
    finished: t("1 年の絵", "Your year"),
    bankrupt: t("倒産しました", "Bankrupt"),
    ended: t("今年をやめました", "Year ended"),
    company: t("会社の価値", "Company value"),
    annual: t("この年の得点", "Year points"),
    best: t("最高記録", "Best score"),
    retry: t("この月からやり直す (練習)", "Retry from this month (practice)"),
    another: t("別の年に挑む", "Try another year"),
    changes: t("＋ 工事　− 停止", "＋ Built　− Stopped"),
    chart: t("常連の数（桁で比較）", "Regulars (log scale)"),
    rules: t("計算のしかた", "How it works"),
    explanations: [
      t(
        "割り算は 1 つずつ切り捨てます。常連 100 人、お金 500 コインで開始。サーバー小と DB 小はそれぞれ月 2,000 回まで、維持費は各 10。",
        "Round each division down. Start with 100 regulars and 500 coins. Small server and small DB each handle 2,000 actions/month and cost 10/month.",
      ),
      t(
        "さばけた人数 = 通った人数 × さばけた割合 ÷ 100。常連と初めての客は別々に計算します。テレビの客は常連と同じ操作をします。",
        "People served = people admitted × percent served ÷ 100. Calculate regulars and guests separately. TV guests use the same mix as regulars.",
      ),
      ...(["photo", "news", "ticket", "sale"] as const).map((s) => names[s] + "　" + mix(s)),
      t(
        "波は 1 年に 5 回、種類は 2 つ。最初の 2 か月はふつうです。波の強さは予報の両端のどちらか。テレビとセールの初めての客は月初の常連 × 倍率です。",
        "Five waves of two kinds each year. The first two months are quiet. Strength is either end of the range. New guests on TV or sale months = starting regulars × multiplier.",
      ),
      ...(["tv", "sale", "bot"] as const).map((k) => names[k] + " (" + widths(k) + ")　" + waveInfo[k]),
      t(
        "ボットの操作は常連 × 強さ × 10。画像や読み取りを減らしてもボットには効きません。WAF は常連と初めての客を別々に 95% にし、止めた常連も断られた人に数えます。",
        "Bot actions = regulars × strength × 10. CDN and cache do not affect bots. WAF lets through 95% of regulars and 95% of new guests separately. Blocked regulars count as refused.",
      ),
      t(
        "サーバー = 画像 + 読む + 書く + ボット。DB = 読む + 書く + ボット。画像と読む操作はそれぞれ合計してから部品で減らします。待ち行列は初めての客の書き込みだけに効きます。",
        "Server = images + reads + writes + bots. DB = reads + writes + bots. Add each kind of action before applying reductions. Queue only affects guest writes.",
      ),
      t(
        "混み具合だけは操作 × 100 ÷ 上限を切り上げます。通せる割合は上限 × 100 ÷ 操作（最大 100%）。サーバーと DB の低い方がさばけた割合。故障で半月止まると最大 50%。",
        "Only fullness rounds up (actions × 100 ÷ limit). Throughput = limit × 100 ÷ actions, capped at 100%. The lower of server and DB wins. Half a month of downtime caps it at 50%.",
      ),
      t(
        "例　写真 300 人でサーバーに 3,000 回、DB に 1,200 回。小なら 2,000 × 100 ÷ 3,000 = 66%、DB は 100%。300 × 66 ÷ 100 = 198 人をさばき、102 人を断ります。",
        "Example with 300 photo users and small parts. Server gets 3,000 actions, DB gets 1,200. The server passes 2,000 × 100 ÷ 3,000 = 66%, the DB 100%. Serve 300 × 66 ÷ 100 = 198, refuse 102.",
      ),
      t(
        "来月の常連 = さばけた常連 × 3 ÷ 2 + 断られた常連 ÷ 2 + 新しく常連になった人。例では 198 × 3 ÷ 2 + 102 ÷ 2 = 297 + 51 = 348 人。",
        "Next regulars = regulars served × 3 ÷ 2 + regulars refused ÷ 2 + new regulars. Here 198 × 3 ÷ 2 + 102 ÷ 2 = 297 + 51 = 348.",
      ),
      t(
        "月初に払える工事を 1 つまで。大は中の後だけ。大きさは戻せません。ログイン情報の移動は翌月までかかり、その次から自動増設が可能。部品は何個でも無料で止められます。再開は翌月以降に再工事。",
        "Build up to one affordable upgrade per month. Large requires medium. No downsizing. Moving sign-ins takes this month and next, then automatic scaling becomes available. Stop any number of parts for free. Rebuild from the following month.",
      ),
      t(
        "工事費の客数は月初の常連。ログイン情報は 100 + 客 × 30 ÷ 100、DB 中は 100、大は 500 にそれぞれ客 × 20 ÷ 100 を足します。",
        "Use starting regulars for build costs. Moving sign-ins costs 100 + regulars × 30 ÷ 100. Add regulars × 20 ÷ 100 to 100 for medium or 500 for large DB.",
      ),
      t(
        "維持費は工事した月から。交換前の分は不要。予備の DB は今の DB と同額。自動増設は 150 + サーバーに届く操作 × さばけた割合 ÷ 10,000。",
        "Monthly costs start immediately and replace the old costs. Standby costs as much as the current DB. Auto costs 150 + server actions × percent served ÷ 10,000.",
      ),
      t(
        "月末のお金 = 月初のお金 − 工事費 − 維持費 + 売上。さばけた常連とセールの初めての客は 1 人 1 コイン。月末に 0 未満で倒産。",
        "Closing money = starting money − build − monthly costs + sales. Earn one coin per regular served and per sale guest served. Below zero ends the year.",
      ),
      t(
        "会社の価値 = 月末のお金 + 来月の常連 × 3。得点 = 倒産していない月末の全年度の最高価値 ÷ 100。倒産や中止でも記録は残ります。やり直しは練習で対象外。",
        "Value = closing money + next regulars × 3. Points = best solvent month-end value across all years ÷ 100. Bankruptcy or quitting keeps the record. Retries are unscored practice.",
      ),
    ],
  };
}
export type Copy = ReturnType<typeof words>;
