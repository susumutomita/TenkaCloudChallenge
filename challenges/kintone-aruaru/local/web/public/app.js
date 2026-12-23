import { TEXT } from "/text.js";

const FIELDS = ["お名前", "会社", "電話番号", "来場"];
const PEOPLE = ["sakura", "kenta", "hinata"];
const POLL_MS = { preparing: 1_000, practice: 2_000, kintone: 3_000 };
/** An abandoned tab must not keep asking a real tenant. */
const IDLE_MS = 10 * 60_000;

const ui = {
  language: readLanguage(),
  state: null,
  stateAt: 0,
  offline: false,
  settings: null,
  busy: false,
  focus: null,
  error: null,
};
let lastTouch = Date.now();

function readLanguage() {
  const saved = localStorage.getItem("aruaru-language");
  if (saved === "ja" || saved === "en") return saved;
  return navigator.language.startsWith("ja") ? "ja" : "en";
}
const text = () => TEXT[ui.language];
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const FIELD_LABEL = { お名前: "name", 会社: "company", 電話番号: "phone" };
const fieldName = (code) =>
  text().screen[FIELD_LABEL[code]] ?? (ui.language === "ja" ? code : `Came (${code})`);

/** Text always goes in as text, never as markup. */
function h(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (value === undefined || value === false || value === null) continue;
    if (key === "class") node.className = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key in node && typeof value === "boolean") node[key] = value;
    else node.setAttribute(key, value === true ? "" : value);
  }
  node.append(...children.flat().filter((child) => child !== null && child !== undefined));
  return node;
}

// ---- talking to the desk and to the practice server ----------------------------------------------

const post = (path) => fetch(path, { method: "POST", headers: { "X-Aruaru": "1" } });
async function practice(method, path, body) {
  const { login, password } = ui.state.login;
  const response = await fetch(`/k/v1/${path}`, {
    method,
    headers: {
      "X-Cybozu-Authorization": btoa(`${login}:${password}`),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const answer = await response.json();
  if (!response.ok) throw new Error(answer.message ?? `HTTP ${response.status}`);
  return answer;
}
async function readSettings() {
  const read = async (path) =>
    (await practice("GET", `${path}?app=${encodeURIComponent(ui.state.app)}`)).rights;
  const [app, field, liveApp, liveField] = await Promise.all(
    ["preview/app/acl.json", "preview/field/acl.json", "app/acl.json", "field/acl.json"].map(read),
  );
  return { app, field, pending: !same(app, liveApp) || !same(field, liveField) };
}
async function refresh() {
  try {
    const response = await fetch("/api/state");
    if (!response.ok) throw new Error(`state ${response.status}`);
    const before = ui.state;
    ui.state = await response.json();
    ui.stateAt = Date.now();
    const { settings } = ui;
    if (ui.state.phase === "ready" && ui.state.mode === "practice") ui.settings = await readSettings();
    const still = (state) => state && { ...state, clock: { ...state.clock, elapsed: null } };
    // Leaving an unchanged page alone keeps the focus and "Copied" where they are.
    const changed =
      ui.offline || !same(still(before), still(ui.state)) || !same(settings, ui.settings) ||
      (before?.clock?.elapsed === null) !== (ui.state.clock?.elapsed === null);
    ui.offline = false;
    if (changed) render();
  } catch {
    ui.offline = true;
    render();
  }
}
/** Run one change, then look again. One at a time: each builds on what the one before it saved. */
let queue = Promise.resolve();
function act(change, { quiet = false } = {}) {
  queue = queue.then(async () => {
    ui.busy = true;
    ui.error = null;
    if (!quiet) render();
    try {
      await change();
    } catch (error) {
      ui.error = error.message;
    }
    ui.busy = false;
    await refresh();
    render();
  });
}
/** The visitor's kintone window takes the left of the screen, so the faces on the right stay in view. */
function openKintone() {
  const { availWidth, availHeight } = screen;
  const size = `width=${Math.round(availWidth * 0.62)},height=${availHeight}`;
  window.open(ui.state.settingsUrl, "aruaru-kintone", `popup,left=0,top=0,${size}`)?.focus();
}
function start() {
  if (ui.state.mode === "kintone") openKintone();
  act(() => post("/api/begin"));
}
function startOver() {
  if (ui.state.clock?.elapsed !== null && !confirm(text().resetAsk)) return;
  ui.settings = null;
  act(() => post("/api/reset"));
}

// ---- the three people ----------------------------------------------------------------------------

const SVG = "http://www.w3.org/2000/svg";
function face(id, happy) {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", "0 0 40 40");
  svg.setAttribute("class", `face ${id}`);
  svg.setAttribute("aria-hidden", "true");
  const add = (name, attributes) => {
    const node = document.createElementNS(SVG, name);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    svg.append(node);
  };
  add("circle", { cx: 20, cy: 20, r: 19, class: "skin" });
  add("path", { d: "M2 17a18 18 0 0 1 36 0q-9-1-13-7-6 7-23 7z", class: "hair" });
  if (happy) {
    add("path", { d: "M11 21q3-4 6 0M23 21q3-4 6 0", class: "stroke" });
    add("path", { d: "M12 25q8 11 16 0z", class: "laugh" });
  } else {
    add("path", { d: "M9.5 18.8l6-2.4M30.5 18.8l-6-2.4", class: "stroke" });
    add("circle", { cx: 14, cy: 22, r: 1.8, class: "line" });
    add("circle", { cx: 26, cy: 22, r: 1.8, class: "line" });
    add("path", { d: "M14 31q6-6 12 0", class: "stroke" });
  }
  return svg;
}
function person(id) {
  const t = text();
  const feeling = ui.state.people[id];
  const happy = feeling === "fine";
  const [name, role] = t.people[id];
  return h(
    "li",
    { class: happy ? "person happy" : "person" },
    face(id, happy),
    h(
      "div",
      {},
      h("h2", {}, name, h("small", {}, role)),
      h("p", { class: "say" }, t.say[id][feeling]),
    ),
  );
}
function staffScreen() {
  const t = text().screen;
  const { opened, guests } = ui.state.screen;
  const cell = (value, className) =>
    value === null
      ? h("td", { class: "hidden" }, t.hidden)
      : h("td", { class: className }, value);
  return h(
    "section",
    { class: "screen" },
    h("h2", {}, t.heading),
    ui.state.mode === "kintone" ? h("p", { class: "help" }, t.real) : null,
    opened
      ? h(
          "table",
          {},
          h("thead", {}, h("tr", {}, [t.name, t.company, t.phone, t.remove].map((x) => h("th", { scope: "col" }, x)))),
          h(
            "tbody",
            {},
            guests.map((guest) =>
              h(
                "tr",
                {},
                cell(guest.name),
                cell(guest.company),
                cell(guest.phone, "leaking"),
                h("td", { class: guest.deletable ? "leaking" : "calm" }, guest.deletable ? t.canRemove : t.cannotRemove),
              ),
            ),
          ),
        )
      : h("p", { class: "closed" }, t.closed),
  );
}

// ---- the left side: rule, settings, result -------------------------------------------------------

function welcome() {
  const t = text();
  return h(
    "section",
    { class: "panel welcome" },
    h("p", { class: "rule" }, t.rule[0], h("em", {}, t.rule[1]), t.rule[2]),
    h("p", { class: "story" }, t.story),
    h("p", { class: "story" }, t.how),
    h(
      "button",
      { type: "button", class: "primary big", disabled: ui.busy, onclick: start },
      `▶ ${t.start[ui.state.mode]}`,
    ),
    h("p", { class: "help" }, t.startNote),
  );
}

const everyoneRow = (rows) => rows.find(({ entity }) => entity.type === "GROUP");
const changeApp = (flag, on) => {
  const rights = structuredClone(ui.settings.app);
  const row = everyoneRow(rights);
  row[flag] = on;
  // Changing or deleting a record needs viewing it.
  if (on && flag !== "recordAddable") row.recordViewable = true;
  return practice("PUT", "preview/app/acl.json", { app: ui.state.app, rights });
};
const fieldAccess = (code) => {
  const right = ui.settings.field.find((entry) => entry.code === code);
  return right ? (everyoneRow(right.entities)?.accessibility ?? "NONE") : "WRITE";
};
const changeField = (code, accessibility) => {
  const rights = structuredClone(ui.settings.field);
  let right = rights.find((entry) => entry.code === code);
  if (!right) {
    const you = { type: "USER", code: ui.state.login.login };
    right = { code, entities: [{ accessibility: "WRITE", entity: you }] };
    rights.push(right);
  }
  right.entities = [
    ...right.entities.filter(({ entity }) => entity.type !== "GROUP"),
    { accessibility, entity: { type: "GROUP", code: "everyone" } },
  ];
  return practice("PUT", "preview/field/acl.json", { app: ui.state.app, rights });
};
function check(label, checked, change) {
  return h(
    "label",
    { class: "check" },
    h("input", {
      type: "checkbox",
      "aria-label": label.full,
      checked,
      onchange: ({ target: { checked: on } }) => act(() => change(on), { quiet: true }),
    }),
    label.short,
  );
}
function practiceSettings() {
  const t = text().settings;
  const { settings } = ui;
  if (!settings) return null;
  const everyone = everyoneRow(settings.app) ?? {};
  const untouched =
    everyone.recordDeletable && fieldAccess("お名前") === "NONE" && fieldAccess("電話番号") === "NONE";
  let status = t.saved;
  if (settings.pending) status = untouched ? t.forgotten : t.pending;
  const update = () =>
    act(() => practice("POST", "preview/app/deploy.json", { apps: [{ app: ui.state.app }] }));
  return h(
    "section",
    { class: "panel settings" },
    h(
      "header",
      { class: settings.pending ? "waiting" : undefined },
      h("h2", {}, t.heading),
      h("span", {}, status),
      h(
        "button",
        { type: "button", class: "primary", "aria-label": t.update, disabled: ui.busy, onclick: update },
        ui.busy ? t.updating : t.update,
      ),
    ),
    h(
      "div",
      { class: "group" },
      h("h3", {}, t.app),
      h(
        "div",
        { class: "row" },
        h("strong", {}, t.everyone),
        h(
          "div",
          {},
          Object.entries(t.rights).map(([flag, name]) =>
            check({ full: name, short: name }, Boolean(everyone[flag]), (on) => changeApp(flag, on)),
          ),
        ),
      ),
    ),
    h(
      "div",
      { class: "group" },
      h("h3", {}, t.field, h("small", {}, t.everyone)),
      FIELDS.map((code) => {
        const access = fieldAccess(code);
        const name = fieldName(code);
        return h(
          "div",
          { class: "row" },
          h("strong", {}, name),
          h(
            "div",
            {},
            check({ full: `${name} ${t.view}`, short: t.view }, access !== "NONE", (on) =>
              changeField(code, on ? "READ" : "NONE"),
            ),
            check({ full: `${name} ${t.edit}`, short: t.edit }, access === "WRITE", (on) =>
              changeField(code, on ? "WRITE" : "READ"),
            ),
          ),
        );
      }),
    ),
    ui.error ? h("p", { class: "error", role: "alert" }, t.failed(ui.error)) : null,
    h("p", { class: "help" }, t.note),
  );
}
function tenantSettings() {
  const t = text().tenant;
  return h(
    "section",
    { class: "panel tenant" },
    h("h2", {}, t.heading),
    h("p", {}, t.body),
    h("button", { type: "button", class: "primary", onclick: openKintone }, t.open),
    h("p", { class: "help" }, t.user(ui.state.player)),
  );
}

function showTime(milliseconds) {
  const seconds = Math.floor(milliseconds / 1_000);
  return text().time(Math.floor(seconds / 60), seconds % 60);
}
function result() {
  const t = text().done;
  const { code, clock, mode } = ui.state;
  const copy = h(
    "button",
    {
      type: "button",
      class: "primary",
      onclick: async () => {
        try {
          await navigator.clipboard.writeText(code);
          copy.textContent = t.copied;
        } catch {
          // Not offered over plain HTTP from another machine, or not allowed: select it instead.
          getSelection().selectAllChildren(copy.previousElementSibling);
        }
      },
    },
    t.copy,
  );
  return h(
    "section",
    { class: "panel result" },
    h("p", { class: "rule" }, h("em", {}, t.heading), h("span", {}, t.time(showTime(clock.elapsed)))),
    h("div", { class: "code" }, h("p", {}, t.code), h("div", {}, h("code", {}, code), copy)),
    h("h3", {}, t.recap),
    h("dl", {}, t.list.flatMap(([name, body]) => [h("dt", {}, name), h("dd", {}, body)])),
    h("p", { class: "cloud" }, t.cloud[mode]),
  );
}
function waiting() {
  const t = text();
  const { phase, steps, done, failure } = ui.state;
  const failed = phase === "failed";
  return h(
    "section",
    { class: "panel waiting-room" },
    h("h2", {}, failed ? t.failedTitle : t.preparing),
    h("ol", {}, steps.map((step) => h("li", { class: done.includes(step) ? "reached" : undefined }, t.steps[step]))),
    failed
      ? [
          h("p", { class: "error" }, t.failedBody(failure)),
          h("button", { type: "button", class: "primary", disabled: ui.busy, onclick: () => act(() => post("/api/reset")) }, t.retry),
        ]
      : null,
  );
}

// ---- the whole page ------------------------------------------------------------------------------

function ready() {
  const { clock, mode } = ui.state;
  const settings = mode === "practice" ? practiceSettings : tenantSettings;
  const left = clock.finishedAt ? [result()] : clock.elapsed === null ? [welcome()] : [settings()];
  return [
    h("div", { class: "work" }, left, staffScreen()),
    h("ul", { class: "people" }, PEOPLE.map(person)),
  ];
}
function showClock() {
  const clock = ui.state?.phase === "ready" ? ui.state.clock : null;
  const node = document.getElementById("clock");
  const running = clock && !clock.finishedAt ? Date.now() - ui.stateAt : 0;
  node.textContent = clock && clock.elapsed !== null ? `⏱ ${showTime(clock.elapsed + running)}` : "";
}
/** For screen readers: what the people say, once, when it changes. */
function announce() {
  const t = text();
  if (ui.state.phase !== "ready") return;
  const lines = PEOPLE.map((id) => `${t.people[id][0]}: ${t.say[id][ui.state.people[id]]}`).join(" ");
  const live = document.getElementById("live");
  if (live.textContent !== lines) live.textContent = lines;
}
function render() {
  const t = text();
  const { state } = ui;
  // The page is rebuilt on every change, so keep the keyboard where it was.
  ui.focus = document.activeElement?.getAttribute?.("aria-label") ?? ui.focus;
  document.documentElement.lang = ui.language;
  document.title = t.title;
  document.getElementById("title").textContent = t.title;
  document.getElementById("language").textContent = t.language;
  const offline = document.getElementById("offline");
  offline.hidden = !ui.offline;
  offline.textContent = t.offline;
  if (!state) return;
  const mode = document.getElementById("mode");
  mode.textContent = t[state.mode];
  mode.className = `mode ${state.mode}`;
  const reset = document.getElementById("reset");
  reset.textContent = t.reset;
  reset.hidden = state.phase !== "ready" || state.clock.elapsed === null;
  document
    .getElementById("main")
    .replaceChildren(...[state.phase === "ready" ? ready() : waiting()].flat());
  showClock();
  announce();
  if (ui.focus && document.activeElement === document.body)
    document.querySelector(`[aria-label="${CSS.escape(ui.focus)}"]`)?.focus({ preventScroll: true });
}

document.getElementById("language").addEventListener("click", () => {
  ui.language = ui.language === "ja" ? "en" : "ja";
  localStorage.setItem("aruaru-language", ui.language);
  render();
});
document.getElementById("reset").addEventListener("click", startOver);
for (const event of ["pointerdown", "pointermove", "keydown", "focus"])
  window.addEventListener(event, () => (lastTouch = Date.now()), { passive: true });
window.addEventListener("pointerdown", () => (ui.focus = null), { capture: true });
setInterval(showClock, 500);

async function follow() {
  const idle = ui.state?.mode === "kintone" && Date.now() - lastTouch > IDLE_MS;
  if (!document.hidden && !ui.busy && !idle) await refresh();
  setTimeout(follow, POLL_MS[ui.state?.phase === "ready" ? ui.state.mode : "preparing"]);
}
render();
follow();
