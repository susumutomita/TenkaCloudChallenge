function receptionPanel(t) {
  const face = (id, ok) =>
    `<svg viewBox="0 0 40 40" class="${id}" aria-hidden="true"><circle cx="20" cy="20" r="19" class="skin"/><path class="hair" d="M2 17a18 18 0 0 1 36 0q-9-1-13-7-6 7-23 7z"/>${ok ? '<path class="st" d="M11 21q3-4 6 0M23 21q3-4 6 0"/><path class="la" d="M12 25q8 11 16 0z"/>' : '<path class="st" d="M9.5 18.8l6-2.4M30.5 18.8l-6-2.4M14 31q6-6 12 0"/><circle class="dot" cx="14" cy="22" r="1.8"/><circle class="dot" cx="26" cy="22" r="1.8"/>'}</svg>`;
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
        t(
          "午後の受付も順調でした。",
          "The desk was ready for afternoon guests.",
        ),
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
  return { button, cards, table, guidance };
}
