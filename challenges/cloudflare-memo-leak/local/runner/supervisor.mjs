import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { config } from "./config.mjs";

const root = process.env.STATE_DIR ?? "/state";
const binary = process.env.ENGINE ?? "/usr/local/bin/workerd";
const port = Number(process.env.APP_PORT ?? 8787);
const control = Number(process.env.CONTROL_PORT ?? 8786);
const host = process.env.LISTEN ?? "0.0.0.0";
const local = n => "http://127.0.0.1:" + n;
const active = join(root, "active.json");
let worker, current;
let sequence = 0;
const lines = [];

function record(text) {
  lines.push({ id: ++sequence, at: new Date().toISOString(), text: text.slice(0, 4096) });
  if (lines.length > 500) lines.shift();
}

function valid(spec) {
  const name = /^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/;
  return typeof spec?.source === "string" && spec.source.trim() && spec.d1?.length === 1 &&
    Array.isArray(spec.d1) && name.test(spec.d1[0]?.binding ?? "") &&
    /^[a-zA-Z0-9_-]{1,64}$/.test(spec.d1[0]?.database ?? "") &&
    spec.vars && typeof spec.vars === "object" && !Array.isArray(spec.vars) &&
    Object.entries(spec.vars).every(([key, value]) => name.test(key) && typeof value === "string");
}

async function stop(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, "close");
  child.kill("SIGKILL");
  await exited;
}

async function start(spec, trial = false) {
  const cwd = join(root, trial ? "trial" : "live");
  const app = port + (trial ? 3 : 1);
  const admin = app + 1;
  if (trial) await rm(cwd, { recursive: true, force: true });
  await mkdir(join(cwd, "rows"), { recursive: true });
  await writeFile(join(cwd, "index.js"), spec.source);
  await writeFile(join(cwd, "app.capnp"), config(spec, app, admin, trial));
  const child = spawn(binary, ["serve", "--experimental", "app.capnp"], {
    cwd, env: {}, stdio: ["ignore", "pipe", "pipe"],
  });
  let errors = "", pending = "";
  child.on("error", error => { errors = error.message; });
  child.stderr.setEncoding("utf8").on("data", chunk => { errors = (errors + chunk).slice(-8192); });
  child.stdout.setEncoding("utf8").on("data", chunk => {
    if (trial) return;
    const parts = (pending + chunk).split("\n");
    pending = parts.pop().slice(0, 4096);
    for (const text of parts) record(text);
  });
  // This probe boots the module and the database without running a participant request.
  const signal = AbortSignal.timeout(5000);
  while (!signal.aborted && child.exitCode === null && child.signalCode === null) {
    try {
      const response = await fetch(local(admin) + "/query", {
        method: "POST", body: '{"sql":"SELECT 1"}', signal,
      });
      if ((await response.json())[0]?.success) return child;
    } catch {
      // The socket is not listening yet.
    }
    await sleep(30);
  }
  await stop(child);
  const reason = /Uncaught ([^\n]+)/.exec(errors)?.[1] ?? "Worker did not start within 5 s";
  throw Object.assign(new Error(reason), { line: Number(/index\.js:(\d+)/.exec(errors)?.[1] ?? 1) });
}

// Only one change of the live process or its data at a time.
let changing = Promise.resolve();
function exclusive(operation) {
  const result = changing.then(operation);
  changing = result.catch(() => {});
  return result;
}

async function deploy(spec) {
  try {
    await stop(await start(spec, true));
  } finally {
    await rm(join(root, "trial"), { recursive: true, force: true });
  }
  await writeFile(active + ".new", JSON.stringify(spec));
  await stop(worker);
  try {
    worker = await start(spec);
    await rename(active + ".new", active);
    current = spec;
  } catch (error) {
    await stop(worker);
    if (current) worker = await start(current);
    throw error;
  }
}

async function clear() {
  await stop(worker);
  await rm(join(root, "live"), { recursive: true, force: true });
  await rm(join(root, "trial"), { recursive: true, force: true });
  await rm(active, { force: true });
  lines.length = 0;
  worker = current = undefined;
}

async function bytes(stream, limit) {
  const chunks = [];
  let size = 0;
  for await (const chunk of stream ?? []) {
    size += chunk.length;
    if (size > limit) throw new RangeError("Message too large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function json(res, status, value) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(value));
}

async function controlRequest(req, res) {
  const url = new URL(req.url, "http://runner");
  const route = req.method + " " + url.pathname;
  if (route === "GET /healthz") return json(res, 200, { ok: true });
  if (route === "GET /logs") {
    const after = Number(url.searchParams.get("after"));
    return json(res, 200, { lines: lines.filter(item => item.id > after) });
  }
  if (route === "DELETE /state") {
    await exclusive(clear);
    return json(res, 200, { ok: true });
  }
  const input = JSON.parse((await bytes(req, 512 * 1024)).toString() || "null");
  if (route === "PUT /worker") {
    if (!valid(input)) return json(res, 422, { ok: false, error: "Expected source, vars and one D1 binding", line: 1 });
    try {
      await exclusive(() => deploy(input));
      return json(res, 200, { ok: true });
    } catch (error) {
      return json(res, 422, { ok: false, error: error.message, line: error.line ?? 1 });
    }
  }
  await changing;
  if (current && route === "POST /d1/" + current.d1[0].database + "/query") {
    const response = await fetch(local(port + 2) + "/query", {
      method: "POST", body: JSON.stringify(input), signal: AbortSignal.timeout(5000),
    });
    const data = JSON.parse((await bytes(response.body, 2 * 1024 * 1024)).toString());
    if (!Array.isArray(data)) return json(res, 400, { error: data.error || "Invalid SQL" });
    const results = data.map(row => ({ rows: row.results, changes: row.meta.changes }));
    return json(res, 200, { results });
  }
  json(res, 404, { error: "Unknown route" });
}

// Keep the deadline outside the isolate, including when it sends headers and then stalls.
async function application(req, res) {
  const body = await bytes(req, 256 * 1024);
  await changing;
  const serving = worker;
  if (!serving) return json(res, 503, { error: "No deployment" });
  const signal = AbortSignal.timeout(10000);
  try {
    const response = await fetch(local(port + 1) + req.url, {
      method: req.method, redirect: "manual", signal,
      headers: { "content-type": req.headers["content-type"] ?? "", cookie: req.headers.cookie ?? "" },
      body: body.length ? body : undefined,
    });
    const payload = await bytes(response.body, 1024 * 1024);
    for (const name of ["content-type", "set-cookie", "location"]) {
      if (response.headers.has(name)) res.setHeader(name, response.headers.get(name));
    }
    res.writeHead(response.status);
    res.end(payload);
  } catch (error) {
    if (!signal.aborted && serving.exitCode === null && !serving.signalCode) throw error;
    await exclusive(async () => {
      if (worker !== serving) return;
      await stop(serving);
      worker = await start(current);
      record("Worker restarted after a timeout or exit");
    });
    json(res, 504, { error: "worker_restarted" });
  }
}

function listen(port, handler) {
  createServer((req, res) => handler(req, res).catch(error => {
    json(res, error instanceof RangeError ? 413 : 400, { error: error.message });
  })).listen(port, host);
}

try {
  current = JSON.parse(await readFile(active, "utf8"));
  worker = await start(current);
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
listen(control, controlRequest);
listen(port, application);
process.on("SIGTERM", async () => {
  await stop(worker);
  process.exit(0);
});
