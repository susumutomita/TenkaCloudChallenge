import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";

/**
 * sqli-demo — a DELIBERATELY VULNERABLE training target for TenkaCloud local
 * play. It is SQL-injectable on purpose (IPA "安全なウェブサイトの作り方", §1.1
 * SQL injection). Never expose it off loopback; the compose file binds it to
 * 127.0.0.1 only.
 *
 * Two servers run in one process:
 *   :8080  the challenge surface the participant attacks (login form + flag)
 *   :8081  the loopback `/verify` endpoint the TenkaCloud scorer delegates to
 *
 * The flag and the admin password are derived from FLAG_SEED at runtime, so
 * nothing secret is committed and each deploy is unique.
 */

/**
 * Parse a request target without letting a malformed one end the process.
 *
 * `GET //` is a protocol-relative reference with no host, and `new URL` rejects
 * it. This app serves its challenge surface and its `/verify` scorer from one
 * process, so an unguarded parse in the handler takes both down over a stray
 * slash. Leading slashes are collapsed (which is what the client meant) and
 * anything still unparseable becomes a target the router will not match, so a
 * malformed request is a 404 rather than a crash.
 */
function requestUrl(target, base) {
  try {
    return new URL(String(target ?? "/").replace(/^\/+/, "/"), base);
  } catch {
    return new URL("/__malformed_request__", base);
  }
}

const FLAG_SEED = process.env.FLAG_SEED;
if (!FLAG_SEED || /\s/.test(FLAG_SEED) || FLAG_SEED === "local-dev-seed") {
  throw new Error("A per-run FLAG_SEED is required");
}
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const FLAG = `TC{sqli_${sha256(`flag:${FLAG_SEED}`).slice(0, 20)}}`;
// Derived from the seed → unknowable, so the only way in is the injection.
const ADMIN_PASSWORD = sha256(`pw:${FLAG_SEED}`);

const db = new DatabaseSync(":memory:");
db.exec("CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT, password TEXT, role TEXT)");
const seed = db.prepare("INSERT INTO users (username, password, role) VALUES (?, ?, ?)");
seed.run("admin", ADMIN_PASSWORD, "admin");
seed.run("guest", "guest", "user");

/**
 * The vulnerability: the SQL is built by string concatenation, so a crafted
 * username (e.g. `admin' --`) rewrites the WHERE clause and bypasses auth.
 * A query that no longer parses is shown to the visitor, which is a common
 * mistake of its own and the way to find out what happens to the input.
 */
function authenticate(username, password) {
  const sql =
    `SELECT username, role FROM users ` +
    `WHERE username = '${username}' AND password = '${password}'`;
  try {
    return { row: db.prepare(sql).get() };
  } catch (error) {
    return { broken: sql, reason: error.message };
  }
}

function readBody(request) {
  return new Promise((resolve) => {
    const chunks = [];
    let bytes = 0;
    request.on("data", (chunk) => {
      bytes += chunk.length;
      if (bytes > 64 * 1024) {
        request.destroy();
        resolve("");
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", () => resolve(""));
  });
}

/** Both languages are on the page; the browser shows the one it is set to. */
const say = (en, ja) => `<span lang="en">${en}</span><span lang="ja">${ja}</span>`;

const STYLE = `
  :root { color-scheme: light dark; --line: #8c8c94; --card: #fff; --back: #f2f3f3; --text: #0f141a; --main: #006ce0; --on-main: #fff; --bad: #db0000 }
  @media (prefers-color-scheme: dark) { :root { --card: #161d26; --back: #0f141a; --text: #dedee3; --main: #42b4ff; --on-main: #0f141a; --bad: #ff7a7a } }
  body { margin: 0; padding: 4rem 1rem; background: var(--back); color: var(--text); font: 16px/1.6 system-ui, sans-serif }
  main { max-width: 30rem; margin: auto; padding: 2rem; background: var(--card); border: 1px solid var(--line); border-radius: 12px }
  h1 { margin: 0 0 1.5rem; font-size: 1.4rem } h1 small { display: block; font-size: .9rem; font-weight: normal }
  label { display: block; margin-top: 1rem; font-weight: bold }
  input { box-sizing: border-box; width: 100%; margin-top: .25rem; padding: .5rem; font: inherit; border: 1px solid var(--line); border-radius: 8px }
  button { margin-top: 1.5rem; padding: .4rem 1.5rem; font: inherit; font-weight: bold; color: var(--on-main); background: var(--main); border: 0; border-radius: 20px; cursor: pointer }
  .bad { padding: .75rem 1rem; border: 2px solid var(--bad); border-radius: 8px }
  pre { margin: .5rem 0 0; white-space: pre-wrap; overflow-wrap: anywhere } a { color: var(--main) }
  :root:lang(en) span:lang(ja), :root:lang(ja) span:lang(en) { display: none }`;

const escapeHtml = (value) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

function page(content) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Acme</title><style>${STYLE}</style>
<script>if (/^ja\\b/i.test(navigator.language)) document.documentElement.lang = "ja";</script></head>
<body><main><h1><small>Acme</small>${say("Staff sign-in", "社員用サインイン")}</h1>
${content}
</main></body></html>`;
}

function signInPage(username = "", problem = "") {
  const box = problem && `<div class="bad" role="alert">${problem}</div>`;
  return page(`${box}<form method="post" action="/login">
<label>${say("Username", "ユーザー名")}<input name="username" autocomplete="off" autofocus value="${escapeHtml(username)}"></label>
<label>${say("Password", "パスワード")}<input name="password" type="password" autocomplete="off"></label>
<button>${say("Sign in", "サインイン")}</button>
</form>`);
}

/** Every kind of answer looks different, so that a visitor can tell what an input does. */
function answer(username, password) {
  const { row, broken, reason } = authenticate(username, password);
  if (broken) {
    const what = say(
      "The system could not read this query to the database.",
      "システムが、データベースへの問い合わせを読めませんでした。",
    );
    return [500, signInPage(username, `${what}<pre>${escapeHtml(broken)}</pre><pre>${escapeHtml(reason)}</pre>`)];
  }
  if (!row) {
    const what = say("The username or the password is wrong.", "ユーザー名かパスワードが違います。");
    return [401, signInPage(username, what)];
  }
  const name = escapeHtml(String(row.username));
  const inside =
    row.role === "admin"
      ? `<p>${say("Passphrase for the administrator", "管理者用の合言葉")}</p><pre><strong>${FLAG}</strong></pre>`
      : `<p>${say(
          "This account is for ordinary staff. The passphrase is shown to the administrator (admin) only.",
          "これは一般の社員用のアカウントです。合言葉は、管理者 (admin) にだけ表示されます。",
        )}</p>`;
  return [
    200,
    page(`<h2>${say(`Signed in as ${name}`, `${name} としてサインインしました`)}</h2>
${inside}<p><a href="/">${say("Back to the sign-in", "サインインの画面へ戻る")}</a></p>`),
  ];
}

function send(response, status, contentType, body) {
  response.writeHead(status, { "content-type": contentType });
  response.end(body);
}

const challenge = createServer(async (request, response) => {
  const url = requestUrl(request.url, "http://127.0.0.1");
  if (request.method === "GET" && url.pathname === "/healthz") {
    return send(response, 200, "application/json", JSON.stringify({ status: "ok" }));
  }
  if (request.method === "GET" && url.pathname === "/") {
    return send(response, 200, "text/html; charset=utf-8", signInPage());
  }
  if (request.method === "POST" && url.pathname === "/login") {
    const form = new URLSearchParams(await readBody(request));
    const [status, body] = answer(form.get("username") ?? "", form.get("password") ?? "");
    return send(response, status, "text/html; charset=utf-8", body);
  }
  return send(response, 404, "application/json", JSON.stringify({ error: "not_found" }));
});

const verify = createServer(async (request, response) => {
  if (request.method !== "POST" || (request.url ?? "/") !== "/verify") {
    return send(response, 404, "application/json", JSON.stringify({ error: "not_found" }));
  }
  const raw = await readBody(request);
  let submission = "";
  try {
    submission = String(JSON.parse(raw).submission ?? "");
  } catch {
    submission = "";
  }
  const correct = submission.trim() === FLAG;
  // The failure message must not leak the expected flag or scoring internals.
  send(
    response,
    200,
    "application/json",
    JSON.stringify({
      correct,
      message: correct ? "Flag accepted." : "That is not the flag for this challenge.",
    }),
  );
});

challenge.listen(8080, "0.0.0.0", () => console.log("challenge on :8080"));
verify.listen(8081, "0.0.0.0", () => console.log("verify on :8081"));
