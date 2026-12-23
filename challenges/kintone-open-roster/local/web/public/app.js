import { FIELD, reaction } from "/reaction.js";
import { TEXT } from "/text.js";

const FIELDS = Object.values(FIELD);
const POLL_MS = { preparing: 1_000, practice: 3_000, kintone: 5_000 };
/** An abandoned tab must not keep asking a real tenant. */
const IDLE_MS = 10 * 60_000;

const ui = {
  language: readLanguage(),
  state: null,
  offline: false,
  tab: "field",
  field: null,
  live: null,
  draft: null,
  busy: false,
  error: null,
};
let lastTouch = Date.now();

function readLanguage() {
  const saved = localStorage.getItem("open-roster-language");
  if (saved === "ja" || saved === "en") return saved;
  return navigator.language.startsWith("ja") ? "ja" : "en";
}
const text = () => TEXT[ui.language];
const fieldName = (field) => text().fields[field] ?? field;
const personName = (id) => text().viewers[id][0];
function shownValue(field, value) {
  const t = text();
  const code = /TC\{[^}]+\}/u.exec(value)?.[0];
  if (field === FIELD.memo && code && t.memoCode) return t.memoCode(code);
  return t.values[value] ?? value;
}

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

// ---- talking to the desk -----------------------------------------------------------------------

async function loadState() {
  const response = await fetch("/api/state");
  if (!response.ok) throw new Error(`state ${response.status}`);
  return response.json();
}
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
async function readSettings(side) {
  const app = encodeURIComponent(ui.state.app);
  const [fields, apps] = await Promise.all([
    practice("GET", `${side}field/acl.json?app=${app}`),
    practice("GET", `${side}app/acl.json?app=${app}`),
  ]);
  return { field: fields.rights, app: apps.rights };
}
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
const pending = () => ui.draft !== null && !same(ui.draft, ui.live);

async function refresh() {
  try {
    const state = await loadState();
    let changed = ui.offline || !same(state, ui.state);
    ui.state = state;
    ui.offline = false;
    if (state.phase === "ready" && state.mode === "practice") {
      const settings = await readSettings("");
      // Someone may also change the settings through the API: follow, unless edits are in progress.
      if (!same(settings, ui.live)) {
        if (!pending()) ui.draft = structuredClone(settings);
        ui.live = settings;
        changed = true;
      }
    }
    // Leaving an unchanged page alone keeps the menu, the focus and "Copied" where they are.
    if (changed) render();
  } catch {
    ui.offline = true;
    render();
  }
}
async function publish() {
  ui.busy = true;
  ui.error = null;
  render();
  try {
    const { app } = ui.state;
    if (!same(ui.draft.app, ui.live.app))
      await practice("PUT", "preview/app/acl.json", { app, rights: ui.draft.app });
    if (!same(ui.draft.field, ui.live.field))
      await practice("PUT", "preview/field/acl.json", { app, rights: ui.draft.field });
    await practice("POST", "preview/app/deploy.json", { apps: [{ app }] });
    ui.live = await readSettings("");
    ui.draft = structuredClone(ui.live);
  } catch (error) {
    ui.error = error.message;
  }
  ui.busy = false;
  await refresh();
}
async function reset() {
  if (!confirm(text().resetAsk)) return;
  await fetch("/api/reset", { method: "POST", headers: { "X-Open-Roster": "1" } });
  Object.assign(ui, { live: null, draft: null, field: null, tab: "field", error: null });
  await refresh();
}
function edit(change) {
  change(ui.draft);
  ui.error = null;
  render();
}

// ---- three colleagues --------------------------------------------------------------------------

const SVG = "http://www.w3.org/2000/svg";
const MOUTHS = { good: "M14 25q6 7 12 0", uneasy: "M14 28h12", stuck: "M14 30q6-7 12 0" };
function face(id, mood) {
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
  add("circle", { cx: 14, cy: 20, r: 1.8, class: "line" });
  add("circle", { cx: 26, cy: 20, r: 1.8, class: "line" });
  add("path", { d: MOUTHS[mood], class: "mouth" });
  return svg;
}
function personRow(person) {
  const t = text();
  const item = (field, className) => {
    const { visible, value } = person.fields[field];
    return visible
      ? h("span", { class: className }, shownValue(field, value))
      : h("span", { class: "hidden-item" }, t.fieldHidden(fieldName(field)));
  };
  const today = person.fields[FIELD.today];
  const memo = person.fields[FIELD.memo];
  return h(
    "li",
    { class: person.own ? "person own" : "person" },
    h(
      "div",
      { class: "who" },
      item(FIELD.name, "name"),
      person.own ? h("span", { class: "own-tag" }, t.own) : null,
      item(FIELD.today, `today today-${{ 出社: "in", 在宅: "home" }[today.value] ?? "off"}`),
    ),
    h("div", { class: "about" }, item(FIELD.team, "team"), item(FIELD.skill, "skill")),
    memo.visible
      ? h(
          "p",
          { class: "memo", title: t.memo },
          shownValue(FIELD.memo, memo.value),
          memo.editable
            ? h("span", { class: person.own ? "pen" : "pen others" }, t.canEdit)
            : null,
        )
      : h("p", { class: "memo memo-hidden" }, t.memoHidden),
  );
}
const say = (feeling) =>
  text().say[feeling.key]({ ...feeling, field: feeling.field && fieldName(feeling.field) });
function colleague(screen) {
  const t = text();
  const [name, role] = t.viewers[screen.id];
  const feeling = reaction(screen);
  const spoken = say(feeling);
  return h(
    "section",
    { class: `colleague ${feeling.mood}`, "aria-label": t.screenOf(name) },
    h(
      "header",
      {},
      face(screen.id, feeling.mood),
      h("div", {}, h("h2", {}, name, h("small", {}, role)), h("p", { class: "say" }, spoken)),
    ),
    screen.opened && screen.people.length > 0
      ? h("ul", { class: "roster" }, screen.people.map(personRow))
      : h("div", { class: "closed" }, h("strong", {}, t.closedTitle), h("p", {}, t.closedBody)),
  );
}

// ---- what to do --------------------------------------------------------------------------------

function stamp(code) {
  const t = text();
  const button = h(
    "button",
    {
      type: "button",
      class: "copy",
      onclick: async () => {
        // Browsers offer the clipboard on localhost and HTTPS only; elsewhere, select the text.
        if (navigator.clipboard) {
          await navigator.clipboard.writeText(code);
          button.textContent = t.copied;
        } else getSelection().selectAllChildren(button.previousElementSibling);
      },
    },
    t.copy,
  );
  return h(
    "div",
    { class: "stamp" },
    h("p", {}, t.stampReady),
    h("div", { class: "stamp-code" }, h("code", {}, code), button),
  );
}
function goals() {
  const t = text().goals;
  const { stamps } = ui.state;
  const item = ([name, body], code) =>
    h(
      "li",
      { class: code ? "reached" : undefined },
      h("div", {}, h("strong", {}, name), code ? stamp(code) : h("p", {}, body)),
    );
  return h(
    "section",
    { class: "panel goals" },
    h("h2", {}, t.heading),
    h(
      "ol",
      {},
      item(t.find),
      item(t.protect, stamps["protect-memos"]),
      item(t.owner, stamps["return-to-owner"]),
    ),
  );
}

// ---- settings on the practice server -----------------------------------------------------------

function targetLabel({ type, code }) {
  const t = text().settings;
  if (type === "GROUP") return [t.everyone, t.everyoneNote];
  if (type === "FIELD_ENTITY") return [t.ownerField, t.ownerNote];
  if (code === ui.state.login.login) return [t.you, t.youNote];
  const viewer = text().viewers[code];
  return viewer ? [t.user(...viewer), null] : [code, null];
}
function permissionRow({ row, order, view, change, move, remove }) {
  const t = text().settings;
  const [name, note] = targetLabel(row.entity);
  const box = (label, checked, onchange) =>
    h(
      "td",
      { class: "check" },
      h("input", {
        type: "checkbox",
        "aria-label": `${name} ${label}`,
        checked,
        disabled: !change || ui.busy,
        onchange: (event) => onchange?.(event.target.checked),
      }),
    );
  const small = (label, sign, action) =>
    h(
      "button",
      { type: "button", class: "mini", "aria-label": `${name} ${label}`, title: label, disabled: !action || ui.busy, onclick: action },
      sign,
    );
  return h(
    "tr",
    {},
    h("td", { class: "order" }, order),
    h("th", { scope: "row" }, name, note ? h("small", {}, note) : null),
    box(t.view, view !== "NONE", (on) => change(on ? "READ" : "NONE")),
    box(t.edit, view === "WRITE", (on) => change(on ? "WRITE" : "READ")),
    h(
      "td",
      { class: "tools" },
      remove
        ? [small(t.up, "↑", move?.up), small(t.down, "↓", move?.down), small(t.remove, "×", remove)]
        : null,
    ),
  );
}
function permissionTable(rows) {
  const t = text().settings;
  return h(
    "table",
    {},
    h(
      "thead",
      {},
      h("tr", {}, [t.order, t.who, t.view, t.edit, ""].map((name) => h("th", { scope: "col" }, name))),
    ),
    h("tbody", {}, rows),
  );
}
const isEveryone = ({ entity }) => entity.type === "GROUP";

function fieldSettings() {
  const t = text().settings;
  const { field } = ui;
  const rule = ui.draft.field.find((right) => right.code === field);
  const chips = h(
    "div",
    { class: "chips" },
    FIELDS.map((code) =>
      h(
        "button",
        {
          type: "button",
          "aria-pressed": String(code === field),
          onclick: () => {
            ui.field = code;
            render();
          },
        },
        fieldName(code),
        ui.draft.field.some((right) => right.code === code) ? h("i", { class: "dot" }) : null,
      ),
    ),
  );
  const parts = [h("p", { class: "help" }, t.fieldHelp), chips];
  if (!field) return parts;
  if (!rule)
    return [
      ...parts,
      h("p", { class: "empty" }, t.noRule),
      h(
        "button",
        {
          type: "button",
          class: "secondary",
          disabled: ui.busy,
          onclick: () =>
            edit((draft) =>
              draft.field.push({
                code: field,
                entities: [
                  { accessibility: "WRITE", entity: { type: "GROUP", code: "everyone" }, includeSubs: false },
                ],
              }),
            ),
        },
        t.addRule,
      ),
    ];
  const editRule = (change) =>
    edit((draft) => change(draft.field.find((right) => right.code === field).entities));
  const swap = (from, to) => () =>
    editRule((rows) => {
      [rows[from], rows[to]] = [rows[to], rows[from]];
    });
  const last = rule.entities.filter((row) => !isEveryone(row)).length - 1;
  const rows = rule.entities.map((row, index) =>
    permissionRow({
      row,
      order: isEveryone(row) ? "–" : String(index + 1),
      view: row.accessibility,
      change: (accessibility) =>
        editRule((entries) => {
          entries[index].accessibility = accessibility;
        }),
      ...(isEveryone(row)
        ? {}
        : {
            move: {
              up: index > 0 ? swap(index, index - 1) : undefined,
              down: index < last ? swap(index, index + 1) : undefined,
            },
            remove: () => editRule((entries) => entries.splice(index, 1)),
          }),
    }),
  );
  const candidates = [
    ...["haruka", "kenta", "misaki"].map((code) => ({ type: "USER", code })),
    { type: "FIELD_ENTITY", code: FIELD.owner },
  ].filter(
    ({ type, code }) => !rule.entities.some((r) => r.entity.type === type && r.entity.code === code),
  );
  const add = h(
    "select",
    {
      "aria-label": t.add,
      disabled: ui.busy || candidates.length === 0,
      onchange: (event) => {
        const entity = candidates[Number(event.target.value)];
        editRule((entries) =>
          entries.splice(last + 1, 0, { accessibility: "READ", entity, includeSubs: false }),
        );
      },
    },
    h("option", { value: "" }, t.add),
    candidates.map((entity, index) => h("option", { value: index }, targetLabel(entity)[0])),
  );
  return [
    ...parts,
    permissionTable(rows),
    h(
      "div",
      { class: "row-tools" },
      add,
      h(
        "button",
        {
          type: "button",
          class: "quiet",
          disabled: ui.busy,
          onclick: () =>
            edit((draft) => {
              draft.field = draft.field.filter((right) => right.code !== field);
            }),
        },
        t.removeRule,
      ),
    ),
    h("p", { class: "help" }, t.priority),
  ];
}
function appSettings() {
  const rows = ui.draft.app
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => isEveryone(row) || row.entity.code === ui.state.login.login)
    .map(({ row, index }, position) => {
      let view = "NONE";
      if (row.recordViewable) view = row.recordEditable ? "WRITE" : "READ";
      return permissionRow({
        row,
        order: isEveryone(row) ? "–" : String(position + 1),
        view,
        change: isEveryone(row)
          ? (access) =>
              edit((draft) => {
                draft.app[index].recordViewable = access !== "NONE";
                draft.app[index].recordEditable = access === "WRITE";
              })
          : undefined,
      });
    });
  return [h("p", { class: "help" }, text().settings.appHelp), permissionTable(rows)];
}
function practiceSettings() {
  const t = text().settings;
  const tab = (id) =>
    h(
      "button",
      {
        type: "button",
        "aria-pressed": String(ui.tab === id),
        onclick: () => {
          ui.tab = id;
          render();
        },
      },
      t[id],
    );
  const changed = pending();
  return h(
    "section",
    { class: "panel settings" },
    h("h2", {}, t.heading),
    h("div", { class: "tabs" }, tab("app"), tab("field")),
    ui.draft ? (ui.tab === "app" ? appSettings() : fieldSettings()) : null,
    ui.error ? h("p", { class: "error", role: "alert" }, t.failed(ui.error)) : null,
    h(
      "div",
      { class: changed ? "publish waiting" : "publish" },
      h("span", {}, changed ? t.pending : t.saved),
      changed
        ? h(
            "button",
            {
              type: "button",
              class: "quiet",
              disabled: ui.busy,
              onclick: () => edit(() => (ui.draft = structuredClone(ui.live))),
            },
            t.discard,
          )
        : null,
      h(
        "button",
        { type: "button", class: "primary", disabled: !changed || ui.busy, onclick: publish },
        ui.busy ? t.publishing : t.publish,
      ),
    ),
  );
}
function tenantSettings() {
  const t = text().tenant;
  const link = (href, label, className) =>
    h("a", { href, target: "_blank", rel: "noopener noreferrer", class: className }, label);
  return h(
    "section",
    { class: "panel settings" },
    h("h2", {}, t.heading),
    h("p", { class: "help" }, t.body),
    h("ol", { class: "tenant-steps" }, t.steps.map((step) => h("li", {}, step))),
    h(
      "div",
      { class: "tenant-links" },
      link(ui.state.settingsUrl, t.openSettings, "primary"),
      link(ui.state.appUrl, t.open, "secondary"),
    ),
    h("p", { class: "help" }, t.login(ui.state.player)),
    h("button", { type: "button", class: "quiet", onclick: refresh }, t.refresh),
  );
}

// ---- the whole page ----------------------------------------------------------------------------

function waiting() {
  const t = text();
  const { phase, steps, done, failure } = ui.state;
  return h(
    "section",
    { class: "panel waiting-room" },
    h("h2", {}, phase === "failed" ? t.failedTitle : t.preparing),
    h(
      "ol",
      {},
      steps.map((step) => h("li", { class: done.includes(step) ? "reached" : undefined }, t.steps[step])),
    ),
    phase === "failed" ? h("p", { class: "error" }, t.failedBody(failure)) : null,
  );
}
function ready() {
  const t = text();
  const { screens, stamps, mode } = ui.state;
  return [
    h("div", { class: "side" }, goals(), mode === "practice" ? practiceSettings() : tenantSettings()),
    h(
      "div",
      { class: "stage" },
      stamps["return-to-owner"]
        ? h("div", { class: "done", role: "status" }, h("strong", {}, t.done), h("p", {}, t.doneBody))
        : h("p", { class: "lead" }, t.lead),
      h("div", { class: "colleagues" }, screens.map(colleague)),
    ),
  ];
}
/** For screen readers: what the colleagues say, once, when it changes. */
function announce() {
  const { state } = ui;
  if (state.phase !== "ready") return;
  const lines = state.screens.map((screen) => `${personName(screen.id)}: ${say(reaction(screen))}`);
  const live = document.getElementById("live");
  if (live.textContent !== lines.join(" ")) live.textContent = lines.join(" ");
}
function focusKey() {
  const label = document.activeElement?.getAttribute?.("aria-label");
  return label ? `[aria-label="${CSS.escape(label)}"]` : null;
}
function render() {
  const t = text();
  const { state } = ui;
  const focused = focusKey();
  const scroll = document.querySelector(".side")?.scrollTop;
  document.documentElement.lang = ui.language;
  document.title = t.title;
  document.getElementById("title").textContent = t.title;
  document.getElementById("language").textContent = t.language;
  const offline = document.getElementById("offline");
  offline.hidden = !ui.offline;
  offline.textContent = t.offline;
  if (!state) return;
  const mode = document.getElementById("mode");
  mode.textContent = state.mode === "practice" ? t.practice : t.kintone;
  mode.className = `mode ${state.mode}`;
  const resetButton = document.getElementById("reset");
  resetButton.textContent = t.reset;
  resetButton.hidden = state.mode !== "practice" || state.phase !== "ready";
  document
    .getElementById("main")
    .replaceChildren(...[state.phase === "ready" ? ready() : waiting()].flat());
  announce();
  if (focused) document.querySelector(focused)?.focus({ preventScroll: true });
  if (scroll) document.querySelector(".side").scrollTop = scroll;
}

document.getElementById("language").addEventListener("click", () => {
  ui.language = ui.language === "ja" ? "en" : "ja";
  localStorage.setItem("open-roster-language", ui.language);
  render();
});
document.getElementById("reset").addEventListener("click", reset);
for (const event of ["pointerdown", "pointermove", "keydown", "focus"])
  window.addEventListener(event, () => (lastTouch = Date.now()), { passive: true });

async function follow() {
  const watching = !document.hidden && !ui.busy && document.activeElement?.tagName !== "SELECT";
  const idle = ui.state?.mode === "kintone" && Date.now() - lastTouch > IDLE_MS;
  if (watching && !idle) await refresh();
  const pace = ui.state?.phase === "ready" ? ui.state.mode : "preparing";
  setTimeout(follow, POLL_MS[pace]);
}
render();
follow();
