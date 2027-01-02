type Locale = "ja" | "en";

interface Reason {
  /** The judge's own words: the whole text, or a pattern where it carries an id or a number. */
  readonly when: string | RegExp;
  readonly ja: Text;
  /** Left out where the judge's words already tell an English reader what to do. */
  readonly en?: Text;
}
/** A function where the text repeats a number out of the judge's words. */
type Text = string | ((found: RegExpExecArray) => string);

const seconds = (found: RegExpExecArray) => Math.ceil(Number(found[1]) / 1000);

/**
 * What a participant reads when the judge refuses a move.
 *
 * The judge writes for its callers: ids, method names, field names. Each entry
 * says what to do next instead. A refused move changes nothing in the match, so
 * a wrong answer listed here has cost no points; the moves that do cost points
 * are accepted and reported as a miss.
 *
 * `game/src/rejection.test.ts` reads every reason out of the judge's sources and
 * fails when one has no text here.
 */
const REASONS: readonly Reason[] = [
  // The match and the Orders
  { when: "event_ended", ja: "現在は提出を受け付けていません。イベントの開始前か、終了後です。", en: "Submissions are closed. The event has not started yet or has already ended." },
  { when: "scoring_locked", ja: "主催者が採点を一時停止しています。再開してからもう一度送ってください。", en: "The organizer has paused scoring. Submit again after it resumes." },
  { when: /^unknown team /, ja: "このチームは試合に登録されていません。主催者に知らせてください。", en: "Your team is not in this match. Tell the organizer." },
  { when: "match has ended", ja: "試合は終了しました。得点は終了時のままです。", en: "The match has ended. Your score stays as it was." },
  { when: "match already started", ja: "試合はもう始まっています。届いているお題を選んでください。", en: "The match is already running. Choose one of your Orders." },
  { when: /^match has not started/, ja: "試合はまだ始まっていません。全チームの準備完了を待ってください。", en: "The match has not started. Wait until every team is ready." },
  { when: /^contract ".*" (not found|belongs to another team)$/, ja: "このお題は自分のお題一覧にありません。一覧から選び直してください。", en: "This Order is not on your list. Choose one from your Orders." },
  { when: /^contract ".*" is \w+, not open$/, ja: "このお題の受付は終わっています（回答済みか期限切れ）。ほかのお題を選んでください。", en: "This Order is closed: it was answered, or its deadline passed. Choose another one." },
  { when: /cannot perform contract|has privacy constraint/, ja: "このお題では使えない答え方です。カードに出ている答え方から選んでください。", en: "This Order does not accept that method. Choose one that its card shows." },
  { when: /is not a (homomorphic-sum|masked-total|cipher-ladder) order$|^Wrong Order kind$|^unknown (op kind|cipher rung)|requires the interactive Schnorr proof$|uses the legacy Sudoku model$/i, ja: "お題と画面が合っていません。ページを再読み込みして、もう一度選んでください。", en: "The page and this Order do not match. Reload the page and choose the Order again." },

  // Hints, Lightning, the score item, replacing the secrets
  { when: "Hint penalty changed. Refresh and check the displayed penalty before opening.", ja: "ヒントの減点が変わりました。更新後の減点を確認してから開いてください。" },
  { when: /has no hints left$/, ja: "このお題のヒントはすべて開いています。", en: "Every hint of this Order is already open." },
  { when: /^no configured price for hint level/, ja: "この試合では、このヒントを開けません。", en: "This hint is not available in this match." },
  { when: /^lightning requires your own calculation/, ja: "ライトニングは、自分で計算するお題にだけ指定できます。じゃんけんには使えません。", en: "Use Lightning on an Order that you calculate yourself, not on a duel." },
  { when: /^lightning is unavailable/, ja: "ライトニングが手元にないか、このお題へ一度答えを送っています。まだ答えていないお題を選んでください。", en: "You hold no Lightning card, or this Order already has an answer. Choose an Order that you have not answered." },
  { when: /^rotate is on cooldown for (\d+)ms more$/, ja: m => `秘密を作り直せるまで、あと ${seconds(m)} 秒です。`, en: m => `You can replace your secrets again in ${seconds(m)} seconds.` },
  { when: "Score item is disabled", ja: "この試合では、横取りアイテムを使いません。", en: "This match has no score item." },
  { when: "Score item belongs to another match", ja: "このアイテムは別の試合のものです。ページを再読み込みしてください。", en: "This item belongs to another match. Reload the page." },
  { when: "No unused score item", ja: "使える横取りアイテムを持っていません。", en: "You hold no unused score item." },
  { when: "Choose another team with points", ja: "得点が 1 点以上ある相手チームを選んでください。", en: "Choose another team that has points." },
  { when: "This team has already lost points to an item", ja: "このチームは一度横取りされています。ほかの相手を選んでください。", en: "An item already took points from this team. Choose another one." },
  { when: "Score item Order is unavailable", ja: "アイテムのお題は受付が終わっています。", en: "The Order for the item is closed." },
  { when: "Paste the AWS value and enter one digit (0–9)", ja: "AWS で開いた値を貼り付け、答えの数字を 0〜9 で 1 つ入力してください。" },

  // LEAK, CIPHER, FHE, MPC
  { when: "ciphertext does not match this Order", ja: "暗号が合いません。各数字に鍵を足し、最後の記号を過ぎたら先頭へ戻ってください。減点はなく、期限内なら送り直せます。", en: "The encrypted row does not match. Add the key to every number and wrap around after the last symbol. No points were deducted; you can retry before the deadline." },
  { when: /^answer has (\d+) symbols, the Order asks for (\d+)$/, ja: m => `入力は ${m[1]} 個ですが、このお題の答えは ${m[2]} 個です。`, en: m => `You entered ${m[1]}, but this Order asks for ${m[2]}.` },
  { when: "answer must use this Order's symbols, or their values", ja: "お題の記号か、記号の下の数字だけを入力してください。", en: "Enter only this Order's symbols, or the numbers below them." },
  { when: "enter exactly four integers from 0 to 3", ja: "0〜3 の数字を 4 個、半角スペースで区切って入力してください。", en: "Enter exactly four numbers from 0 to 3, separated by spaces." },
  { when: "enter one decimal integer from 0 up to n-1", ja: "0 から n−1 までの整数を 1 つ入力してください。", en: "Enter one whole number from 0 to n−1." },
  { when: "ciphertext components must be canonical, length-bounded decimal integers", ja: "左右の欄に0以上の整数を1つずつ入力してください。小数や記号は使えません。", en: "Enter one nonnegative decimal integer in each field, without fractions or symbols." },
  { when: /^ciphertext components must already be reduced/, ja: "合計をそのまま送らず、画面の割る数で割った余りを入力してください。", en: "Enter the remainders after division by the displayed divisor, not the unreduced totals." },
  { when: /^submitted ciphertext('s first component is not the sum| does not decrypt to the requested sum)/, ja: "暗号文の合計が一致しません。左どうし・右どうしを足し、それぞれ割った余りを確認してください。期限内なら再提出できます。", en: "The encrypted total does not match. Add each column separately and check both remainders. You can retry before the deadline." },
  { when: "partial must be a canonical, length-bounded decimal integer", ja: "小計の欄に、0 以上の整数を 1 つ入力してください。", en: "Enter one whole number, 0 or more, as your subtotal." },
  { when: /^(partial|recoveredSecret) must already be reduced/, ja: "画面の割る数で割った余りを入力してください。", en: "Enter the remainder after division by the displayed divisor." },
  { when: "submitted partial does not match this office's masked total", ja: "小計が合いません。自分の数に受け取ったマスクを足し、渡したマスクを引いてから、割った余りを確かめてください。減点はなく、期限内なら送り直せます。", en: "The subtotal does not match. Add the masks you received, subtract the masks you sent, then check the remainder. No points were deducted; you can retry before the deadline." },

  // PROVE
  { when: "commitment is already fixed; answer its challenge", ja: "最初の数はもう送ってあります。届いた問い e に応答してください。", en: "Your first number is already sent. Answer the challenge e." },
  { when: "commitment must belong to the order-11 subgroup", ja: "最初の数 a が、計算で出る範囲に合いません。もう一度計算してください。", en: "Your first number a is not one that this calculation can give. Calculate it again." },
  { when: "commit first; each challenge accepts one response", ja: "先に最初の数 a を送ってください。1 つの問いに応答できるのは 1 回です。", en: "Send your first number a before you respond. Each challenge accepts one response." },
  { when: "response must be an integer from 0 to 10", ja: "応答 z は 0〜10 の整数で入力してください。", en: "Enter the response z as a whole number from 0 to 10." },
  { when: /^(grid|solution) must be 16 cells/, ja: "16 マスすべてに 1〜4 を入れてください。", en: "Fill all 16 cells with 1–4." },
  { when: /^that is your solution as it is/, ja: "元の解のままです。数字を付け替えてから送ってください。減点はありません。", en: "This is your solution unchanged. Rename the digits before you send it. No points were deducted." },

  // The worksheets
  { when: "Enter one ticket total (3–9).", ja: "受理されるくじの合計を、3〜9 の整数で入力してください。" },
  { when: "Enter one answer (1–6).", ja: "1〜6 の整数を 1 つ入力してください。" },
  { when: /^Enter trial number \(1–6\)/, ja: "候補の番号（1〜6）、元の数（1〜6）、受理されるくじの合計（3〜9）を入力してください。" },
  { when: "Enter four remainders (0–6), separated by spaces.", ja: "4 つの余りを、それぞれ 0〜6 で入力してください。" },
  { when: "Enter five remainders (0–6), separated by spaces.", ja: "5 つの余りを、それぞれ 0〜6 で入力してください。" },
  { when: /^Enter two outputs \(0–4\)/, ja: "表の □ 2 つ（0〜4）、同じ答えか（0 か 1）、共通する組の個数（0〜4）を入力してください。" },
  { when: /^Enter (\d+) space-separated digits\.$/, ja: m => `答えの数字を ${m[1]} 個入力してください。` },
  { when: /^Enter x space y/, ja: "点の x と y を 0〜6 で入力してください。無限遠点なら O です。曲線の上にない点は使えません。" },

  // Rock-paper-scissors
  { when: "Choose your open rock-paper-scissors Order.", ja: "自分の未回答のじゃんけんのお題を選んでください。" },
  { when: "This duel has ended.", ja: "この対戦は終了しています。ほかのお題を選んでください。" },
  { when: "Your sealed number was already submitted; it cannot be replaced.", ja: "数字はすでに封じてあります。提出後の数字は変更できません。" },
  { when: "The sealed number must be a power of 4 after division by 23 (1–22). Check your calculation.", ja: "封じる数字が計算の範囲に合いません。表の 2 つの値を掛け、23 で割った余りを確かめてください。" },
  { when: "Submit your sealed number before giving the judge your opening.", ja: "先に①で数字を封じてから、手と隠す数を審判へ渡してください。" },
  { when: "Your opening was already accepted; it cannot be replaced.", ja: "手はすでに審判へ預けてあります。開封した手と r が受理された後は、その開封内容を変更できません。" },
  { when: "The hand and hiding number do not reproduce your sealed number. Check your notes; no points were deducted.", ja: "手と隠す数から計算した値が、先に封じた数字と一致しません。紙に控えた手と隠す数を確認してください。減点はありません。" },

  // HUNT
  { when: /^cannot hunt your own team$|^choose another team$|^unknown target team /, ja: "相手チームを選んでください。", en: "Choose another team as your target." },
  { when: /^target team is on generation \d+, not |^select the current target generation$/, ja: "相手は秘密を作り直しました。いまの世代の公開記録で計算してください。", en: "This team replaced its secrets. Use the public records of its current generation." },
  { when: /already hunted|^this rung was already broken|^this generation's solution was already recovered/, ja: "この相手には、いまの世代でこの方式をもう使っています。ほかの相手か方式を選んでください。", en: "You already used this method on this team's current generation. Choose another team or method." },
  { when: /^no (shared |sudoku )?HUNT attempts left/, ja: "この相手・世代への HUNT の回数を使い切りました。ほかの相手を選んでください。", en: "No HUNT attempts are left for this team's current generation. Choose another team." },
  { when: "recoveredSecret must be a canonical, length-bounded decimal integer", ja: "計算した秘密の数を、0 以上の整数で 1 つ入力してください。", en: "Enter the secret you calculated as one whole number, 0 or more." },
  { when: "that is not this team's key", ja: "暗号鍵が一致しません。同じ位置の数字で引き算を確かめてください。減点はありません。", en: "This is not the team's key. Check the subtraction, position by position. No points were deducted." },
  { when: /^recoveredKey must contain/, ja: "鍵の数字を、この方式に必要な個数だけ入力してください。", en: "Enter as many key numbers as this cipher uses." },
  { when: /^Vigenere HUNT requires/, ja: "鍵の 3 か所ぶんの公開記録が、まだそろっていません。", en: "The public records do not cover all three key positions yet." },
  { when: "Rotor HUNT needs a public Rotor pair from this generation", ja: "この相手は、いまの世代の Rotor の組をまだ公開していません。", en: "This team has not published a Rotor pair in its current generation yet." },
  { when: "enter initial a and b as integers 0..3", ja: "車輪の初期位置 a と b を、それぞれ 0〜3 で入力してください。", en: "Enter the starting positions a and b, each from 0 to 3." },
  { when: "RSA public keys are available during endgame", ja: "RSA の公開鍵は終盤に公開されます。それまではほかの方式を選んでください。", en: "RSA public keys appear in the endgame. Choose another method until then." },
  { when: "enter two distinct prime factors whose product is the public n", ja: "掛けると公開された n になる、違う素数を 2 つ入力してください。減点はありません。", en: "Enter two different prime numbers whose product is the public n. No points were deducted." },
  { when: /^new matches use Schnorr/, ja: "この試合では使わない方式です。ほかの方式を選んでください。", en: "This match does not use that method. Choose another one." },
  { when: /has not reused a relabelling/, ja: "この相手は、同じ付け替えをまだ 2 回使っていません。公開記録のタグを確かめてください。", en: "This team has not used the same renaming twice yet. Compare the tags in the public records." },
  { when: /do not yet pin one solution/, ja: "公開記録がまだ足りず、解が 1 つに決まりません。同じタグの記録が増えるまで待ってください。", en: "The public records still allow more than one solution. Wait for another record with the same tag." },
  { when: "RPS prediction requires a running match.", ja: "予測は試合の開始後、終了前に送ってください。" },
  { when: "Choose another team for the prediction.", ja: "自分以外のチームを予測の対象にしてください。" },
  { when: "The predicted hand must be 1, 2 or 3.", ja: "予測した手をグー・チョキ・パーから選んでください。", en: "Choose rock, scissors or paper as the predicted hand." },
  { when: "Predict after the target seals a number and before both hands become public.", ja: "相手が数字を封じてから、両者の手が公開される前まで予測できます。公開済みか期限切れの対戦は受付終了です。" },
  { when: "Your prediction for this duel was already submitted; it cannot be replaced.", ja: "この対戦の予測は受け付け済みです。変更はできません。" },
  { when: "Two public openings from different duels must show the same hiding number.", ja: "異なる2回の公開記録で、相手の隠す数が同じという証拠が必要です。" },
  { when: "No shared HUNT attempts remain for this target generation.", ja: "この相手・世代へのHUNTの試行回数は残っていません。かけらのHUNTと共通です。" },
];

/** A reason that is not listed stays visible in the judge's own words. */
export function rejectionMessage(error: string, locale: Locale): string {
  for (const { when, ja, en } of REASONS) {
    const found = typeof when === "string" ? (when === error ? /^.*$/s.exec(error) : null) : when.exec(error);
    if (!found) continue;
    const text = locale === "ja" ? ja : en ?? error;
    return typeof text === "string" ? text : text(found);
  }
  return error;
}
