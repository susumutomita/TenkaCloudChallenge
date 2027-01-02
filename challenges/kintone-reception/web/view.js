let en = navigator.language.startsWith("en");
const t = (ja, english) => (en ? english : ja);
const main = document.querySelector("main");
let snapshot,
  draft,
  view = "list",
  retry,
  busy = false;
const language = document.querySelector("#language");
language.onclick = () => {
  en = !en;
  draw();
};
const { button, cards, table, guidance } = receptionPanel(t);
function hints() {
  return (
    '<section id="hints"><h2>' +
    t("ヒント", "Hints") +
    "</h2>" +
    snapshot.costs
      .map((cost, i) =>
        snapshot.hints[i]
          ? `<p>${i + 1}. ${t(...snapshot.hints[i])}</p>`
          : button(
              "hint" + i,
              `${t("ヒント", "Hint")} ${i + 1} · −${cost} ${t("点", "pts")}`,
            ),
      )
      .join(" ") +
    "</section>"
  );
}
function score() {
  const { solved, points, wrong } = snapshot;
  return `<section id="score"><h2>${solved ? t("獲得点", "Score") : t("獲得できる点", "Available points")} · ${points} / 100</h2>
  ${
    solved
      ? t("正解です", "Correct")
      : `<p>${t("4つ直すと合言葉が出ます。設定の変更は無料、誤答は1回5点の減点です。", "Prevent all four incidents to get the code. Changes are free. Each wrong answer costs 5 points.")}</p>
  <label for="answer">${t("模擬合言葉", "Mock code")}<input id="answer" type="text" autocomplete="off" maxlength="64"></label>
  ${button("submit", t("送信", "Submit"))} <span id="wrong">${t("誤答", "Incorrect submissions")} · ${wrong}</span>`
  }</section>`;
}
function list() {
  const { events, complete } = snapshot.result;
  const left = events.filter(([, ok]) => !ok).length;
  return `<h1>${complete ? t("何も起きない、いい一日でした", "A good day with no incidents") : t("このままだと、こうなります", "Here’s what could happen")}</h1>
${complete ? (snapshot.solved ? t("正解です", "Correct") : snapshot.phrase ? t("クリアです。模擬合言葉を下の欄に入力してください。", "Complete. Enter the mock code below.") + " <code>" + snapshot.phrase + "</code>" : button("read", t("合言葉をもう一度見る", "Show code again"))) : `<p>${t("もうすぐイベントです。お客さまの名簿は kintone で作りました。今のうちに設定を直して、4つの事件を、起きないようにしてください。", "The event is almost here. Adjust the settings on your kintone guest list to prevent four incidents.")} <strong>${t("あと" + left + "つ", left + " left")}</strong></p>`}
${cards(events)}
${complete ? `<p class="lesson">${t("プログラムを書かずにアプリを作れても、「だれに見せるか」「だれが消せるか」は、だれかが考えて決めるまで決まりません。", "You can build an app without coding. Someone still has to decide who can see the list and who can delete entries.")}</p>${button("settings", t("アプリの設定を開く", "Open app settings"))}` : guidance()}
<h2>${t("受付のひなたさんが、いま名簿を開くと", "What Hinata sees at reception")}</h2>${table(snapshot.desk)}
<h2>${t("あなたの名簿", "Your list")}</h2><p>${t("管理者なので全部見えます。だから、事件のもとに気づけません。", "As an administrator you see everything. That can hide the cause of an incident.")}</p>${table(snapshot.admin)}
${complete || snapshot.solved ? "" : hints()}
${score()}
${button("reset", t("最初から", "Start over"))}`;
}
const groups = {
  app: ["open", "edit", "delete"],
  record: ["special"],
  field: ["name", "phone", "arrival"],
};
let edit;
function settings() {
  const dirty = Object.keys(draft).some(
    (k) => draft[k] !== snapshot.settings[k],
  );
  const labels = {
    app: t("アプリ", "App"),
    record: t("レコード", "Records"),
    field: t("フィールド", "Fields"),
  };
  const fields = {
    open: t("レコード閲覧", "View records"),
    edit: t("レコード編集", "Edit records"),
    delete: t("レコード削除", "Delete records"),
    special: t("秘密のゲスト · 閲覧", "Surprise guests · View"),
    name: t("お名前 · 閲覧", "Name · View"),
    phone: t("電話番号 · 閲覧", "Phone · View"),
    arrival: t("来場 · 編集", "Attendance · Edit"),
  };
  if (view === "settings")
    return `<div class="line">${button("list", t("一覧に戻る", "Back to list"))}${button("publish", t("アプリを更新", "Update app"), true, !dirty)}</div>
<h1>${t("アプリの設定", "App settings")}</h1><p>${dirty ? t("保存済み・反映前です。「アプリを更新」で結果を確かめましょう。", "Saved but pending. Update app to see the results.") : t("変更を保存すると「アプリを更新」を押せます。", "Save a change to enable Update app.")}</p>
<h2>${t("アクセス権", "Permissions")}</h2>${Object.keys(groups)
      .map((k) => button(k, labels[k]))
      .join(" ")}`;
  return `<h1>${labels[view]} · ${t("アクセス権", "Permissions")}</h1><p>${t("Everyone（ほかの全員）には、ひなたさんが入ります。", "Everyone includes Hinata and all other users.")}</p>
${groups[view].map((k) => `<label><input type="checkbox" id="${k}" ${edit[k] ? "checked" : ""}>${fields[k]}</label>`).join("")}
<div class="line">${button("settings", t("キャンセル", "Cancel"))}${button("save", t("保存", "Save"), true)}</div>`;
}
function draw() {
  document.documentElement.lang = en ? "en" : "ja";
  document.querySelector("header b").textContent = t(
    "イベント受付",
    "Event reception",
  );
  document.querySelector("header span").textContent = t(
    "ローカル模擬版 · 架空の名簿",
    "Local mock · Fictional guests",
  );
  document.querySelector("footer").textContent = t(
    "サイボウズ株式会社とは関係のない、非公式の教材です",
    "Unofficial educational material, unaffiliated with Cybozu, Inc.",
  );
  language.textContent = en ? "日本語" : "English";
  if (!busy && !retry && snapshot?.lifecycle) {
    main.innerHTML =
      snapshot.lifecycle === "removed"
        ? `<h1>${t("この練習環境は撤去されました", "This exercise has been removed")}</h1>`
        : `<h1>${t("練習環境の撤去に失敗しました", "The exercise could not be removed")}</h1>
         <p>${t("主催者が再試行した後に、状態を確かめてください。", "Check the status after the organizer retries.")}</p>
         ${button("read", t("状態を確かめる", "Check status"), true)}`;
    return;
  }
  main.innerHTML = busy
    ? `<p>${view === "reset" ? t("最初に戻しています", "Starting over…") : t("確かめています", "Checking…")}</p>`
    : retry
      ? `<h1>${t("いま確かめられませんでした", "Unable to check right now")}</h1>${button("retry", t("もう一度確かめる", "Try again"), true)}`
      : view === "list"
        ? list()
        : settings();
}
async function observe(value) {
  busy = true;
  retry = value;
  draw();
  try {
    const response = await fetch("/observe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(value),
      signal: AbortSignal.timeout(4500),
    });
    if (!response.ok) throw Error();
    const next = await response.json();
    if (
      !["removed", "remove_failed"].includes(next?.lifecycle) &&
      next?.result?.events?.length !== 4
    )
      throw Error();
    snapshot = next;
    draft = { ...snapshot.draft };
    retry = null;
    view = value.action === "save" ? "settings" : "list";
  } catch {
    snapshot = null;
  }
  busy = false;
  draw();
  main.focus();
  if (value.action === "hint")
    document.querySelector("#hints")?.scrollIntoView();
  else if (value.action === "submit")
    document.querySelector("#score")?.scrollIntoView();
  else window.scrollTo(0, 0);
}
main.onchange = ({ target }) => {
  if (target.type === "checkbox") edit[target.id] = target.checked;
};
main.onclick = ({ target }) => {
  const action = target.dataset.action;
  if (!action || busy) return;
  if (action === "read") return observe("read");
  if (action === "retry") return observe(retry);
  const send = (action, value = null) =>
    observe({ action, value, revision: snapshot.revision });
  if (action === "save") return send(action, edit);
  if (action === "publish") return send(action);
  if (action.startsWith("hint")) return send("hint", Number(action.slice(4)));
  if (action === "submit") {
    const answer = document.querySelector("#answer");
    if (!answer.value.trim()) return answer.focus();
    return send(action, answer.value.trim());
  }
  if (action === "reset") {
    view = "reset";
    return send(action);
  }
  view = action;
  edit = { ...draft };
  draw();
  main.focus();
  window.scrollTo(0, 0);
};
observe("read");
