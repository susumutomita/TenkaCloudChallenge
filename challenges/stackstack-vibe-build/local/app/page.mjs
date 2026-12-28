import { rules } from "./rules.mjs";

export const escape = (text) => String(text).replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

const texts = {
  ja: {
    title: "検索機能を作る",
    lead: "社内掲示板の過去ログを検索できるようにします。書くのは関数 2 つです。生成 AI に書かせても構いません。",
    rules: "1. 規則を読む",
    rulesNote: "AI に頼むときは、この規則と下のコードを渡してください。",
    code: "2. コードを書く",
    save: "保存",
    reset: "最初のコードに戻す",
    resetConfirm: "書いたコードを捨てて、最初のコードに戻しますか?",
    saved: "保存しました。",
    broken: "保存しましたが、コードが動きません: ",
    try: "3. 試しに検索する",
    term: "検索語",
    search: "検索する",
    openPage: "検索結果ページを開く",
    archive: "公開されている記事を見る",
    check: "4. 検査して提出する",
    checkNote: "通った検査には受領証が出ます。TenkaCloud の問題ページの、同じ名前の欄に提出してください。",
    run: "保存して検査する",
    running: "検査しています…",
    busy: "ほかの検査が動いています。少し待ってから、もう一度押してください。",
    passed: "合格",
    failed: "まだ",
    example: "書き方の例",
    receipt: "受領証",
    copy: "コピー",
    copied: "コピーしました",
    unreachable: "アプリに届きませんでした。環境が動いているか確かめてください。",
    summary: "5 つのうち {n} つ合格。",
    results: "検索結果",
    refused: "検索を断りました: ",
    fault: "コードが正しく動きませんでした: ",
    back: "コードに戻る",
    other: "English",
  },
  en: {
    title: "Build the search",
    lead: "Make the past posts of the company message board searchable. You write two functions. An AI may write them for you.",
    rules: "1. Read the rules",
    rulesNote: "If you ask an AI, give it these rules and the code below.",
    code: "2. Write the code",
    save: "Save",
    reset: "Back to the first code",
    resetConfirm: "Discard your code and go back to the first code?",
    saved: "Saved.",
    broken: "Saved, but the code does not run: ",
    try: "3. Try a search",
    term: "Search term",
    search: "Search",
    openPage: "Open the results page",
    archive: "See the posts that are public",
    check: "4. Check and submit",
    checkNote: "A check that passes shows a receipt. Submit it on the problem page of TenkaCloud, in the field with the same name.",
    run: "Save and check",
    running: "Checking…",
    busy: "Another check is running. Wait a moment and try again.",
    passed: "Passed",
    failed: "Not yet",
    example: "Example",
    receipt: "Receipt",
    copy: "Copy",
    copied: "Copied",
    unreachable: "The app did not answer. See whether the environment is running.",
    summary: "{n} of 5 passed.",
    results: "Search results",
    refused: "The search was refused: ",
    fault: "The code did not work: ",
    back: "Back to the code",
    other: "日本語",
  },
};

const STYLE = `
:root{color-scheme:light dark;--line:#8886;--ok:#1a7f37;--no:#b3261e;--soft:#8881}
@media(prefers-color-scheme:dark){:root{--ok:#5fd37e;--no:#ff9b93}}
body{font:1rem/1.7 system-ui,sans-serif;max-width:56rem;margin:0 auto;padding:1.5rem 1rem 4rem}
h1{font-size:1.6rem;margin:.2rem 0}h2{font-size:1.15rem;margin:2.2rem 0 .5rem}
code,pre,textarea{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.85rem}
dl{display:grid;grid-template-columns:auto 1fr;gap:.35rem .8rem;margin:0}dt{font-weight:700}dd{margin:0}
textarea{width:100%;height:30rem;box-sizing:border-box;padding:.7rem;border:1px solid var(--line);border-radius:.4rem;line-height:1.5;tab-size:2}
button,input{font:inherit;padding:.4rem .9rem;border:1px solid var(--line);border-radius:.4rem}
button.main{background:#0b5fff;border-color:#0b5fff;color:#fff;font-weight:600}
#answer{max-height:18rem;overflow:auto}
pre{background:var(--soft);padding:.7rem;border-radius:.4rem;white-space:pre-wrap;overflow-wrap:anywhere;margin:.4rem 0}
.top{text-align:right;margin:0}.row{display:flex;flex-wrap:wrap;gap:.6rem;align-items:center;margin:.6rem 0}
.check{border:1px solid var(--line);border-radius:.4rem;padding:.7rem 1rem;margin:.6rem 0}.check p{margin:.2rem 0}
.ok{color:var(--ok);font-weight:700}.no{color:var(--no);font-weight:700}`;

const document = (lang, title, body) => `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><style>${STYLE}</style></head>
<body>${body}</body></html>`;

export function workPage(lang) {
  const t = texts[lang];
  const list = rules.map((rule) => `<dt>${rule.id}</dt><dd>${escape(rule[lang])}</dd>`).join("\n");
  return document(
    lang,
    t.title,
    `<p class="top"><a href="?lang=${lang === "ja" ? "en" : "ja"}">${t.other}</a></p>
<h1>${t.title}</h1>
<p>${t.lead}</p>
<h2>${t.rules}</h2>
<dl>${list}</dl>
<p>${t.rulesNote}</p>
<h2><label for="source">${t.code}</label></h2>
<textarea id="source" spellcheck="false" autocomplete="off" autocapitalize="off"></textarea>
<div class="row"><button id="save">${t.save}</button><button id="reset">${t.reset}</button><span id="saved" role="status"></span></div>
<h2>${t.try}</h2>
<form id="try" class="row"><label>${t.term} <input id="term" value="${lang === "ja" ? "板" : "board"}"></label><button>${t.search}</button>
<a id="page" target="_blank" href="search">${t.openPage}</a> <a target="_blank" href="api/archive">${t.archive}</a></form>
<pre id="answer" role="status" hidden></pre>
<h2>${t.check}</h2>
<p>${t.checkNote}</p>
<div class="row"><button id="check" class="main">${t.run}</button><span id="checked" role="status"></span></div>
<div id="results"></div>
<script>
const lang = ${JSON.stringify(lang)}, t = ${JSON.stringify(t)};
(${work})(lang, t);
</script>`,
  );
}

/** Runs in the browser. Every address is relative: a gateway may serve this page under another one. */
function work(lang, t) {
  const $ = (id) => window.document.getElementById(id);
  // The gateway of TenkaCloud does not tell the app the language of the browser.
  const own = navigator.language.startsWith("ja") ? "ja" : "en";
  if (own !== lang && !new URLSearchParams(location.search).has("lang")) location.replace(`?lang=${own}`);
  const source = $("source");
  const add = (parent, tag, text, name) => {
    const element = window.document.createElement(tag);
    element.textContent = text;
    if (name) element.className = name;
    parent.append(element);
    return element;
  };
  const request = async (path, options) => {
    const response = await fetch(path, options);
    return { status: response.status, body: await response.json() };
  };
  const reachable = (task, output) => async (event) => {
    event?.preventDefault();
    await task().catch(() => {
      $(output).hidden = false;
      $(output).textContent = t.unreachable;
    });
  };
  const load = async () => {
    source.value = (await request("api/source")).body.source;
  };
  const save = async () => {
    const { body } = await request("api/source", { method: "PUT", body: source.value });
    $("saved").textContent = body.error ? t.broken + body.error : t.saved;
    return !body.error;
  };
  const link = () => {
    $("page").href = `search?${new URLSearchParams({ q: $("term").value, lang })}`;
  };
  const search = async () => {
    await save();
    const { status, body } = await request(`api/search?${new URLSearchParams({ q: $("term").value })}`);
    $("answer").hidden = false;
    $("answer").textContent = `${status}\n${JSON.stringify(body, null, 2)}`;
  };
  const check = async () => {
    $("results").replaceChildren();
    $("checked").textContent = t.running;
    // A check may pass without the function that does not run yet.
    const runs = await save();
    const { status, body } = await request(`api/selfcheck?lang=${lang}`);
    if (status !== 200) {
      $("checked").textContent = t.busy;
      return;
    }
    for (const result of body.checks) {
      const box = add($("results"), "div", "", "check");
      const line = add(box, "p", "");
      add(line, "span", result.receipt ? t.passed : t.failed, result.receipt ? "ok" : "no");
      line.append(` ${result.name}`);
      if (result.receipt) {
        const row = add(box, "div", `${t.receipt}: `, "row");
        add(row, "code", result.receipt);
        const copy = add(row, "button", t.copy);
        copy.hidden = !navigator.clipboard;
        copy.onclick = async () => {
          await navigator.clipboard.writeText(result.receipt);
          copy.textContent = t.copied;
        };
      } else {
        add(box, "p", `${result.rules.join(", ")}: ${result.wrong}`);
        add(box, "p", t.example);
        add(box, "pre", result.examples.join("\n"));
      }
    }
    const summary = t.summary.replace("{n}", body.checks.filter(({ receipt }) => receipt).length);
    $("checked").textContent = runs ? summary : `${summary} ${$("saved").textContent}`;
  };
  const reset = async () => {
    if (!window.confirm(t.resetConfirm)) return;
    await request("api/source", { method: "DELETE" });
    await load();
    $("saved").textContent = "";
  };
  $("save").onclick = reachable(save, "saved");
  $("reset").onclick = reachable(reset, "saved");
  $("try").onsubmit = reachable(search, "answer");
  $("check").onclick = reachable(check, "checked");
  $("term").oninput = link;
  link();
  reachable(load, "saved")();
}

/**
 * The page with the participant's own HTML in it, unchanged: that is what R9 is about. The policy
 * lets nothing in it run.
 */
export function resultsPage(lang, { html, refused, fault }) {
  const t = texts[lang];
  const content = html ?? `<p>${refused ? t.refused : t.fault}<code>${escape(refused ?? fault)}</code></p>`;
  return document(lang, t.results, `<h1>${t.results}</h1>\n${content}\n<hr><p><a href="./?lang=${lang}">${t.back}</a></p>`);
}
