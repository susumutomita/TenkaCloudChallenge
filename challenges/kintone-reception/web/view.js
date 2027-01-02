const face = (id, ok) =>
  `<svg viewBox="0 0 40 40" class="${id}" aria-hidden="true"><circle cx="20" cy="20" r="19" class="skin"/><path class="hair" d="M2 17a18 18 0 0 1 36 0q-9-1-13-7-6 7-23 7z"/>${ok ? '<path class="st" d="M11 21q3-4 6 0M23 21q3-4 6 0"/><path class="la" d="M12 25q8 11 16 0z"/>' : '<path class="st" d="M9.5 18.8l6-2.4M30.5 18.8l-6-2.4M14 31q6-6 12 0"/><circle class="dot" cx="14" cy="22" r="1.8"/><circle class="dot" cx="26" cy="22" r="1.8"/>'}</svg>`;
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
const button = (id, label, primary = false, disabled = false) =>
  `<button data-action="${id}" class="${primary ? "go" : ""}" ${disabled ? "disabled" : ""}>${label}</button>`;
function stories() {
  return {
    news: [
      t("SNSに「明日、なぎが来るらしい」", "“Nagi’s coming tomorrow!”"),
      t(
        "受付の名簿に「秘密のゲスト」と出ています。見た人が、つい話してしまいました。",
        "Someone saw the surprise guest on the list and shared the news online.",
      ),
    ],
    queue: [
      t("受付に長い行列", "A long line at the door"),
      t(
        "名簿にお名前が出ません。目の前のお客さまがどなたか分からず、入ってもらえません。",
        "Names are missing. Hinata can’t tell who is waiting to come in.",
      ),
    ],
    closed: [
      t("受付が始められない", "The desk can’t open"),
      t("名簿そのものが開けません。", "Hinata can’t open the list."),
    ],
    stuck: [
      t("受付が進まない", "The line stops moving"),
      t(
        "来た人に「来場」の印を付けられません。",
        "Hinata can’t mark anyone as present.",
      ),
    ],
    empty: [
      t("名簿が空っぽになった", "The guest list is empty"),
      t(
        "受付の人が「削除」を押し間違えました。午後にだれが来るのか、もう分かりません。",
        "One slip at the desk erased the list. Who’s coming this afternoon?",
      ),
    ],
    blocked: [
      t("受付の記録が残らない", "No check-in records"),
      t(
        "来場した人を数えられず、けんたさんが困っています。",
        "Kenta can’t tell how many guests arrived.",
      ),
    ],
    call: [
      t("知らない人から電話が来た", "A stranger calls Sakura"),
      t(
        "「今日、受付で見かけて」。名簿の電話番号を書き写されていました。",
        "“I saw you at the event.” Someone copied her number from the list.",
      ),
    ],
  };
}
function cards(events) {
  const people = [
    [
      "n",
      t("イベント前日", "The day before"),
      t("なぎ（秘密のゲスト）", "Nagi · Surprise guest"),
      t("だれにも知られず、当日をむかえた", "The surprise stayed secret"),
      t(
        "会場は大歓声。サプライズ成功です。",
        "The crowd cheered when Nagi arrived.",
      ),
    ],
    [
      "h",
      t("当日の朝", "Morning"),
      t("ひなた（受付のアルバイト）", "Hinata · Receptionist"),
      t("「さくらさん、ようこそ！」", "“Welcome, Sakura!”"),
      t("すぐに案内できました。", "Check-in went smoothly."),
    ],
    [
      "k",
      t("当日の昼", "Afternoon"),
      t("けんた（イベントの責任者）", "Kenta · Organizer"),
      t("名簿は最後まで無事", "The list stayed intact"),
      t("午後の受付も順調でした。", "The desk was ready for afternoon guests."),
    ],
    [
      "s",
      t("当日の夜", "Evening"),
      t("さくら（お客さま）", "Sakura · Guest"),
      t("変な電話は来なかった", "No strange calls"),
      t("安心して一日を終えました。", "Sakura enjoyed a quiet evening."),
    ],
  ];
  return (
    '<section class="cards">' +
    events
      .map(([key, ok], i) => {
        const [id, time, who, ...happy] = people[i];
        const [title, body] = ok ? happy : stories()[key];
        return `<article class="${ok ? "ok" : ""}">${face(id, ok)}<div><b>${ok ? t("起きなかった", "Prevented") : time}</b><h2>${title}</h2><p>${body}</p><small>${who}</small></div></article>`;
      })
      .join("") +
    "</section>"
  );
}
function table(rows) {
  if (!rows.length) return t("名簿を開けません", "List unavailable");
  const names = {
    sakura: t("さくら", "Sakura"),
    itsuki: t("いつき", "Itsuki"),
    nagi: t("なぎ", "Nagi"),
  };
  const hidden = t("非表示", "Hidden");
  return (
    "<table><thead><tr>" +
    t(
      ["お名前", "区分", "電話番号", "来場記入", "削除"],
      ["Name", "Type", "Phone", "Check in", "Delete"],
    )
      .map((s) => `<th>${s}</th>`)
      .join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        ([key, special, phone, ...actions]) =>
          "<tr>" +
          [
            names[key] || hidden,
            special ? t("秘密のゲスト", "Surprise") : t("一般", "Guest"),
            phone || hidden,
            ...actions.map((a) => (a ? t("可", "Yes") : "—")),
          ]
            .map((s) => `<td>${s}</td>`)
            .join("") +
          "</tr>",
      )
      .join("") +
    "</tbody></table>"
  );
}
function guidance() {
  return `<h2>${t("直しかた", "How to play")}</h2>
<p>${t("kintone では名簿のことを「アプリ」と呼びます。だれに何を見せるかは「アクセス権」で決めます。", "In kintone the list is an app. Permissions decide who can see and use it.")}</p>
${button("settings", t("アプリの設定を開く", "Open app settings"), true)}
<ol><li>${t("「アクセス権」から、アプリ、レコード（1人ぶんの行）、フィールド（お名前などの項目）のどれかを開く。", "Under Permissions, open App, Records (one row per guest) or Fields (items like names).")}</li>
<li>${t("直したら、右下の「保存」を押す。", "Make a change and press Save at the bottom right.")}</li>
<li>${t("右上の「アプリを更新」を押す。ここに戻り、起きることが変わる。", "Press Update app at the top right to see what changes here.")}</li></ol>
<small>${t("受付の人は「Everyone（ほかの全員）」に入ります。", "Everyone means all other users, including reception staff.")}</small>`;
}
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
