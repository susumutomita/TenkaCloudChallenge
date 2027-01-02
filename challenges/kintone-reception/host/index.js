// The test assembler supplies only the shared presentation functions and CSS.
(() => {
  const k = window.kintone;
  const read = window.readReceptionFixture;
  const key = Symbol.for("reception.fixture.list");
  if (
    location.origin !== "http://127.0.0.1:8092" ||
    !k ||
    typeof read !== "function" ||
    window[key]
  )
    return;
  window[key] = true;
  const expected = Object.freeze({
    team: "blue",
    app: 42,
    viewer: "organizer",
    generation: 1,
  });
  let panel,
    revision = -1,
    serial = 0;
  const bool = (value) => typeof value === "boolean";
  const keys = [
    ["news"],
    ["closed", "queue", "stuck", "welcome"],
    ["empty", "blocked"],
    ["call"],
  ];
  function valid(value) {
    return (
      value &&
      Object.entries(expected).every(
        ([name, field]) => value.identity?.[name] === field,
      ) &&
      Number.isSafeInteger(value.revision) &&
      value.revision >= Math.max(0, revision) &&
      Array.isArray(value.events) &&
      value.events.length === 4 &&
      value.events.every(
        (e, i) =>
          Array.isArray(e) &&
          e.length === 2 &&
          keys[i].includes(e[0]) &&
          bool(e[1]) &&
          (i !== 1 || e[1] === (e[0] === "welcome")),
      ) &&
      Array.isArray(value.desk) &&
      value.desk.length <= 3 &&
      value.desk.every(
        (row) =>
          Array.isArray(row) &&
          row.length === 5 &&
          [null, "sakura", "itsuki", "nagi"].includes(row[0]) &&
          bool(row[1]) &&
          (row[2] === null ||
            (typeof row[2] === "string" &&
              /^090-0000-000[124]$/.test(row[2]))) &&
          bool(row[3]) &&
          bool(row[4]),
      )
    );
  }

  function show(event) {
    ++serial;
    panel?.remove();
    panel = null;
    const api =
      event.type === "mobile.app.record.index.show" ? k.mobile.app : k.app;
    const user = k.getLoginUser();
    const matches = () =>
      event.appId === expected.app &&
      api.getId() === expected.app &&
      k.getLoginUser()?.code === expected.viewer;
    if (!matches()) return event;
    const space = api.getHeaderSpaceElement();
    if (!space) return event;
    const lang = user.language === "ja" ? "ja" : "en";
    const t = (ja, en) => (lang === "ja" ? ja : en);
    const { cards, guidance, table, button } = receptionPanel(t);
    const node = document.createElement("section");
    node.lang = lang;
    node.dataset.reception = "fixture";
    panel = node;
    const root = node.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = panelCSS;
    const content = document.createElement("main");
    content.setAttribute("aria-live", "polite");
    content.tabIndex = -1;
    root.append(style, content);
    space.append(node);
    const current = () =>
      node === panel &&
      node.isConnected &&
      matches() &&
      api.getHeaderSpaceElement() === space;
    function display({ events, desk }) {
      const left = events.filter(([, ok]) => !ok).length;
      return `<div class="line"><h1>${left ? t("このままだと、こうなります", "Here’s what could happen") : t("何も起きない、いい一日でした", "A good day with no incidents")}</h1>
        <strong>${t("あと" + left + "つ", left + " left")}</strong></div>
        <p>${left ? t("お客さまの名簿は kintone で作りました。今のうちに設定を直して、4つの事件を、起きないようにしてください。", "Your event guest list is in kintone. Adjust its settings now to prevent four incidents.") : t("だれに何を見せるかを決めることで、お客さまを守れました。", "Choosing who can see each detail helped protect your guests.")}</p>
        ${cards(events)}
        <div class="guide">${guidance()}</div>
        <div class="line"><h2>${t("受付のひなたさんに見える名簿", "What Hinata sees at reception")}</h2>
        ${button("read", t("もう一度確かめる", "Check again"))}</div>
        ${table(desk)}
        <p class="note">${t("下の一覧はあなたの名簿です。管理者なので全部見えます。だから、事件のもとに気づけません。", "The list below is your administrator view. You see everything, which can hide the cause of an incident.")}</p>
        <small>${t("サイボウズ株式会社とは関係のない、非公式の教材です。", "Unofficial learning material. Not affiliated with Cybozu, Inc.")}</small>`;
    }
    async function refresh() {
      const ticket = ++serial;
      let timer;
      content.textContent = t("確かめています…", "Checking…");
      try {
        const data = await Promise.race([
          read(),
          new Promise((_, reject) => {
            timer = setTimeout(reject, 5000);
          }),
        ]);
        if (ticket !== serial) return;
        if (!current()) return node.remove();
        if (!valid(data)) throw new Error();
        const solved = data.events.every(([, ok]) => ok);
        if (solved !== Object.hasOwn(data, "phrase") ||
            (solved && (typeof data.phrase !== "string" ||
              !/^[A-Za-z0-9_{}-]{16,132}$/.test(data.phrase))))
          throw new Error();
        revision = data.revision;
        content.innerHTML = display(data);
        if (solved) {
          const message = document.createElement("p");
          message.textContent = t("合言葉を大会画面に入力してください。", "Enter this code on the event page.");
          const code = document.createElement("code");
          code.textContent = data.phrase;
          message.append(" ", code);
          content.querySelector(".line").after(message);
        }
      } catch {
        if (ticket !== serial) return;
        if (!current()) return node.remove();
        content.innerHTML = `<h2>${t("いま確かめられませんでした", "Unable to check right now")}</h2>${button("read", t("もう一度確かめる", "Try again"), true)}`;
      } finally {
        clearTimeout(timer);
      }
    }
    root.addEventListener("click", (e) => {
      if (!current()) return node.remove();
      const action = e.target.closest("button")?.dataset.action;
      if (action === "read") {
        content.focus({ preventScroll: true });
        refresh();
      }
      if (action === "settings")
        location.assign("/k/admin/app/settings?app=42");
    });
    refresh();
    return event;
  }
  k.events.on(["app.record.index.show", "mobile.app.record.index.show"], show);
})();
