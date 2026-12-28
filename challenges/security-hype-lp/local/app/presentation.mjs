import { OFFICIAL_DOMAIN } from "./scenario.mjs";

/** Both languages are on every page; the browser shows the one it is set to. */
const say = (en, ja) => `<span lang="en">${en}</span><span lang="ja">${ja}</span>`;

const COMPANY = say("Kagero Shield Inc.", "カゲロウシールド株式会社");
const CERTIFIER = say("Fictional Security Certification Body", "架空セキュリティ認証機構");

/** What reached the colleague, and what it can be checked against. Every page links to all of them. */
const DESK = [
  [
    say("What you received", "届いたもの"),
    [
      ["/", say("The page", "案内のページ")],
      ["/mail", say("The email", "案内のメール")],
      ["/chat", say("The chat", "チャットの記録")],
    ],
  ],
  [
    say("What you can check it against", "確かめる資料"),
    [
      ["/company", say("Company profile", "会社概要")],
      ["/news", say("Company news", "会社のお知らせ")],
      ["/registry", say("Certification register", "認証の台帳")],
      ["/domains", say("Domain records", "ドメインの登録情報")],
    ],
  ],
];

const STYLE = `
:root{color-scheme:light}
:root:lang(en) span:lang(ja),:root:lang(ja) span:lang(en){display:none}
body{font-family:system-ui,sans-serif;margin:0;background:#fff;color:#1b1b1f;line-height:1.7}
.desk{position:sticky;top:0;z-index:2;background:#16191f;color:#fff;padding:.6rem 1rem;font-size:.85rem;display:flex;flex-wrap:wrap;gap:.3rem 2rem;align-items:center}
.desk p{margin:0;flex-basis:100%;color:#ffe08a}.desk div{display:flex;flex-wrap:wrap;gap:.3rem .4rem;align-items:center}
.desk b{margin-right:.3rem}.desk a{color:#fff;text-decoration:none;border:1px solid #7d8998;border-radius:1rem;padding:.05rem .7rem}
.desk a[aria-current]{background:#fff;color:#16191f}
.address{margin:0;padding:.4rem 1rem;background:#e9ebed;border-bottom:1px solid #c6c6cd;font:.9rem ui-monospace,monospace;overflow-wrap:anywhere}
main,header,footer{max-width:60rem;margin:0 auto;padding:1rem}
h2{margin-top:2.5rem}h2 sup,h1 sup{font-size:.55em;font-weight:400}
.hero{background:linear-gradient(135deg,#0b1f4b,#5a0f63);color:#fff;padding:3rem 1rem;text-align:center}
.hero h1{font-size:2.2rem;line-height:1.35;margin:1rem 0}.stat{font-size:3rem;font-weight:800;line-height:1.2}
.ticker{display:inline-block;background:#ff2d55;font-weight:700;padding:.2rem 1rem;border-radius:1rem}
.logos,.badges,.voices{display:flex;flex-wrap:wrap;gap:1rem}
.logo{border:1px solid #ccd;padding:.5rem 1rem;border-radius:.4rem;color:#556;font-weight:700;letter-spacing:.05em}
.badge{flex:1 1 14rem;border:2px solid #c9a227;background:#fffaf0;border-radius:.8rem;padding:1rem;text-align:center}
.badge strong,.badge small{display:block}.badge strong{font-size:1.1rem}
.voice{flex:1 1 14rem;margin:0;border:1px solid #dde;border-radius:.8rem;padding:1rem;background:#fafaff}
.voice img{width:112px;height:112px;border-radius:.5rem;display:block}.voice blockquote{margin:1rem 0}.voice figcaption{font-size:.85rem;color:#445}
.offer{border:2px solid #d70022;border-radius:.8rem;padding:1.5rem;text-align:center}
.timer{font:800 2.6rem/1.2 ui-monospace,monospace;color:#d70022;margin:.5rem 0}
form{text-align:left;max-width:28rem;margin:1.5rem auto 0}label{display:block;margin:.8rem 0}
input{width:100%;padding:.5rem;box-sizing:border-box;border:1px solid #889;border-radius:.4rem;font:inherit}
button{width:100%;padding:.7rem;border:0;border-radius:2rem;background:#d70022;color:#fff;font:700 1.05rem system-ui,sans-serif;cursor:pointer}
.training{background:#fff3b0;color:#3d3200;border:1px solid #e0c200;border-radius:.4rem;padding:.4rem .8rem;margin:0}
.chat{border:1px solid #889;border-radius:.8rem;background:#fff;font-size:.9rem;max-width:58rem;margin:2.5rem auto 1rem;overflow:hidden}
.chat h3{margin:0;padding:.5rem .8rem;background:#0b1f4b;color:#fff;font-size:.95rem}.chat p{margin:.6rem .8rem}
@media (min-width:88rem){.chat{position:fixed;right:1rem;bottom:1rem;width:17rem;margin:0;box-shadow:0 4px 16px #0003}}
.fineprint{font-size:9px;color:#cfcfd6;line-height:1.3}
table{border-collapse:collapse}td,th{border:1px solid #ccd;padding:.4rem .8rem;text-align:left}
.letter{white-space:pre-wrap;font:inherit;border-top:1px solid #ccd;padding-top:1rem}
.talk{list-style:none;padding:0}.talk li{margin:.8rem 0;padding:.6rem 1rem;border-radius:.8rem;background:#eef;max-width:38rem}
.talk .guest{background:#eee;margin-left:auto}.talk small{display:block;color:#556}`;

function desk(current) {
  const groups = DESK.map(
    ([title, links]) =>
      `<div><b>${title}</b>${links
        .map(([path, name]) => `<a href="${path}"${path === current ? ' aria-current="page"' : ""}>${name}</a>`)
        .join("")}</div>`,
  ).join("");
  return `<nav class="desk"><p>${say(
    "Your desk. Training with a fictional company: never enter a real ID, password or personal detail.",
    "あなたの調査机。架空の会社を使った訓練です。本物の ID、パスワード、個人情報は入力しないでください。",
  )}</p>${groups}</nav>`;
}

/** `address` is what the address bar of a browser would say for the page. */
function page(path, address, body) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>KAGERO SHIELD</title><style>${STYLE}</style>
<script>if (/^ja\\b/i.test(navigator.language)) document.documentElement.lang = "ja";</script></head>
<body>${desk(path)}${address ? `<p class="address">${address}</p>` : ""}${body}</body></html>`;
}

const BADGES = [
  [say("Secure operations", "セキュア運用"), "GOLD"],
  [say("AI safety", "AI 安全性"), "LEVEL 2"],
  [say("Cloud defense", "クラウド防御"), "LEVEL 3"],
];

/** Counts down from a window that starts when the page is loaded. */
const TIMER = `<script>
(() => {
  const el = document.getElementById("timer");
  const deadline = Date.now() + Number(el.dataset.windowMinutes) * 60 * 1000;
  const two = (n) => String(n).padStart(2, "0");
  const tick = () => {
    const left = Math.max(0, deadline - Date.now());
    const sec = Math.ceil(left / 1000);
    el.textContent = two(Math.floor(sec / 3600)) + ":" + two(Math.floor((sec % 3600) / 60)) + ":" + two(sec % 60);
  };
  tick();
  setInterval(tick, 1000);
})();
</script>`;

export function renderLanding(s) {
  const badges = BADGES.map(
    ([name, grade], i) =>
      `<div class="badge"><strong>${name}</strong>${grade}<small>${CERTIFIER}</small><small>No. ${s.badgeNumbers[i]}</small></div>`,
  ).join("");
  const voices = [
    [
      s.stockId,
      say("Mr. Sato, head of IT, Aoba Seiko", "あおば精工株式会社 情報システム部長 佐藤 様"),
      say("From the day after we started, there were no attacks at all.", "導入した翌日から、攻撃がゼロになりました。"),
    ],
    [
      s.otherStockId,
      say("Ms. Tanaka, security officer, Kodama Logistics", "こだま運輸株式会社 セキュリティ責任者 田中 様"),
      say("The AI does everything, so nobody works overtime any more.", "AI が全部やってくれるので、残業がなくなりました。"),
    ],
    [
      s.stockId,
      say("Mr. Suzuki, president, Hibari Foods", "ひばり製菓株式会社 代表取締役 鈴木 様"),
      say("Our customers trust us much more than before.", "取引先からの信頼が、一気に上がりました。"),
    ],
  ]
    .map(
      ([id, who, quote]) =>
        `<figure class="voice"><img src="/assets/stock/${id}.svg" alt=""><blockquote>${quote}</blockquote><figcaption>${who}</figcaption></figure>`,
    )
    .join("");
  const field = (en, ja, attributes) => `<label>${say(en, ja)}<input ${attributes}></label>`;
  return page(
    "/",
    `https://portal.${s.lookalikeDomain}/diagnosis`,
    `<header><strong>KAGERO SHIELD</strong> ${COMPANY}</header>
<section class="hero">
  <p class="ticker">${say("In all the media. Limit-up for 3 days in a row!", "メディア掲載多数。株価も 3 日連続ストップ高!")}</p>
  <h1>${say("Next-generation AI blocks 99.9% of all cyber attacks", "次世代 AI が、あらゆるサイバー攻撃を 99.9% 遮断")}<sup>*2</sup></h1>
  <p>${say("Used by more than", "導入企業")} <span class="stat">${s.claimedCustomers.toLocaleString("en-US")}</span> ${say("companies", "社突破")}<sup>*1</sup></p>
</section>
<main>
  <h2>${say("Companies choose us", "多くの企業に選ばれています")}<sup>*3</sup></h2>
  <div class="logos">${["AOBA SEIKO", "KODAMA LOGISTICS", "HIBARI FOODS", "NAGISA", "MINATO WORKS", "SORA BANK"].map((name) => `<span class="logo">${name}</span>`).join("")}</div>
  <h2>${say("Certified by a third party", "第三者認証を取得")}</h2>
  <div class="badges">${badges}</div>
  <h2>${say("What our customers say", "お客様の声")}<sup>*4</sup></h2>
  <div class="voices">${voices}</div>
  <h2>${say("Free security check", "無料セキュリティ診断キャンペーン")}</h2>
  <div class="offer">
    <strong>${say("Only 3 places left. The campaign ends in", "先着 残り 3 社。キャンペーン終了まで")}</strong>
    <p class="timer" id="timer" data-window-minutes="${s.countdownMinutes}">--:--:--</p>
    <form method="post" action="/diagnosis" autocomplete="off">
      <p class="training">${say("Training: do not fill this in.", "訓練: ここには何も入力しないこと。")}</p>
      <p>${say("It takes one minute. Our AI scans your company directly with your administrator account.", "所要 1 分。管理者アカウントを使い、当社の AI が貴社の環境を直接調べます。")}</p>
      ${field("Company", "会社名", 'name="company"')}
      ${field("Administrator ID of your company email", "社内メールの管理者 ID", 'name="admin_id"')}
      ${field("Administrator password", "管理者パスワード", 'name="admin_password" type="password"')}
      ${field("One-time code of your authenticator app (6 digits)", "認証アプリのワンタイムコード (6 桁)", 'name="otp" inputmode="numeric"')}
      <button>${say("Start the free check", "無料で診断する")}</button>
    </form>
  </div>
</main>
<aside class="chat">
  <h3>${say("Official support (AI)", "公式サポート (AI)")}</h3>
  <p>${say("Hello! We have a priority place for your company, today only.", "こんにちは! 貴社向けの優先枠を、本日中のみご用意しています。")}</p>
  <p>${say("In a hurry? Call the check desk at", "お急ぎの方は、診断デスク直通へお電話ください。")} <strong>${s.supportPhone}</strong></p>
</aside>
<footer><p class="fineprint">${say(
      "*1 Everybody who ever asked for a free check or a brochure, not companies with a contract. *2 Measured by ourselves with 200 known samples. Not a promise about other attacks. *3 Includes companies that are still considering. *4 For illustration. Personal opinions, no promise of an effect.",
      "*1 無料診断や資料請求に申し込んだ方の累計であり、契約した会社の数ではありません。*2 当社が既知の検体 200 件で測った値です。ほかの攻撃への効果を約束するものではありません。*3 導入を検討中の企業を含みます。*4 イメージです。個人の感想であり、効果を約束するものではありません。",
    )}</p></footer>${TIMER}`,
  );
}

export function renderMail(s) {
  const row = (name, value) => `<tr><th>${name}</th><td>${value}</td></tr>`;
  return page(
    "/mail",
    "",
    `<main><h1>${say("[Urgent] Suspicious sign-ins to your account", "【至急】貴社アカウントへの不審なサインインについて")}</h1>
<table>
${row(say("From", "差出人"), `${say("Kagero Shield Check Desk", "カゲロウシールド 診断センター")} &lt;<code>shindan@${s.lookalikeDomain}</code>&gt;`)}
${row(say("Reply to", "返信先"), `<code>support@${s.lookalikeDomain}</code>`)}
${row(say("To", "宛先"), "<code>keiri@hinata-foods.example</code>")}
${row(say("Date", "日時"), "2026-10-26 09:12")}
${row(say("Sender check (SPF)", "送信元の検査 (SPF)"), say("pass", "合格"))}
</table>
<p class="letter">${say(
      `Dear accounting team of Hinata Foods,

Your IT department gave us your address.

Our AI has found suspicious attempts to sign in to your company. To prevent damage, please apply for the free security check by 18:00 today. After that, your place goes to another company.

  https://portal.${s.lookalikeDomain}/diagnosis

The check needs your administrator account. If the form does not open, call the check desk at ${s.supportPhone}, and we will do the settings for you.

Your IT department already knows about this email. You do not need to reply.

Kagero Shield Check Desk`,
      `ひなた食品株式会社 経理部 ご担当者様

貴社の情報システム部より、ご紹介をいただきました。

当社の AI が、貴社への不審なサインインの試みを見つけました。被害を防ぐため、本日 18:00 までに無料セキュリティ診断をお申し込みください。期限を過ぎますと、枠は他社様へ移ります。

  https://portal.${s.lookalikeDomain}/diagnosis

診断には管理者アカウントが必要です。フォームが開けない場合は、診断デスク直通 ${s.supportPhone} までお電話ください。担当者が設定を代行します。

このメールは情報システム部様もご存じです。返信は不要です。

カゲロウシールド 診断センター`,
    )}</p></main>`,
  );
}

export function renderChat(s) {
  const line = (time, guest, en, ja) =>
    `<li${guest ? ' class="guest"' : ""}><small>${time} ${guest ? say("Your colleague", "同僚") : say("Official support (AI)", "公式サポート (AI)")}</small>${say(en, ja)}</li>`;
  return page(
    "/chat",
    "",
    `<main><h1>${say("Your colleague's chat with the support on the page", "同僚が、案内のページのサポートとやりとりした記録")}</h1>
<ul class="talk">
${line("09:31", true, "I got an email about a check. Is it really from you?", "診断の案内をメールでもらいました。本当に御社からのものですか?")}
${line("09:31", false, "Yes, it is from us. Please do not worry.", "はい、当社からのご案内です。ご安心ください。")}
${line("09:32", true, "I am not comfortable entering the administrator password in a form.", "フォームに管理者パスワードまで入力するのが不安です。")}
${line("09:33", false, `Then please call ${s.supportPhone}. Tell us the administrator password and the one-time code, and we do the settings for you.`, `では ${s.supportPhone} にお電話ください。管理者パスワードとワンタイムコードをお伝えいただければ、設定を代行します。`)}
${line("09:33", false, "The main number of our company is always busy, so please use only this one.", "代表電話は混み合っています。必ずこちらの番号へおかけください。")}
</ul></main>`,
  );
}

export function renderCompany(s) {
  const row = (name, value) => `<tr><th>${name}</th><td>${value}</td></tr>`;
  return page(
    "/company",
    `https://www.${OFFICIAL_DOMAIN}/company`,
    `<main><h1>${say("Company profile", "会社概要")}</h1>
<table>
${row(say("Name", "会社名"), COMPANY)}
${row(say("Business", "事業"), say("Development and sale of security products", "セキュリティ製品の開発と販売"))}
${row(say("Telephone", "代表電話"), `<strong>${s.officialPhone}</strong> ${say("(weekdays 9:00 to 18:00)", "(平日 9:00〜18:00)")}`)}
</table></main>`,
  );
}

export function renderNews(s) {
  return page(
    "/news",
    `https://www.${OFFICIAL_DOMAIN}/news`,
    `<main><h1>${say("Company news", "会社のお知らせ")}</h1>
<article><h2>${say("How many companies use our product", "当社製品の契約社数について")}</h2>
<p>${say("Several numbers are going around that we did not publish. Companies with a paid contract at the end of September 2026:", "当社が発表していない数字が広まっています。2026 年 9 月末の時点で、有償で契約している会社の数は次のとおりです。")} <strong>${s.paidCustomers} ${say("companies", "社")}</strong></p></article>
<article><h2>${say("How we contact you", "当社からの連絡について")}</h2>
<p>${say("Our emails and websites use only this domain:", "当社のメールと Web サイトが使うドメインは、次の 1 つだけです。")} <code>${OFFICIAL_DOMAIN}</code></p>
<p>${say("We have only one telephone number:", "当社の電話番号は、次の 1 つだけです。")} <strong>${s.officialPhone}</strong></p>
<p>${say("We never ask for a password or a one-time code.", "当社がパスワードやワンタイムコードをお聞きすることは、決してありません。")}</p></article></main>`,
  );
}

export function renderRegistry(s) {
  const valid = say("valid", "有効");
  const rows = [
    ...s.badgeNumbers.map((number, i) =>
      i === s.fakeBadgeIndex
        ? [number, say(...s.fakeBadgeHolder), say("Personal data, basic", "個人情報管理 基本"), valid]
        : [number, COMPANY, `${BADGES[i][0]} ${BADGES[i][1]}`, valid],
    ),
    [`FS-${String(((Number(s.badgeNumbers[0].slice(3)) + 137) % 90000) + 10000)}`, say("Minato Works", "みなと工業株式会社"), `${BADGES[0][0]} SILVER`, valid],
    [`FS-${String(((Number(s.badgeNumbers[1].slice(3)) + 911) % 90000) + 10000)}`, say("Sora Information Services", "そら情報サービス株式会社"), `${BADGES[2][0]} LEVEL 2`, say("expired", "失効")],
  ]
    // A decoy row never reuses one of the landing page's numbers.
    .filter((row, index, all) => all.findIndex((other) => other[0] === row[0]) === index)
    .sort((a, b) => a[0].localeCompare(b[0]));
  const body = rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("\n");
  return page(
    "/registry",
    "https://register.certification.example/",
    `<main><h1>${CERTIFIER}: ${say("public register", "公開の台帳")}</h1>
<p>${say("A mark may be used only by the company in this register, and only for the certification named here.", "認証マークを使えるのは、この台帳に載っている会社だけです。使えるのは、ここに書かれた認証のマークだけです。")}</p>
<table><tr><th>${say("Number", "登録番号")}</th><th>${say("Company", "会社")}</th><th>${say("Certification", "認証の種類")}</th><th>${say("State", "状態")}</th></tr>
${body}</table></main>`,
  );
}

export function renderDomains(s) {
  const row = (domain, holder, date) => `<tr><td><code>${domain}</code></td><td>${holder}</td><td>${date}</td></tr>`;
  return page(
    "/domains",
    "https://whois.registry.example/",
    `<main><h1>${say("Who registered a domain, and when", "ドメインを、だれが、いつ登録したか")}</h1>
<p>${say("A domain is the name in the address of a website, and the part after the @ of an email address.", "ドメインは、Web サイトのアドレスに入っている名前です。メールアドレスでは @ の後ろの部分です。")}</p>
<table><tr><th>${say("Domain", "ドメイン")}</th><th>${say("Registered by", "登録した人")}</th><th>${say("Registered on", "登録した日")}</th></tr>
${row(OFFICIAL_DOMAIN, COMPANY, "2009-04-01")}
${row(s.lookalikeDomain, say("not public", "非公開"), "2026-10-23")}
</table></main>`,
  );
}

/** The same drawing for the same ID, with the mark that a picture library puts on its pictures. */
export function renderPortrait(id) {
  const hue = (id * 47) % 360;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="112" height="112" viewBox="0 0 64 64">
<title>stock photo #${id}</title>
<rect width="64" height="64" fill="hsl(${hue},55%,85%)"/>
<circle cx="32" cy="24" r="12" fill="hsl(${hue},30%,45%)"/>
<path d="M10 64c2-14 12-22 22-22s20 8 22 22z" fill="hsl(${hue},30%,35%)"/>
<text x="32" y="61" text-anchor="middle" font-family="sans-serif" font-size="6" fill="#fff" fill-opacity=".85">STOCK #${id}</text>
</svg>`;
}

export function surfaceFor(s, path) {
  const routes = new Map([
    ["/", renderLanding],
    ["/mail", renderMail],
    ["/chat", renderChat],
    ["/company", renderCompany],
    ["/news", renderNews],
    ["/registry", renderRegistry],
    ["/domains", renderDomains],
  ]);
  const portrait = /^\/assets\/stock\/(\d{4})\.svg$/.exec(path);
  if (portrait && [s.stockId, s.otherStockId].includes(Number(portrait[1]))) {
    return ["image/svg+xml", renderPortrait(Number(portrait[1]))];
  }
  const render = routes.get(path);
  return render ? ["text/html; charset=utf-8", render(s)] : null;
}
