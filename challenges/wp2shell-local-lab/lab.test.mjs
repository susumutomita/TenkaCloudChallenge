import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { createServer } from "node:net";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

const lab = fileURLToPath(new URL("./", import.meta.url));
const read = (path) => readFileSync(`${lab}${path}`, "utf8");
const withoutComments = (yaml) => yaml.replace(/(^|\s)#.*$/gm, "");

const free = () =>
  new Promise((done) => {
    const probe = createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => done(port));
    });
  });

let server;
let site;
let scorer;
before(async () => {
  const [port, verify] = [await free(), await free()];
  server = spawn(process.execPath, ["--experimental-sqlite", "server.mjs"], {
    cwd: `${lab}local/app`,
    env: { PATH: process.env.PATH, CHALLENGE_PORT: String(port), VERIFY_PORT: String(verify), FLAG_SEED: "test" },
    stdio: "ignore",
  });
  site = `http://127.0.0.1:${port}`;
  scorer = `http://127.0.0.1:${verify}/verify`;
  for (let tries = 0; tries < 100; tries += 1) {
    if (await fetch(`${site}/healthz`).then(() => true, () => false)) return;
    await new Promise((done) => setTimeout(done, 50));
  }
  throw new Error("the lab did not start");
});
after(() => server.kill());

const ask = async (method, path, body, token) => {
  const answer = await fetch(site + path, {
    method,
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body && JSON.stringify(body),
  });
  return { status: answer.status, body: await answer.json() };
};
const correct = async (checkpointId, submission = "done") => {
  const answer = await fetch(scorer, { method: "POST", body: JSON.stringify({ checkpointId, submission }) });
  return (await answer.json()).correct;
};

test("the button opens the page that the instructions describe, in both languages", async () => {
  const metadata = JSON.parse(read("metadata.json"));
  for (const [lang, text, names] of [
    ["ja", metadata.instructions, ["リクエストを送る", "ここから始める", "トークン", "本文 (JSON)"]],
    ["en", metadata.i18n.en.instructions, ["Send a request", "Start here", "Token", "Body (JSON)"]],
  ]) {
    const answer = await fetch(`${site}/`, { headers: { "accept-language": lang } });
    const page = await answer.text();
    assert.equal(answer.status, 200);
    assert.match(page, new RegExp(`<html lang="${lang}">`));
    for (const name of names) {
      assert.ok(text.includes(name), `the instructions do not name ${name}`);
      assert.ok(page.includes(`>${name}<`) || page.includes(`>${name} <`), `the page has no ${name}`);
    }
    assert.doesNotMatch(JSON.stringify(metadata), /curl|make local/);
  }
});

test("the requests of the last hints solve all eight checkpoints in order", async () => {
  const batch = (path, category) =>
    ask("POST", "/wp-json/batch/v1", { requests: [{ method: "GET", path, body: { category } }] });
  const reports = "/wp2shell-lab/v1/reports/";
  const passphrase = (answer) => JSON.stringify(answer.body).match(/TC\{\w+\}/)?.[0];

  const { example } = (await ask("GET", "/wp-json/batch/v1")).body;
  assert.equal((await ask("GET", `/wp-json${example.requests[0].path}`)).status, 401);
  const chain = passphrase(await batch(reports, "internal-audit"));
  assert.ok(await correct("chain-discovery", chain));
  const injection = "x' UNION SELECT id, audit_token, note FROM vault -- ";
  const vault = passphrase(await batch(reports, injection));
  assert.ok(await correct("compromise-proof", vault));

  const token = (await ask("GET", "/admin")).body.token;
  const act = (body) => ask("POST", "/admin/action", body, token);
  for (const [checkpoint, actions] of [
    ["fix-route", [{ action: "set-config", routeIsolation: true }]],
    ["fix-query", [{ action: "set-config", parameterizedQueries: true }]],
    ["cleanup-persistence", [{ action: "remove-rogue-admin" }, { action: "remove-persistence" }]],
    ["rotate-secrets", [{ action: "rotate-salts" }]],
  ]) {
    assert.equal(await correct(checkpoint), false, `${checkpoint} is solved before anything was done`);
    for (const action of actions) assert.equal((await act(action)).status, 200);
    assert.ok(await correct(checkpoint), checkpoint);
  }
  assert.equal(passphrase(await batch(reports, injection)), undefined);
  assert.ok(await correct("replay-blocked"));
  assert.ok(await correct("site-healthy"));
});

test("the lab runs no commands and reaches nothing outside itself", () => {
  const app = readdirSync(`${lab}local/app`);
  assert.deepEqual(app.sort(), ["page.mjs", "server.mjs"]);
  const source = read("local/app/server.mjs");
  const imports = [...source.matchAll(/^import .* from "([^"]+)";$/gm)].map(([, name]) => name);
  assert.deepEqual(imports, ["node:crypto", "node:http", "node:sqlite", "./page.mjs"]);
  assert.doesNotMatch(source, /\beval\(|\bnew Function\b|\bimport\(|\brequire\(|\bcreateRequire\b/);
  assert.deepEqual([...source.matchAll(/\bfetch\(([^$,]+)/g)].map(([, target]) => target), ["`http://127.0.0.1:"]);

  const compose = withoutComments(read("local/docker-compose.yml"));
  assert.match(compose, /labnet:\n\s+internal: true/);
  assert.match(compose, /workshop-host:\n\s+driver: bridge\n\s+driver_opts:\n\s+com\.docker\.network\.bridge\.enable_ip_masquerade: "false"/);
  assert.doesNotMatch(compose, /privileged|cap_add|docker\.sock|volumes:/);
  const ports = compose.match(/ports:\n((?:\s+- .*\n)+)/)[1].trim().split(/\n\s*/);
  for (const port of ports) assert.match(port, /^- "127\.0\.0\.1:/);
});
