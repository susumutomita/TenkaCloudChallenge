/**
 * The page behind the environment's button: it sends the requests of this lab.
 *
 * TenkaCloud lets only the participant's own browser reach the environment, so a
 * request has to start from a page that the environment itself serves. It adds no
 * way in: each request is one that any client of this server could send.
 */
export function page(lang) {
  const L = (ja, en) => (lang === "en" ? en : ja);
  const start = [
    ["/wp-json/", L("名前空間の一覧", "the list of namespaces")],
    ["/wp-json/batch/v1", L("まとめ処理の例の JSON", "an example JSON for a batch")],
    ["/admin", L("SRE コンソールのトークンと操作名", "the SRE console's token and actions")],
  ];
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${L("リクエストを送る", "Send a request")}</title>
<style>
:root{color-scheme:light}
body{margin:0 auto;max-width:960px;padding:1.2rem;font:1rem/1.6 system-ui;color:#0f141a;background:#fff}
h1{font-size:1.5rem;margin:.2rem 0}h2{font-size:1.1rem;margin:1.4rem 0 .4rem}
nav{text-align:right}ul{margin:.4rem 0;padding-left:1.2rem}
label{display:block;margin:.7rem 0;font-weight:600}small{font-weight:400;color:#424650}
.line{display:flex;gap:.8rem}.line label:last-child{flex:1}
select,input,textarea{box-sizing:border-box;width:100%;padding:.45rem;font:400 .95rem ui-monospace,monospace;border:1px solid #7d8998;border-radius:6px}
button{padding:.45rem 1.4rem;font:600 1rem system-ui;color:#fff;background:#0b5cad;border:0;border-radius:6px;cursor:pointer}
li button{padding:.1rem .7rem;font:400 .95rem ui-monospace,monospace;color:#0b5cad;background:#fff;border:1px solid #0b5cad}
pre{padding:.8rem;background:#f4f6f8;border-radius:6px;white-space:pre-wrap;overflow-wrap:anywhere}pre:empty{display:none}
</style></head><body>
<nav><a href="?lang=${lang === "en" ? "ja" : "en"}">${L("English", "日本語")}</a></nav>
<h1>${L("リクエストを送る", "Send a request")}</h1>
<p>${L(
    "このラボへのリクエストは、 すべてこの画面から送れます。 サイトの画面はありません。 返事は下に JSON で出ます。",
    "Send every request to this lab from here. The site has no screens of its own. The answer appears below as JSON.",
  )}</p>
<h2>${L("ここから始める", "Start here")}</h2>
<ul>${start.map(([path, what]) => `<li><button type="button" data-path="${path}">GET ${path}</button> ${what}</li>`).join("")}</ul>
<h2>${L("自分で組み立てる", "Write your own")}</h2>
<form>
<div class="line">
<label>${L("メソッド", "Method")}<select name="method"><option>GET<option>POST</select></label>
<label>${L("パス", "Path")}<input name="path" value="/wp-json/" required autocomplete="off" spellcheck="false"></label>
</div>
<label>${L("トークン", "Token")} <small>${L(
    "要るときだけ。 Authorization: Bearer を付けて送ります。",
    "Only where it is needed. It is sent as Authorization: Bearer.",
  )}</small><input name="token" autocomplete="off" spellcheck="false"></label>
<label>${L("本文 (JSON)", "Body (JSON)")} <small>${L("POST のときだけ送ります。", "Sent with POST only.")}</small><textarea name="body" rows="8" spellcheck="false"></textarea></label>
<button>${L("送る", "Send")}</button>
</form>
<pre role="status"></pre>
<script>
const form = document.querySelector("form");
const answer = document.querySelector("pre");
const { method, path, token, body } = form.elements;
async function send() {
  const post = method.value === "POST";
  if (post) {
    try {
      JSON.parse(body.value);
    } catch {
      answer.textContent = ${JSON.stringify(L("本文が JSON になっていません。", "The body is not valid JSON."))};
      return;
    }
  }
  answer.textContent = "...";
  try {
    const response = await fetch(new URL("." + path.value.trim().replace(/^\\/*/, "/"), location.href), {
      method: method.value,
      headers: {
        ...(post ? { "content-type": "application/json" } : {}),
        ...(token.value.trim() ? { authorization: "Bearer " + token.value.trim() } : {}),
      },
      body: post ? body.value : undefined,
    });
    const text = await response.text();
    let shown = text;
    try {
      shown = JSON.stringify(JSON.parse(text), null, 2);
    } catch {}
    answer.textContent = response.status + "\\n" + shown;
  } catch (error) {
    answer.textContent = String(error);
  }
}
form.addEventListener("submit", (event) => {
  event.preventDefault();
  send();
});
for (const button of document.querySelectorAll("[data-path]")) {
  button.addEventListener("click", () => {
    method.value = "GET";
    path.value = button.dataset.path;
    send();
  });
}
</script>
</body></html>`;
}
