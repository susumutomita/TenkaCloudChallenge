import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomBytes, randomInt } from "node:crypto";
import { once } from "node:events";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { incident } from "./local/console/problem/seed.mjs";
import { starter } from "./local/console/problem/starter.mjs";
import { install } from "./local/runner/fetch-workerd.mjs";

// The complete implementation exists only in the test, outside both Docker build contexts.
const readOnly = starter.replace("return memo.person_id === person.id;",
  "return memo.person_id === person.id || memo.shared === 1;");
const reference = readOnly
  .replace(" && memo.shared === 0", "")
  .replace("body LIKE ?", "instr(body, ?) > 0")
  .replace('"%" + q + "%"', "q")
  .replace(/  const ticket = .*\n/, "")
  .replace(', ticket }', ' }');

const host = "127.0.0.1";
const origin = port => "http://" + host + ":" + port;
const account = "/client/v4/accounts/" + "0".repeat(32);
const worker = account + "/workers/scripts/hitokoto-memo";
const sql = account + "/d1/database/memo-db/query";
const ids = ["reading", "changing", "searching", "same-answer"];

// The runner uses four additional, private sockets during a deployment.
async function ports() {
  for (let attempt = 0; attempt < 20; attempt++) {
    const base = randomInt(21000, 32000);
    const listeners = [];
    try {
      for (let n = base; n < base + 9; n++) {
        const server = createServer().listen(n, host);
        await once(server, "listening");
        listeners.push(server);
      }
      return base;
    } catch (error) {
      if (error.code !== "EADDRINUSE") throw error;
    } finally {
      for (const listener of listeners) listener.close();
    }
  }
  throw new Error("Could not allocate test ports");
}

async function start(file, env, port) {
  const entry = fileURLToPath(new URL("./local/" + file, import.meta.url));
  const child = spawn(process.execPath, [entry], { env: { LISTEN: host, ...env }, stdio: "inherit" });
  const close = async () => {
    if (child.exitCode === null && !child.signalCode) {
      const exited = once(child, "exit");
      child.kill();
      await exited;
    }
  };
  for (let i = 0; i < 200 && child.exitCode === null; i++) {
    const response = await fetch(origin(port) + "/healthz").catch(() => null);
    if (response?.ok) return close;
    await sleep(50);
  }
  await close();
  throw new Error(file + " did not become healthy");
}

test("incident can be traced from the visible log and tables, and changes with the seed", () => {
  const answers = new Set();
  for (let n = 0; n < 30; n++) {
    const data = incident(randomBytes(32));
    assert.equal(data.people.length, 2);
    const names = new Map(data.setup.filter(row => row.params?.length === 3).map(row => row.params.slice(0, 2)));
    const notes = data.setup.filter(row => row.params?.length === 4).map(row => row.params);
    assert.equal(names.size, 12);
    const reads = data.logs.map(line => JSON.parse(line.text))
      .filter(row => row.person === data.reporter && row.status === 200);
    const seen = notes.filter(([id, owner, , shared]) => !shared && names.get(owner) !== data.reporter &&
      reads.some(row => row.path === "/api/memos/" + id));
    assert.equal(seen.length, 1);
    const [[id, owner]] = seen;
    assert.equal(data.answer, id + " " + names.get(owner));
    answers.add(data.answer);
  }
  assert.ok(answers.size > 1);
});

test("deployed Worker, console, D1 and verifier", { timeout: 120000 }, async t => {
  if (process.platform !== "linux" || !["x64", "arm64"].includes(process.arch)) {
    return t.skip("The pinned runtime targets Linux x64 and arm64");
  }
  const root = await mkdtemp(join(tmpdir(), "memo-test-"));
  let stopConsole, stopRunner;
  t.after(async () => {
    await stopConsole?.();
    await stopRunner?.();
    await rm(root, { recursive: true, force: true });
  });
  const binary = await install(root);
  const seed = randomBytes(32).toString("hex");
  const control = await ports();
  const app = control + 1, web = control + 6, gate = control + 7, verifier = control + 8;
  const directory = join(root, "versions");
  await mkdir(directory);
  async function boot() {
    stopRunner = await start("runner/supervisor.mjs", {
      ENGINE: binary, STATE_DIR: join(root, "state"), CONTROL_PORT: control, APP_PORT: app,
    }, control);
    stopConsole = await start("console/server.mjs", {
      RUNNER_URL: origin(control), APPLICATION_URL: origin(app), CHALLENGE_PORT: web,
      GATE_PORT: gate, VERIFY_PORT: verifier, FLAG_SEED: seed, HISTORY_DIR: directory,
    }, web);
  }
  await boot();

  async function api(path, data, status = 200, site = "same-origin") {
    const response = await fetch(origin(web) + path, {
      method: data === undefined ? "GET" : path === worker ? "PUT" : "POST",
      body: JSON.stringify(data), headers: { "Sec-Fetch-Site": site, "content-type": "application/json" },
    });
    const value = await response.json();
    assert.equal(response.status, status, JSON.stringify(value.errors));
    assert.equal(value.success, status === 200);
    return status === 200 ? value.result : value.errors[0];
  }
  async function verify(checkpointId, submission, correct) {
    const response = await fetch(origin(verifier) + "/verify", {
      method: "POST", body: JSON.stringify({ checkpointId, submission }),
    });
    assert.deepEqual(await response.json(), { checkpointId, correct });
  }
  const deploy = source => api(worker, { source });
  const run = () => api("/_tenka/check", {});
  const send = (person, method, path, body) => api("/_tenka/http", {
    person, method, path, body: JSON.stringify(body),
  });
  const rows = async statement => (await api(sql, { sql: statement }))[0].rows;
  const counts = () => rows("SELECT (SELECT count(*) FROM people) AS users, count(*) AS notes FROM memos");
  const initial = await counts();

  await t.test("ordinary use works, all four repairs are needed, grading leaves no practice records", async () => {
    assert.deepEqual(initial, [{ users: 12, notes: 24 }]);
    assert.equal((await api(worker)).source, starter);
    assert.equal((await api(account + "/workers/scripts"))[0].id, "hitokoto-memo");
    assert.equal((await api(account + "/d1/database"))[0].name, "memo-db");
    assert.equal((await fetch(origin(web) + "/verify")).status, 404);
    assert.equal((await fetch(origin(gate) + "/")).status, 200);
    assert.equal((await fetch(origin(web) + "/app/")).status, 200);
    await api(worker, { source: reference }, 403, "same-site");
    await api("/_tenka/reset", {}, 403, "cross-site");
    const result = await run();
    assert.deepEqual(result.map(item => item.id), ids);
    assert.deepEqual(result.map(item => item.wrong), ["R3", "R3", "R5", "R6"]);
    assert.deepEqual(await counts(), initial);
    await verify("who-was-seen", "missing", false);
    await verify("who-was-seen", incident(seed).answer, true);
    const made = await send("aki", "POST", "/api/memos", { body: "hello" });
    assert.equal(made.status, 201);
    const path = "/api/memos/" + JSON.parse(made.text).id;
    assert.equal((await send("aki", "GET", path)).status, 200);
    assert.equal((await send("aki", "PUT", path, { body: "world" })).status, 200);
    assert.equal(JSON.parse((await send("aki", "GET", "/api/memos?q=world")).text)[0].body, "world");
    assert.equal((await send("aki", "DELETE", path)).status, 200);
    const logs = (await api("/_tenka/logs")).lines;
    assert.equal(JSON.parse(logs.at(-1).text).method, "DELETE");
    assert.ok(logs.length < 12);
    assert.equal(JSON.stringify(logs).includes(seed), false);
  });

  let receipts;
  await t.test("reference passes and submissions recheck the live Worker", async () => {
    await deploy(reference);
    receipts = await run();
    assert.deepEqual(receipts.map(item => item.id), ids);
    for (const { id, receipt } of receipts) {
      assert.match(receipt, /^TC\{[a-z-]+_[a-f0-9]{16}\}$/);
      await verify(id, receipt, true);
      await verify(id, "incorrect", false);
    }
    assert.deepEqual(await counts(), initial);
  });

  const fixes = [
    ["reading only", readOnly, ["changing", "searching", "same-answer"]],
    ["refuse every request", "export default { fetch() { return new Response(null, {status:404}); } }", ids],
    ["ignore sharing", reference.replace(" || memo.shared === 1", ""), ["reading"]],
    ["strip apostrophes", reference.replace("person.id, q)", "person.id, q.replaceAll(\"'\", \"\"))"), ["searching"]],
    ["different status codes", reference.replace("if (!memo) return unavailable();",
      "if (!memo) return Response.json({error:'Not found'}, {status:403});"), ["same-answer"]],
  ];
  for (const [name, source, failed] of fixes) {
    await t.test("reject " + name, async () => {
      await deploy(source);
      const results = await run();
      assert.deepEqual(results.filter(item => item.wrong).map(item => item.id), failed);
      const old = receipts.find(item => item.id === failed[0]);
      await verify(old.id, old.receipt, false);
      assert.deepEqual(await counts(), initial);
    });
  }

  await t.test("rollback and failed deploy preserve version, error line and application", async () => {
    const restored = await api(worker + "/deployments", { version: 2 });
    assert.equal(restored.source, reference);
    const error = await api(worker, { source: "export default {\nfetch() { const = 1; } }" }, 422);
    assert.match(error.message, /SyntaxError/);
    assert.equal(error.line, 2);
    const missing = await api(worker, { source: "export default {}" }, 422);
    assert.match(missing.message, /fetch function/);
    assert.equal(missing.line, 1);
    const version = (await api(worker + "/deployments"))[0].version;
    assert.equal(version, restored.version);
    assert.equal(JSON.parse((await send("rin", "GET", "/api/me")).text).name, "rin");
    assert.equal((await fetch(origin(gate) + "/api/me")).status, 401);
  });

  await t.test("D1 batch rollback, version and data survive a full stop and resume", async () => {
    await api(sql, [
      { sql: "CREATE TABLE records(id INTEGER PRIMARY KEY, body TEXT)" },
      { sql: "INSERT INTO records VALUES (1, ?)", params: ["saved"] },
    ]);
    await api(sql, [
      { sql: "UPDATE records SET body='temporary' WHERE id=1" },
      { sql: "INSERT INTO records VALUES (1, 'duplicate')" },
    ], 400);
    await stopConsole();
    await stopRunner();
    await boot();
    assert.equal((await api(worker)).source, reference);
    assert.deepEqual(await rows("SELECT body FROM records"), [{ body: "saved" }]);
  });

  await t.test("only D1 is bound, outbound requests are denied, execution recovers after a loop", async () => {
    await deploy(`export default {
      async fetch(request, env) {
        if (new URL(request.url).pathname === "/loop") while (true) {}
        let denied = false;
        try { await fetch("http://192.0.2.1/"); }
        catch (error) { denied = String(error).includes("is not allowed"); }
        const row = await env.DB.prepare("SELECT body FROM records").first();
        return Response.json({ denied, bindings: Object.keys(env), row });
      }
    }`);
    const probe = async () => assert.deepEqual(await (await fetch(origin(gate))).json(), {
      denied: true, bindings: ["DB"], row: { body: "saved" },
    });
    await probe();
    const loop = await fetch(origin(gate) + "/loop");
    assert.equal(loop.status, 504);
    assert.match(await loop.text(), /起動し直しました/);
    await probe();
    assert.ok((await api("/_tenka/logs")).lines.some(line => line.text.includes("restarted")));
  });

  await t.test("the console gets a timeout notice through short gateway requests", async () => {
    let response = await fetch(origin(web) + "/_tenka/http", {
      method: "POST", headers: { "x-console-poll": "1" },
      body: JSON.stringify({ method: "GET", path: "/loop" }), signal: AbortSignal.timeout(4900),
    });
    assert.equal(response.status, 202);
    while (response.status === 202) {
      const { result } = await response.json();
      response = await fetch(origin(web) + "/_tenka/pending/" + result.pending, { signal: AbortSignal.timeout(4900) });
    }
    assert.equal((await response.json()).result.status, 504);
    assert.deepEqual(await rows("SELECT body FROM records"), [{ body: "saved" }]);
  });

  await t.test("reset restores code, history, initial tables and the incident", async () => {
    await api("/_tenka/reset", {});
    assert.equal((await api(worker)).source, starter);
    assert.equal((await api(worker + "/deployments")).length, 1);
    assert.deepEqual(await counts(), initial);
    assert.deepEqual(await rows("SELECT name FROM sqlite_schema WHERE name='records'"), []);
    assert.deepEqual((await api("/_tenka/logs")).archive, incident(seed).logs);
  });
});
