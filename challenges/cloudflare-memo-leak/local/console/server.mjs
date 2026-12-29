import { randomBytes } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { api, envelope } from "./cloudflare/api.mjs";
import { deployments } from "./cloudflare/deployments.mjs";
import { respond } from "./cloudflare/operations.mjs";
import { gate } from "./cloudflare/gate.mjs";
import { request, runner } from "./cloudflare/runner.mjs";
import { check, verify } from "./problem/checks.mjs";
import { checks, guide, help, rules } from "./problem/rules.mjs";
import { incident } from "./problem/seed.mjs";
import { starter } from "./problem/starter.mjs";

const directory = process.env.HISTORY_DIR ?? "/history";
const script = "hitokoto-memo";
const database = "memo-db";
const binding = "DB";
async function localSeed() {
  const path = join(directory, "practice");
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    const seed = randomBytes(32).toString("hex");
    await writeFile(path, seed, { mode: 0o600 });
    return seed;
  }
}
const seed = process.env.FLAG_SEED || await localSeed();
const fixture = incident(seed);
const settings = { script, database, binding };
const history = deployments({ directory, starter, database, binding, setup: fixture.setup });
await history.init();
let visible = [], last = 0;

// Keep grading traffic out of the interactive log and serialize it with D1 and deployments.
async function collect(show = true) {
  const { lines } = await runner("GET", "/logs?after=0");
  if (lines.length && lines.at(-1).id < last) last = 0;
  if (show) visible = visible.concat(lines.filter(line => line.id > last)).slice(-500);
  last = lines.at(-1)?.id ?? 0;
}
async function grading(run) {
  await collect();
  try { return await run(); } finally { await collect(false); }
}

// After a console-only restart the runner may still hold previous check traffic.
await collect(false);

const routes = {
  ...api(settings, history),
  "GET /_tenka/settings": () => ({
    ...settings, rules, help, checks, guide: guide(fixture.reporter), people: fixture.people.map(p => p.name),
  }),
  "GET /_tenka/logs": async () => {
    await collect();
    return { archive: fixture.logs, lines: visible };
  },
  "POST /_tenka/http": async ({ person, method, path, body }) => {
    const actor = fixture.people.find(p => p.name === person);
    const { text, status } = await request(method, path, body, actor?.cookie);
    return { text, status };
  },
  "POST /_tenka/check": () => grading(async () => {
    const results = [];
    for (const id of Object.keys(checks).slice(1)) {
      const result = await check(id, seed, database);
      results.push(result);
      if (result.wrong === "timeout") break;
    }
    return results;
  }),
  "POST /_tenka/reset": async () => {
    const result = await history.reset();
    visible = [];
    last = 0;
    return result;
  },
};
const files = new Map([
  ["/", ["index.html", "text/html"]],
  ["/page.js", ["page.js", "text/javascript"]],
  ["/page.css", ["page.css", "text/css"]],
]);
function send(res, status, data) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

async function body(req) {
  let size = 0;
  const chunks = [];
  for await (const part of req) {
    size += part.length;
    if (size > 256 * 1024) throw Object.assign(new Error("256 KiB limit"), { status: 413 });
    chunks.push(part);
  }
  return Buffer.concat(chunks).toString();
}

// A check sees a single version and its temporary rows disappear before anyone
// can query the tables. Static files and pending-result lookups need no lock.
let queue = Promise.resolve();
function serial(task) {
  const result = queue.then(task);
  queue = result.catch(() => {});
  return result;
}
function consoleReply(res, status, value) {
  send(res, status, status >= 400 ? envelope(null, [value]) : envelope(value));
}

async function serve(kind, req, res) {
  const url = new URL(req.url, "http://localhost");
  const key = req.method + " " + url.pathname;
  const site = req.headers["sec-fetch-site"];
  if (req.method !== "GET" && site !== undefined && site !== "same-origin") {
    return send(res, 403, envelope(null, [{ message: "Open the console directly" }]));
  }
  if (key === "GET /favicon.ico") return res.writeHead(204).end();
  if (kind === "app" || (kind === "console" && url.pathname.startsWith("/api/"))) {
    const input = await body(req);
    return serial(() => gate(req, res, input, kind === "console"));
  }
  if (kind === "verify") {
    if (key !== "POST /verify") return send(res, 404, {});
    const { checkpointId, submission } = JSON.parse(await body(req));
    if (!Object.hasOwn(checks, checkpointId)) return send(res, 400, { checkpointId, correct: false });
    const correct = await serial(() => grading(() => verify(checkpointId, String(submission ?? ""), seed, fixture, database)));
    return send(res, 200, { checkpointId, correct });
  }
  // TenkaCloud exposes two paths on a single origin. On that origin keep the
  // page trusted and the edited Worker's output strictly data-only.
  if (key === "GET /app/") {
    const page = await readFile(new URL("./problem/memo.html", import.meta.url));
    res.writeHead(200, {
      "content-type": "text/html; charset=utf-8",
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'",
    });
    return res.end(page);
  }
  if (key.startsWith("GET /_tenka/pending/")) {
    return respond(res, consoleReply, null, url.pathname.split("/").at(-1));
  }
  if (req.method === "GET" && files.has(url.pathname)) {
    const [name, type] = files.get(url.pathname);
    const file = await readFile(new URL("./cloudflare/page/" + name, import.meta.url));
    res.writeHead(200, {
      "content-type": type + "; charset=utf-8",
      "content-security-policy": "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    });
    return res.end(file);
  }
  if (!Object.hasOwn(routes, key)) return send(res, 404, envelope(null, [{ message: "Unknown route" }]));
  const data = JSON.parse((await body(req)) || "{}");
  const work = serial(() => routes[key](data));
  if (req.headers["x-console-poll"] === "1") {
    return respond(res, consoleReply, work, randomBytes(16).toString("hex"));
  }
  consoleReply(res, 200, await work);
}

function listen(kind, port) {
  createServer((req, res) => {
    res.setHeader("cache-control", "no-store");
    res.setHeader("x-content-type-options", "nosniff");
    res.setHeader("referrer-policy", "no-referrer");
    const fail = error => send(res, error.status ?? 400, envelope(null, [{ message: error.message, line: error.line }]));
    if (req.method === "GET" && req.url === "/healthz" && kind !== "app") {
      runner("GET", "/healthz").then(result => send(res, 200, result)).catch(fail);
      return;
    }
    serve(kind, req, res).catch(fail);
  }).listen(Number(port), process.env.LISTEN ?? "0.0.0.0");
}

listen("console", process.env.CHALLENGE_PORT ?? 8080);
listen("app", process.env.GATE_PORT ?? 8082);
listen("verify", process.env.VERIFY_PORT ?? 8081);

process.on("SIGTERM", async () => {
  await queue;
  process.exit(0);
});
