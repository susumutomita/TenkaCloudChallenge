const $ = id => document.getElementById(id);
const all = selector => document.querySelectorAll(selector);
const node = (tag, text) => {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
};
const language = new URL(location.href).searchParams.get("lang") === "ja" ? 1 : 0;
const t = (en, ja) => language ? ja : en;
const date = at => new Date(at).toLocaleString(t("en-US", "ja-JP"));
const account = "/client/v4/accounts/" + "0".repeat(32);
const local = "/_tenka/";
let settings, script, database, saved, logs, results = [];

async function api(url, method = "GET", data) {
  let response = await fetch(url, {
    method, headers: { "content-type": "application/json", "x-console-poll": "1" }, body: JSON.stringify(data),
  });
  let reply = await response.json();
  while (response.status === 202) {
    response = await fetch(local + "pending/" + reply.result.pending);
    reply = await response.json();
  }
  if (!reply.success) {
    const error = reply.errors[0];
    throw Object.assign(new Error(error.message), { line: error.line });
  }
  return reply.result;
}

function act(button, action) {
  button.onclick = async () => {
    $("alert").hidden = true;
    button.disabled = true;
    try { await action(); }
    catch (error) {
      $("alert").textContent = error.message + t(" · Check your input and try again.", " ・入力を見直してもう一度お試しください。");
      $("alert").hidden = false;
      $("alert").scrollIntoView({ block: "center" });
    } finally { button.disabled = false; }
  };
}

function table(container, rows) {
  container.replaceChildren();
  if (!rows.length) return container.append(node("small", t("No rows", "該当する行はありません")));
  const columns = Object.keys(rows[0]);
  const grid = document.createElement("table");
  const head = grid.createTHead().insertRow();
  for (const col of columns) head.append(node("th", col));
  const body = grid.createTBody();
  for (const item of rows) {
    const row = body.insertRow();
    for (const col of columns) row.insertCell().textContent = item[col] ?? "null";
  }
  container.className = "scroll";
  container.append(grid);
}

function renderLogs() {
  const term = $("filter").value.toLowerCase();
  function show(id, lines) {
    const filtered = lines.filter(line => line.text.toLowerCase().includes(term));
    table($(id), filtered.map(({ at, text }) => ({ [t("Time", "時刻")]: date(at), "console.log": text })));
  }
  show("archive", logs.archive);
  show("live", [...logs.lines].reverse());
}

async function refresh() {
  logs = await api(local + "logs");
  renderLogs();
}

const sql = async sql => (await api(database + "/query", "POST", { sql, params: [] }))[0];
async function tables() {
  const { rows } = await sql("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name");
  $("tables").replaceChildren();
  $("rows").replaceChildren();
  $("selected").textContent = "";
  async function show(name) {
    const query = 'SELECT * FROM "' + name.replaceAll('"', '""') + '" LIMIT 500';
    table($("rows"), (await sql(query)).rows);
    $("selected").textContent = name + t(" · up to 500 rows", " ・最大 500 行");
    for (const item of $("tables").children) item.classList.toggle("active", item.textContent === name);
  }
  for (const { name } of rows) {
    const button = node("button", name);
    act(button, () => show(name));
    $("tables").append(button);
  }
  if (rows.length) await show(rows[0].name);
}

async function versions() {
  const items = await api(script + "/deployments");
  $("versions").replaceChildren();
  for (const { version, at } of items) {
    const row = node("div", "");
    row.className = "version";
    row.append(node("strong", "v" + version), node("time", date(at)));
    if (version === items[0].version) row.append(node("span", t("Active", "現在のバージョン")));
    else {
      const button = node("button", t("Roll back to this version", "このバージョンに戻す"));
      act(button, async () => {
        if ($("source").value !== saved && !confirm(t("Discard your draft?", "編集中のコードを破棄しますか？"))) return;
        load(await api(script + "/deployments", "POST", { version }));
        await versions();
      });
      row.append(button);
    }
    $("versions").append(row);
  }
}

async function go(name) {
  const workspace = !["database", "checks"].includes(name);
  $("worker").hidden = !workspace;
  for (const part of all("main section")) part.hidden = part.id !== name;
  for (const button of all("[data-to]")) {
    if (!button.closest("nav,.tabs")) continue;
    const selected = button.closest("nav") && workspace ? "overview" : name;
    button.classList.toggle("active", button.dataset.to === selected);
  }
  history.replaceState(null, "", "#" + name);
  window.scrollTo(0, 0);
  if (name === "logs") await refresh();
  if (name === "database") await tables();
  if (name === "history") await versions();
  if (name === "code") numbers();
}

async function copy(value, button) {
  await navigator.clipboard.writeText(value);
  const label = button.textContent;
  button.textContent = t("Copied", "コピーしました");
  setTimeout(() => { button.textContent = label; }, 1400);
}

function numbers() {
  const count = $("source").value.split("\n").length;
  $("numbers").textContent = Array.from({ length: count }, (_, index) => index + 1).join("\n");
  $("numbers").scrollTop = $("source").scrollTop;
}

function displayChecks() {
  $("outcome").replaceChildren();
  for (const [id, names] of Object.entries(settings.checks).slice(1)) {
    const row = node("div", "");
    row.className = "result";
    row.append(node("strong", names[language]));
    const result = results.find(item => item.id === id);
    if (result?.receipt) {
      row.classList.add("good");
      const button = node("button", t("Copy", "コピー"));
      act(button, () => copy(result.receipt, button));
      row.append(node("span", t("Passed · ", "合格 ・ ")), node("code", result.receipt), button);
    } else if (result?.wrong) {
      const example = settings.help[result.wrong];
      row.classList.add("bad");
      row.append(node("p", result.wrong + " · " + example[language]), node("code", example[2]));
    } else row.append(node("small", t("Not checked", "未確認")));
    $("outcome").append(row);
  }
}

function load({ source, at, version }) {
  $("version").textContent = "v" + version;
  $("time").textContent = date(at);
  $("source").value = saved = source;
  $("source").scrollTop = 0;
  $("source").scrollLeft = 0;
  $("deployed").textContent = "";
  $("output").textContent = "";
  numbers();
  results = [];
  displayChecks();
}

async function deploy() {
  const message = $("deployed");
  message.textContent = t("Starting…", "起動中…");
  message.className = "";
  try {
    const reply = await api(script, "PUT", { source: $("source").value });
    load(reply);
    message.textContent = t("Deployed v", "デプロイしました v") + reply.version;
  } catch (error) {
    if (!error.line) throw error;
    message.className = "bad";
    message.textContent = t("Check line ", "確認する行 ") + error.line + " · " + error.message +
      t(" · The previous version is still live.", " ・前のバージョンが動いています。");
    const editor = $("source");
    const start = editor.value.split("\n").slice(0, error.line - 1).join("\n").length + Number(error.line > 1);
    editor.focus();
    editor.setSelectionRange(start, start);
    editor.scrollTop = Math.max(0, (error.line - 3) * 22);
  }
}

async function init() {
  document.documentElement.lang = t("en", "ja");
  for (const el of all("[data-t]")) el.textContent = el.dataset.t.split("|")[language];
  for (const el of all("[data-placeholder]")) el.placeholder = el.dataset.placeholder.split("|")[language];
  settings = await api(local + "settings");
  script = account + "/workers/scripts/" + settings.script;
  database = account + "/d1/database/" + settings.database;
  for (const el of all(".script-name")) el.textContent = settings.script;
  for (const el of all(".db-name")) el.textContent = settings.database;
  $("binding").textContent = settings.binding + " → " + settings.database;
  for (const el of all(".goal")) el.textContent = settings.checks["who-was-seen"][language];
  for (const el of all(".instruction")) el.textContent = settings.guide.instruction[language];
  $("submit").textContent = settings.guide.submit[language];
  for (const el of all(".rules")) {
    for (const [id, ...label] of settings.rules) {
      const row = node("div", "");
      row.append(node("strong", id), node("span", label[language]));
      el.append(row);
    }
  }
  $("path").value = settings.guide.path;
  $("body").value = settings.guide.body;
  $("sql").value = settings.guide.sql;
  for (const person of settings.people) $("person").add(new Option(person, person));
  $("person").add(new Option(t("Signed out", "サインイン前"), ""));
  load(await api(script));
  $("language").textContent = t("日本語", "English");
  act($("language"), () => {
    const url = new URL(location.href);
    url.searchParams.set("lang", t("ja", "en"));
    if ($("source").value !== saved) sessionStorage.setItem("draft/" + saved, $("source").value);
    location.assign(url);
  });
  const draft = sessionStorage.getItem("draft/" + saved);
  if (draft !== null) {
    $("source").value = draft;
    numbers();
    sessionStorage.removeItem("draft/" + saved);
  }
  $("source").oninput = numbers;
  $("source").onscroll = () => { $("numbers").scrollTop = $("source").scrollTop; };
  $("filter").oninput = renderLogs;
  for (const button of all("[data-to]")) act(button, () => go(button.dataset.to));
  act($("refresh"), refresh);
  act($("copy"), () => copy($("source").value, $("copy")));
  act($("deploy"), deploy);
  act($("send"), async () => {
    const data = Object.fromEntries(["person", "method", "path", "body"].map(id => [id, $(id).value]));
    $("output").textContent = t("Waiting for the Worker…", "Worker の返事を待っています…");
    const { status, text } = await api(local + "http", "POST", data);
    let output = text;
    try { output = JSON.stringify(JSON.parse(text), null, 2); } catch { /* Plain text. */ }
    $("output").textContent = status + "\n" + (status === 504 ? settings.help.timeout[language] : output);
  });
  act($("run"), async () => {
    $("results").replaceChildren();
    $("changes").textContent = "";
    const result = await sql($("sql").value);
    $("changes").textContent = result.changes + t(" rows changed", " 行を変更しました");
    table($("results"), result.rows);
    if (result.changes || !result.rows.length) await tables();
  });
  act($("check"), async () => {
    $("outcome").textContent = t("Checking…", "検査中…");
    results = await api(local + "check", "POST");
    displayChecks();
  });
  act($("reset"), async () => {
    if (!confirm(t("Erase your versions and data?", "コードの履歴とデータを消して最初の状態に戻しますか？"))) return;
    await api(local + "reset", "POST");
    location.replace(location.pathname + location.search + "#overview");
    location.reload();
  });
  const requested = location.hash.slice(1);
  await go([...all("main section")].some(item => item.id === requested) ? requested : "overview");
}

init().catch(error => {
  $("alert").textContent = error.message;
  $("alert").hidden = false;
});
