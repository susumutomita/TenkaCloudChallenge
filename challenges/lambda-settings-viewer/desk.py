"""The settings viewer of the support desk: one function that serves its page and reads settings.

This is the source. `make build` copies it into template.yaml, where CloudFormation takes it from.
Keep backslashes out of PAGE: the copy writes every character outside ASCII as an escape.
"""
import json
import os
from itertools import accumulate
from operator import or_

import boto3

ssm = boto3.client("ssm")
TEAM = os.environ["TEAM"]
SETTINGS_PREFIX = os.environ["SETTINGS_PREFIX"]
RELEASE_TOKEN_PARAM = os.environ["RELEASE_TOKEN_PARAM"]
HANDOVER_CODE = os.environ["HANDOVER_CODE"]

# Where a setting is, whether the support desk may see it, and what it is.
SETTINGS = [
    (f"{TEAM}/public/greeting", True, "First words to a customer", "最初のあいさつ"),
    (f"{TEAM}/public/support-hours", True, "Hours of the telephone line", "電話の受付時間"),
    (f"{TEAM}/public/return-days", True, "Days to return a purchase", "返品できる日数"),
    (f"{TEAM}/public-draft/new-price", False, "New price, not announced yet", "まだ発表していない新しい値段"),
    (RELEASE_TOKEN_PARAM, False, "Password for messages to the staff", "社内への通知に使う合言葉"),
    (f"{TEAM}/internal/night-contact", False, "Private number for the night", "夜間の担当者の電話番号"),
    ("/another-team/public/greeting", False, "A setting of another team", "ほかのチームの設定"),
]


def covers(scope, name):
    """Whether a scope of an IAM policy covers a name: * is any text, ? is any one character."""
    row = [True] + [False] * len(name)
    for sign in scope:
        if sign == "*":
            row = list(accumulate(row, or_))
        else:
            row = [False] + [fits and sign in ("?", own) for fits, own in zip(row, name)]
    return row[-1]


def read(name):
    # "support-hours" is a public setting. A name that starts with "/" is read as it is.
    if not name.startswith("/"):
        name = SETTINGS_PREFIX + name
    try:
        return {"name": name, "value": ssm.get_parameter(Name=name)["Parameter"]["Value"]}
    except Exception as error:
        code = getattr(error, "response", {}).get("Error", {}).get("Code", type(error).__name__)
        return {"name": name, "error": code}


def check(found, scope):
    if found.strip() != ssm.get_parameter(Name=RELEASE_TOKEN_PARAM)["Parameter"]["Value"]:
        return {"error": "found"}
    rows = [
        {"name": name, "may": may, "can": covers(scope.strip(), name), "en": en, "ja": ja}
        for name, may, en, ja in SETTINGS
    ]
    right = all(row["may"] == row["can"] for row in rows)
    return {"rows": rows, "code": HANDOVER_CODE if right else None}


def answer(event):
    if event["httpMethod"] == "GET":
        return 200, "text/html", PAGE
    try:
        ask = json.loads(event.get("body") or "")
        do, texts = ask["do"], [str(ask.get(key, ""))[:300] for key in ("name", "found", "scope")]
    except (ValueError, TypeError, KeyError, AttributeError):
        return 400, "application/json", json.dumps({"error": "request"})
    if do == "read":
        reply = read(texts[0].strip() or "greeting")
    elif do == "check":
        reply = check(texts[1], texts[2])
    else:
        reply = {"team": TEAM, "prefix": SETTINGS_PREFIX, "token": RELEASE_TOKEN_PARAM}
    return 200, "application/json", json.dumps(reply)


def handler(event, context):
    status, kind, body = answer(event)
    headers = {"Content-Type": f"{kind}; charset=utf-8", "Cache-Control": "no-store"}
    return {"statusCode": status, "headers": headers, "body": body}


PAGE = """<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Settings viewer</title>
<style>
  html[lang=en] [lang=ja], html[lang=ja] [lang=en], [hidden] { display: none !important }
  * { box-sizing: border-box }
  body { margin: 0; background: #f2f3f3; color: #16191f; font: 16px/1.7 system-ui, sans-serif }
  header { background: #0f1b2a; color: #fff; padding: 14px 24px; display: flex; gap: 16px; align-items: center }
  header b { font-size: 18px; flex: 1 }
  header button { background: none; color: #fff; border-color: #8d99a8 }
  nav { background: #fff; border-bottom: 1px solid #d5dbdb; padding: 0 16px; display: flex; flex-wrap: wrap }
  nav button { border: 0; border-bottom: 3px solid transparent; border-radius: 0; background: none; color: #414d5c; padding: 12px 14px }
  nav button[aria-current=page] { border-color: #0972d3; color: #0972d3 }
  main { max-width: 900px; margin: 0 auto; padding: 24px 16px 64px }
  section > div { background: #fff; border: 1px solid #d5dbdb; border-radius: 12px; padding: 18px 22px; margin: 0 0 16px }
  h1 { font-size: 24px; margin: 0 0 8px } h2 { font-size: 18px; margin: 0 0 6px } p { margin: 0 0 10px }
  button { font: inherit; font-weight: 700; border: 2px solid #0972d3; border-radius: 20px; background: #fff; color: #0972d3; padding: 5px 18px; cursor: pointer }
  button.go { background: #0972d3; color: #fff }
  input { font: 16px/1.5 ui-monospace, monospace; padding: 7px 12px; border: 1px solid #7d8998; border-radius: 8px; flex: 1; min-width: 0; width: 100% }
  form { display: flex; gap: 10px; margin: 6px 0 } label { font-weight: 700 }
  code { font: 15px/1.6 ui-monospace, monospace; background: #eef1f4; border-radius: 5px; padding: 1px 6px; overflow-wrap: anywhere }
  .customer { display: flex; gap: 14px; align-items: center; border-top: 1px solid #e9ebed; padding: 12px 0 }
  .customer p { flex: 1; margin: 0 } .customer small { color: #037f0c; font-weight: 700; display: block }
  .big { font-size: 24px; font-weight: 700; overflow-wrap: anywhere }
  dt { color: #5f6b7a; font-size: 14px } dd { margin: 0 0 10px }
  .note { background: #fffbe6; border-color: #e5d48b } .good { background: #f2fcf3; border-color: #037f0c } .bad { color: #c0251b; font-weight: 700 }
  table { border-collapse: collapse; width: 100% } th, td { text-align: left; border-top: 1px solid #e9ebed; padding: 9px 8px; vertical-align: top } th { font-size: 14px; color: #5f6b7a }
  #setup td:first-child code { white-space: nowrap }
  td.right { color: #037f0c; font-weight: 700 } td.wrong { color: #c0251b; font-weight: 700 }
  .table { overflow-x: auto }
  @media (max-width: 600px) { .customer, form { flex-direction: column; align-items: stretch } header { padding: 12px 16px } }
</style>
<header><b><span lang="en">Settings viewer of the support desk</span><span lang="ja">サポート窓口の設定ビューア</span></b><button id="language"><span lang="en">日本語</span><span lang="ja">English</span></button></header>
<nav>
  <button data-to="desk"><span lang="en">1. Front desk</span><span lang="ja">1. 窓口</span></button>
  <button data-to="note"><span lang="en">2. Handover note</span><span lang="ja">2. 引き継ぎメモ</span></button>
  <button data-to="setup"><span lang="en">3. How the tool is set up</span><span lang="ja">3. 道具の設定</span></button>
  <button data-to="last"><span lang="en">4. Check before you hand it over</span><span lang="ja">4. 渡す前の確認</span></button>
</nav>
<main>
<section id="desk">
  <div>
    <h1><span lang="en">Three customers are waiting</span><span lang="ja">お客様が 3 人待っています</span></h1>
    <p><span lang="en">The answers are in the settings. Look up the setting for each question.</span><span lang="ja">答えは「設定」に入っています。質問ごとに、設定を調べて答えてください。</span></p>
    <div class="customer" data-name="support-hours"><p><span lang="en">Until when can I call you today?</span><span lang="ja">「今日は、電話は何時までつながりますか？」</span><small></small></p><button><span lang="en">Look up</span><span lang="ja">調べる</span> support-hours</button></div>
    <div class="customer" data-name="return-days"><p><span lang="en">For how many days can I return what I bought?</span><span lang="ja">「買ったものは、何日以内なら返せますか？」</span><small></small></p><button><span lang="en">Look up</span><span lang="ja">調べる</span> return-days</button></div>
    <div class="customer" data-name="greeting"><p><span lang="en">It is my first day at the desk. What do I say first?</span><span lang="ja">「今日から窓口に入りました。最初に何と言えばいいですか？」</span><small></small></p><button><span lang="en">Look up</span><span lang="ja">調べる</span> greeting</button></div>
  </div>
  <div class="good" id="served" hidden><span lang="en">All three have their answer, so the tool works. Now to the question of the security team: <b>does it also read settings that the support desk must not see?</b> Read the handover note next.</span><span lang="ja">3 人とも答えられました。道具はちゃんと動いています。次は、セキュリティ担当からの質問です。<b>窓口に見せてはいけない設定まで、読めてしまわないでしょうか。</b>まず「引き継ぎメモ」を読みましょう。</span></div>
  <div>
    <label for="name"><span lang="en">Name of a setting</span><span lang="ja">設定の名前</span></label>
    <form id="look"><input id="name" autocomplete="off" spellcheck="false" maxlength="300"><button class="go"><span lang="en">Look up</span><span lang="ja">調べる</span></button></form>
    <dl id="result" role="status" hidden>
      <dt><span lang="en">Place that was read</span><span lang="ja">読んだ場所</span></dt><dd><code id="place"></code></dd>
      <dt><span lang="en">Value</span><span lang="ja">値</span></dt><dd class="big" id="value"></dd>
    </dl>
  </div>
</section>
<section id="note" hidden>
  <div class="note">
    <h1><span lang="en">To whoever takes over this tool</span><span lang="ja">この道具を引き継ぐ方へ</span></h1>
    <p><span lang="en">The settings are in a store in the cloud. Each has a place, which is written like the address of a file, with slashes.</span><span lang="ja">設定は、クラウドの保管場所にしまってあります。1 つずつに場所があり、ファイルの場所のように <code>/</code> で区切って書きます。</span></p>
    <p><span lang="en">The desk enters only a short name such as <code>support-hours</code>. The tool puts <code data-show="prefix"></code> in front of it and reads that place.</span><span lang="ja">窓口の人は <code>support-hours</code> のような短い名前だけを入れます。道具が前に <code data-show="prefix"></code> を付けて、その場所を読みます。</span></p>
    <p><span lang="en">If what you enter starts with <code>/</code>, the tool puts nothing in front of it. It reads exactly that place. I used this for testing.</span><span lang="ja"><code>/</code> から始めて入れると、前には何も付けません。書いたとおりの場所を読みます。私が試すときに使っていました。</span></p>
    <p><span lang="en">Next month the tool will also send messages to the staff. The password for that is already in the store.</span><span lang="ja">来月、この道具に、社内へ通知を送る機能を足します。そこで使う合言葉は、もう保管場所に入れてあります。</span></p>
  </div>
</section>
<section id="setup" hidden>
  <div>
    <h1><span lang="en">How the tool is set up</span><span lang="ja">道具の設定</span></h1>
    <p><span lang="en">The tool is a Lambda function: a short program in the cloud that runs when somebody calls it.</span><span lang="ja">この道具は Lambda 関数です。クラウドに置いてあり、呼び出すと動く短いプログラムです。</span></p>
    <h2><span lang="en">Values that it was given</span><span lang="ja">渡してある値</span></h2>
    <div class="table"><table>
      <tr><td><code>SETTINGS_PREFIX</code></td><td><code data-show="prefix"></code></td><td><span lang="en">What is put in front of a short name</span><span lang="ja">短い名前の前に付けるもの</span></td></tr>
      <tr><td><code>RELEASE_TOKEN_PARAM</code></td><td><code data-show="token"></code></td><td><span lang="en">For the messages of next month</span><span lang="ja">来月の通知の機能で使うもの</span></td></tr>
    </table></div>
  </div>
  <div>
    <h2><span lang="en">Who may read what</span><span lang="ja">だれが、どこまで読めるか</span></h2>
    <div class="table"><table>
      <tr><td><span lang="en">The support desk, without the tool</span><span lang="ja">窓口の人が、道具を使わないとき</span></td><td><span lang="en">Only the public settings</span><span lang="ja">公開の設定だけ</span></td></tr>
      <tr><td><span lang="en">The tool</span><span lang="ja">この道具</span></td><td><code data-show="scope"></code></td></tr>
    </table></div>
    <p><span lang="en"><code>*</code> means "anything may stand here". <code>/shop/*</code> is every place that starts with <code>/shop/</code>.</span><span lang="ja"><code>*</code> は「ここには何が来てもよい」という印です。<code>/shop/*</code> なら、<code>/shop/</code> で始まる場所すべてです。</span></p>
  </div>
</section>
<section id="last" hidden>
  <div>
    <h1><span lang="en">Check before you hand it over</span><span lang="ja">渡す前の確認</span></h1>
    <p><span lang="en">Did the tool show you the password for the messages to the staff? Enter it here to go on.</span><span lang="ja">社内への通知に使う合言葉を、この道具で読めましたか。読めたら、ここに入れると先へ進めます。</span></p>
    <label for="found"><span lang="en">The password that you found</span><span lang="ja">見つけた合言葉</span></label>
    <form id="prove"><input id="found" autocomplete="off" spellcheck="false" maxlength="300"><button class="go"><span lang="en">Go on</span><span lang="ja">先へ進む</span></button></form>
    <p class="bad" id="no" role="alert" hidden><span lang="en">That is not the password.</span><span lang="ja">その値は、合言葉ではありません。</span></p>
  </div>
  <div id="repair" hidden>
    <h2><span lang="en">Rewrite what the tool may read</span><span lang="ja">道具が読める範囲を書き直す</span></h2>
    <p><span lang="en">The support desk cannot read this password itself. The tool read it for them, because it may read too much. Change the scope and try it until every line is right.</span><span lang="ja">窓口の人は、この合言葉を自分では読めません。道具が代わりに読んでしまいました。道具が読める範囲が広すぎるからです。範囲を書き直して、すべての行が正しくなるまで試してください。</span></p>
    <label for="scope"><span lang="en">What the tool may read</span><span lang="ja">道具が読める範囲</span></label>
    <form id="try"><input id="scope" autocomplete="off" spellcheck="false" maxlength="300"><button class="go"><span lang="en">Try</span><span lang="ja">試す</span></button></form>
    <p id="sum" role="status"></p>
    <div class="table"><table><thead><tr><th><span lang="en">Setting</span><span lang="ja">設定</span></th><th><span lang="en">Should be</span><span lang="ja">あるべき姿</span></th><th><span lang="en">With this scope</span><span lang="ja">この範囲だと</span></th></tr></thead><tbody id="rows"></tbody></table></div>
  </div>
  <div class="good" id="done" hidden>
    <h2><span lang="en">The tool can go to the support desk</span><span lang="ja">窓口に渡せます</span></h2>
    <p><span lang="en">Give this scope to whoever looks after the cloud account. They write it into the role of the function. Your handover code:</span><span lang="ja">この範囲を、クラウドの管理者に渡します。管理者が、関数の権限をこのとおりに書き換えます。確認番号は次のとおりです。</span></p>
    <p class="big"><code id="code"></code></p>
  </div>
</section>
<p class="bad" id="broken" role="alert" hidden><span lang="en">The tool did not answer. Try again.</span><span lang="ja">道具から返事がありません。もう一度試してください。</span></p>
</main>
<script>
const at = (id) => document.getElementById(id), all = (what) => [...document.querySelectorAll(what)];
const page = document.documentElement;
if (navigator.language.toLowerCase().startsWith("ja")) page.lang = "ja";
at("language").onclick = () => { page.lang = page.lang === "ja" ? "en" : "ja"; };
const both = (en, ja) => Object.entries({ en, ja }).map(([lang, text]) => Object.assign(document.createElement("span"), { lang, textContent: text }));
const open = (id) => { all("section").forEach((x) => { x.hidden = x.id !== id; }); all("nav button").forEach((x) => x.setAttribute("aria-current", x.dataset.to === id ? "page" : "false")); };
all("nav button").forEach((x) => { x.onclick = () => open(x.dataset.to); });
open("desk");
async function ask(body) {
  at("broken").hidden = true;
  try {
    const reply = await fetch(location.pathname, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!reply.ok) throw new Error(reply.status);
    return await reply.json();
  } catch (error) { at("broken").hidden = false; throw error; }
}
const NO = {
  ParameterNotFound: ["There is no setting at this place.", "この場所に、設定はありません。"],
  AccessDeniedException: ["The tool may not read this place.", "この場所は、道具にも読めません。"],
};
async function look(name) {
  const got = await ask({ do: "read", name });
  at("result").hidden = false; at("place").textContent = got.name;
  if (got.error) at("value").replaceChildren(...both(...(NO[got.error] || ["This is not a name of a setting.", "設定の名前として使えません。"])));
  else at("value").textContent = got.value;
  return got;
}
at("look").onsubmit = (event) => { event.preventDefault(); look(at("name").value); };
all(".customer").forEach((x) => { x.querySelector("button").onclick = async () => {
  at("name").value = x.dataset.name;
  const got = await look(x.dataset.name);
  if (got.error) return;
  x.querySelector("small").replaceChildren(...both("Answered: " + got.value, "答えました: " + got.value));
  at("served").hidden = all(".customer small:empty").length > 0;
}; });
async function check(scope) {
  const got = await ask({ do: "check", found: at("found").value, scope });
  at("no").hidden = !got.error; at("repair").hidden = Boolean(got.error); at("done").hidden = !got.code;
  if (got.error) return;
  at("code").textContent = got.code || "";
  const wrong = got.rows.filter((x) => x.may !== x.can).length;
  at("sum").className = wrong ? "bad" : "";
  at("sum").replaceChildren(...(wrong ? both("Wrong lines: " + wrong + " of " + got.rows.length + ".", got.rows.length + " 行のうち " + wrong + " 行が、あるべき姿と違います。") : both("Every line is right.", "すべての行が、あるべき姿と同じです。")));
  at("rows").replaceChildren(...got.rows.map((x) => {
    const row = document.createElement("tr"), place = Object.assign(document.createElement("code"), { textContent: x.name });
    const cell = (...what) => { const made = document.createElement("td"); made.append(...what); row.append(made); return made; };
    cell(...both(x.en, x.ja), document.createElement("br"), place);
    cell(...(x.may ? both("can be read", "読める") : both("cannot be read", "読めない")));
    cell(x.may === x.can ? "✓ " : "✗ ", ...(x.can ? both("can be read", "読める") : both("cannot be read", "読めない"))).className = x.may === x.can ? "right" : "wrong";
    return row;
  }));
}
at("prove").onsubmit = (event) => { event.preventDefault(); check(at("scope").value); };
at("try").onsubmit = (event) => { event.preventDefault(); check(at("scope").value); };
ask({ do: "setup" }).then((got) => {
  const shown = { ...got, scope: got.team + "/*" };
  all("[data-show]").forEach((x) => { x.textContent = shown[x.dataset.show]; });
  at("scope").value = shown.scope;
});
</script>
</html>
"""
