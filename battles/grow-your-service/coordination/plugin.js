// Written by `make build`. Do not edit.
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// battles/grow-your-service/coordination/grow-your-service.ts
var grow_your_service_exports = {};
__export(grow_your_service_exports, {
  default: () => grow_your_service_default
});
module.exports = __toCommonJS(grow_your_service_exports);

// runtimes/battle/coordination-plugin-sdk.js
var defineCoordinationPlugin = (plugin) => plugin;

// battles/grow-your-service/game/src/rules.ts
var MONTHS = 12;
var WAVES = 5;
var FIRST_WAVE = 3;
var FAILURE_MONTHS = [4, 11];
var ranges = {
  calm: [[0, 0]],
  tv: [
    [2, 3],
    [3, 4],
    [4, 5]
  ],
  sale: [
    [1, 2],
    [2, 3]
  ],
  bot: [
    [2, 4],
    [4, 6]
  ]
};
var traffic = {
  photo: [6, 3, 1],
  news: [2, 7, 1],
  ticket: [1, 4, 5],
  sale: [1, 3, 6]
};
var services = ["photo", "news", "ticket"];
var parts = ["cache", "cdn", "queue", "waf", "standby"];
var works = ["server2", "server3", "session", "auto", "db2", "db3", ...parts];
function initialCompany() {
  return { money: 500, regulars: 100, server: "server1", db: "db1", session: "none", parts: [] };
}
var limits = {
  server1: 2e3,
  server2: 1e4,
  server3: 5e4,
  auto: Infinity,
  db1: 2e3,
  db2: 1e4,
  db3: 5e4
};
var floor = Math.floor;
var value = (c) => c.money + c.regulars * 3;
var points = (best) => floor(best / 100);
function cost(c, work) {
  const migration = floor(c.regulars * 20 / 100);
  return {
    server2: 100,
    server3: 500,
    session: 100 + floor(c.regulars * 30 / 100),
    auto: 200,
    db2: 100 + migration,
    db3: 500 + migration,
    cache: 100,
    cdn: 80,
    queue: 150,
    waf: 150,
    standby: 100
  }[work];
}
var monthly = {
  server1: 10,
  server2: 80,
  server3: 400,
  session: 0,
  auto: 150,
  db1: 10,
  db2: 100,
  db3: 500,
  cache: 120,
  cdn: 100,
  queue: 120,
  waf: 150
};
function upkeep(c, item, serverLoad = 0, percent = 0) {
  if (item === "standby") return monthly[c.db];
  if (item === "auto") return monthly.auto + floor(serverLoad * percent / 1e4);
  return monthly[item];
}
function available(c) {
  if (c.session === "building") return [];
  return works.filter((w) => {
    switch (w) {
      case "server2":
        return c.server === "server1";
      case "server3":
        return c.server === "server2";
      case "db2":
        return c.db === "db1";
      case "db3":
        return c.db === "db2";
      case "session":
        return c.session === "none";
      case "auto":
        return c.session === "ready" && c.server !== "auto";
      default:
        return !c.parts.includes(w);
    }
  });
}
function build(c, { work, stop }) {
  const next = { ...c, parts: c.parts.filter((p) => !stop.includes(p)) };
  if (c.session === "building") next.session = "ready";
  switch (work) {
    case null:
      break;
    case "server2":
    case "server3":
    case "auto":
      next.server = work;
      break;
    case "db2":
    case "db3":
      next.db = work;
      break;
    case "session":
      next.session = "building";
      break;
    default:
      next.parts.push(work);
  }
  return next;
}
var throughput = (load, limit) => load === 0 ? 100 : Math.min(100, floor(limit * 100 / load));
function advance(c, service, plan, wave) {
  const next = build(c, plan);
  const has = (part) => next.parts.includes(part);
  const { kind, strength, failure } = wave;
  const admitted = (people) => has("waf") ? floor(people * 95 / 100) : people;
  const regulars = admitted(c.regulars);
  const visitors = kind === "tv" || kind === "sale" ? admitted(c.regulars * strength) : 0;
  const bots = kind === "bot" ? floor(c.regulars * strength * 10 / (has("waf") ? 10 : 1)) : 0;
  const [image, read, write] = traffic[service];
  const [vImage, vRead, vWrite] = traffic[kind === "sale" ? "sale" : service];
  const images = regulars * image + visitors * vImage;
  const reads = regulars * read + visitors * vRead;
  const server = floor(images / (has("cdn") ? 10 : 1)) + reads + regulars * write + visitors * vWrite + bots;
  const db = floor(reads / (has("cache") ? 5 : 1)) + regulars * write + floor(visitors * vWrite / (has("queue") ? 5 : 1)) + bots;
  const serverRate = throughput(server, limits[next.server]);
  const dbRate = throughput(db, limits[next.db]);
  const outage = failure === "server" && next.server !== "auto" || failure === "db" && !has("standby");
  const capacity = Math.min(serverRate, dbRate);
  const percent = outage ? Math.min(50, capacity) : capacity;
  const reason = percent < capacity ? "failure" : percent === 100 ? null : serverRate <= dbRate ? "server" : "db";
  const served = floor(regulars * percent / 100);
  const guests = floor(visitors * percent / 100);
  const revenue = served + (kind === "sale" ? guests : 0);
  const maintenance = upkeep(next, next.server, server, percent) + upkeep(next, next.db) + next.parts.reduce((sum, p) => sum + upkeep(next, p), 0);
  const expense = plan.work ? cost(c, plan.work) : 0;
  next.money = c.money - expense - maintenance + revenue;
  next.regulars = floor(served * 3 / 2) + floor((c.regulars - served) / 2) + (kind === "tv" ? floor(guests / 5) : 0);
  return { next, server, db, percent, reason, served, guests, revenue, maintenance, expense };
}

// battles/grow-your-service/game/src/year.ts
var import_node_crypto = require("node:crypto");
function makeYear(secret, year) {
  if (!secret) throw new Error("matchSecret required");
  let index = 0;
  function draw(count) {
    const hex = (0, import_node_crypto.createHash)("sha256").update([secret, "year", year, index++].join("|")).digest("hex");
    return parseInt(hex.slice(0, 8), 16) % count;
  }
  const take = (pool2) => pool2.splice(draw(pool2.length), 1)[0];
  const months = Array.from({ length: MONTHS }, () => ({
    wave: { kind: "calm", strength: 0 },
    range: ranges.calm[0]
  }));
  const pool = months.slice(FIRST_WAVE - 1);
  const selected = Array.from({ length: WAVES }, () => take(pool));
  const kinds = ["tv", "sale", "bot"];
  const pair = [...kinds];
  take(pair);
  let assignments;
  do {
    assignments = selected.map(() => pair[draw(pair.length)]);
  } while (new Set(assignments).size !== pair.length);
  selected.forEach((month, i) => {
    const kind = assignments[i];
    const choices = ranges[kind];
    const range = choices[draw(choices.length)];
    month.range = range;
    month.wave = { kind, strength: range[draw(range.length)] };
  });
  const [first, last] = FAILURE_MONTHS;
  months[first - 1 + draw(last - first + 1)].wave.failure = draw(2) ? "server" : "db";
  return months;
}

// battles/grow-your-service/game/src/reducer.ts
function initialState({ matchSecret, teamIds }) {
  if (!matchSecret) throw new Error("matchSecret required");
  return {
    matchSecret,
    teams: Object.fromEntries(teamIds.map((id) => [id, { years: 0, best: 0, run: null }]))
  };
}
function includes(list, item) {
  return list.includes(item);
}
function isOp(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false;
  const op = input;
  const exact = (...keys) => Object.keys(op).length === keys.length && keys.every((k) => Object.hasOwn(op, k));
  if (op.type === "start") return exact("type", "service") && includes(services, op.service);
  if (typeof op.year !== "number" || !Number.isSafeInteger(op.year) || op.year < 1) return false;
  if (op.type === "quit") return exact("type", "year");
  if (typeof op.month !== "number" || !Number.isInteger(op.month) || op.month < 1 || op.month > MONTHS)
    return false;
  if (op.type === "retry") return exact("type", "year", "month");
  return op.type === "advance" && exact("type", "year", "month", "work", "stop") && (op.work === null || includes(works, op.work)) && Array.isArray(op.stop) && op.stop.length <= parts.length && op.stop.every((p) => includes(parts, p)) && new Set(op.stop).size === op.stop.length;
}
function validateOp(state, teamId, op) {
  const ok = { ok: true };
  const reject = (error) => ({ ok: false, error });
  if (!Object.hasOwn(state.teams, teamId) || !isOp(op)) return reject("invalid");
  const { run } = state.teams[teamId];
  if (op.type === "start") return run && !run.end ? reject("year_running") : ok;
  if (!run) return reject("no_year");
  if (run.year !== op.year) return reject("stale");
  if (op.type === "retry") {
    if (!run.end) return reject("year_running");
    return op.month <= run.history.length ? ok : reject("stale");
  }
  if (run.end) return reject("no_year");
  if (op.type === "quit") return ok;
  if (op.month !== run.history.length + 1) return reject("stale");
  const c = run.company;
  if (op.stop.some((p) => !c.parts.includes(p)) || op.work && !available(c).includes(op.work))
    return reject("work_unavailable");
  if (op.work && cost(c, op.work) > c.money) return reject("no_money");
  return ok;
}
function update(team, op, secret) {
  if (op.type === "start") {
    const year = team.years + 1;
    return {
      years: year,
      best: team.best,
      run: { year, service: op.service, practice: false, company: initialCompany(), end: null, history: [] }
    };
  }
  const run = team.run;
  if (op.type === "quit") return { ...team, run: { ...run, end: "quit" } };
  if (op.type === "retry") {
    const history2 = run.history.slice(0, op.month - 1);
    return {
      ...team,
      run: { ...run, practice: true, end: null, company: run.history[op.month - 1].before, history: history2 }
    };
  }
  const { work, stop, month } = op;
  const before = run.company;
  const { wave } = makeYear(secret, run.year)[month - 1];
  const { next, ...result } = advance(before, run.service, { work, stop }, wave);
  const history = [...run.history, { work, stop, before, wave, ...result }];
  const end = next.money < 0 ? "bankrupt" : month === MONTHS ? "finished" : null;
  const best = run.practice || end === "bankrupt" ? team.best : Math.max(team.best, value(next));
  return { ...team, best, run: { ...run, history, company: next, end } };
}
function applyOp(state, teamId, op) {
  const team = update(state.teams[teamId], op, state.matchSecret);
  return { ...state, teams: { ...state.teams, [teamId]: team } };
}
function projectForTeam(state, teamId) {
  if (!Object.hasOwn(state.teams, teamId)) throw new Error("Unknown team");
  const team = state.teams[teamId];
  const { run } = team;
  if (!run || run.end) return { ...team, forecast: null };
  const year = makeYear(state.matchSecret, run.year);
  const i = run.history.length;
  const { wave, range } = year[i];
  return { ...team, forecast: { kind: wave.kind, range, next: year[i + 1]?.wave.kind ?? null } };
}
function teamScores(state) {
  return Object.fromEntries(Object.entries(state.teams).map(([id, team]) => [id, points(team.best)]));
}

// battles/grow-your-service/coordination/grow-your-service.ts
var grow_your_service_default = defineCoordinationPlugin({
  initialState,
  validateOp,
  applyOp,
  projectForTeam,
  teamScores,
  stateSchemaVersion: 1
});
