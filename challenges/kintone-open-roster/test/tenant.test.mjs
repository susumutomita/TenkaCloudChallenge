// The real-tenant path, against the practice server standing in for a tenant over HTTPS rules.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { Desk, realTenant } from "../local/desk/desk.mjs";
import { tenantOrigin } from "../local/desk/kintone.mjs";
import { PracticeKintone } from "../local/desk/practice.mjs";
import { receipts } from "../local/desk/roster.mjs";
import { preflight } from "../tools/preflight.mjs";
import { everyone, memoRights, owner, SEED, user } from "./helpers.mjs";

const ENV = {
  KINTONE_BASE_URL: "https://example.cybozu.com",
  KINTONE_ADMIN_USER: "organizer",
  KINTONE_ADMIN_PASSWORD: "admin-secret",
  KINTONE_PLAYER_USER: "booth-player",
  KINTONE_HARUKA_USER: "u-haruka",
  KINTONE_HARUKA_PASSWORD: "h-secret",
  KINTONE_KENTA_USER: "u-kenta",
  KINTONE_KENTA_PASSWORD: "k-secret",
  KINTONE_MISAKI_USER: "u-misaki",
  KINTONE_MISAKI_PASSWORD: "m-secret",
};

/** Replace global fetch with a tenant that deploys slowly and counts what it is asked. */
function fakeTenant(t, { failOnce } = {}) {
  const tenant = new PracticeKintone({
    users: [
      { login: "organizer", name: "主催者", password: "admin-secret", creator: true },
      { login: "booth-player", name: "来場者", password: "never-given-to-the-desk" },
      { login: "u-haruka", name: "はるか", password: "h-secret" },
      { login: "u-kenta", name: "けんた", password: "k-secret" },
      { login: "u-misaki", name: "みさき", password: "m-secret" },
    ],
  });
  const calls = [];
  let polls = 0;
  let failure = failOnce;
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  globalThis.fetch = async (url, init) => {
    assert.equal(url.origin, ENV.KINTONE_BASE_URL);
    const call = `${init.method} ${url.pathname}`;
    calls.push(call);
    if (failure === call) {
      failure = undefined;
      return Response.json({ code: "GAIA_XX", id: "1", message: "try later" }, { status: 503 });
    }
    const input = init.body ? JSON.parse(init.body) : {};
    for (const [key, value] of url.searchParams) {
      const list = /^(\w+)\[\d+\]$/u.exec(key);
      if (list) (input[list[1]] ??= []).push(value);
      else input[key] = value;
    }
    try {
      const login = tenant.authenticate(init.headers["X-Cybozu-Authorization"]);
      const body = tenant.handle(init.method, url.pathname, input, login);
      if (call === "GET /k/v1/preview/app/deploy.json" && ++polls % 3 !== 0)
        for (const app of body.apps) app.status = "PROCESSING";
      return Response.json(body);
    } catch (error) {
      return Response.json({ code: error.code, message: error.message }, { status: error.status });
    }
  };
  return { tenant, calls };
}
const directory = (t) => {
  const path = mkdtempSync(join(tmpdir(), "open-roster-tenant-"));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  return path;
};

test("nothing configured means practice; half a configuration is an error", () => {
  assert.equal(realTenant({}), undefined);
  assert.equal(realTenant({ KINTONE_BASE_URL: "" }), undefined);
  assert.throws(
    () => realTenant({ KINTONE_BASE_URL: ENV.KINTONE_BASE_URL }),
    /Missing for a real tenant: KINTONE_ADMIN_USER/u,
  );
  assert.throws(() => realTenant({ ...ENV, KINTONE_KENTA_USER: "u-haruka" }), /different/u);
  assert.throws(() => realTenant({ ...ENV, KINTONE_PLAYER_USER: "u-kenta" }), /different/u);
  assert.throws(() => realTenant({ ...ENV, KINTONE_HARUKA_USER: "organizer" }), /different/u);
});

test("logins are only ever sent to a kintone host over HTTPS", () => {
  assert.equal(tenantOrigin("https://example.cybozu.com/"), "https://example.cybozu.com");
  assert.equal(tenantOrigin("https://example.kintone.com"), "https://example.kintone.com");
  for (const bad of [
    "http://example.cybozu.com",
    "https://example.cybozu.com.evil.test",
    "https://user@example.cybozu.com",
    "https://example.cybozu.com/k/",
    "https://cybozu.com",
  ])
    assert.throws(() => tenantOrigin(bad));
});

test("a real tenant gets one app, and its own state decides the stamps", async (t) => {
  const { tenant, calls } = fakeTenant(t);
  const desk = new Desk({ seed: SEED, env: ENV, dataDirectory: directory(t), pollMs: 1 });
  await desk.start();
  assert.equal(desk.phase, "ready");
  assert.equal(calls.filter((call) => call.endsWith("preview/app.json")).length, 1);
  const before = await desk.state();
  assert.equal(before.appUrl, `https://example.cybozu.com/k/${desk.progress.app}/`);
  assert.equal(before.player, "booth-player");
  assert.equal(before.login, undefined);
  assert.ok(!/secret/u.test(JSON.stringify(before)), "no password reaches the participant");
  assert.equal(before.stamps["protect-memos"], null);

  const player = tenant.users.get("booth-player");
  tenant.handle(
    "PUT",
    "/k/v1/preview/field/acl.json",
    {
      app: desk.progress.app,
      rights: memoRights(owner("WRITE"), user("u-misaki", "READ"), everyone("NONE")),
    },
    player,
  );
  tenant.handle("POST", "/k/v1/preview/app/deploy.json", { apps: [{ app: desk.progress.app }] }, player);
  const stamp = receipts(SEED)["return-to-owner"];
  assert.equal(await desk.verify("return-to-owner", stamp), true);
  assert.equal(desk.reset(), false, "the desk never rewrites a real tenant's settings");
});

test("open tabs share one look at the tenant", async (t) => {
  const { calls } = fakeTenant(t);
  const desk = new Desk({ seed: SEED, env: ENV, dataDirectory: directory(t), pollMs: 1 });
  await desk.start();
  calls.length = 0;
  await Promise.all([desk.state(), desk.state(), desk.state()]);
  await desk.state();
  assert.equal(calls.length, 6, "three viewers, two reads each");
});

test("an interrupted preparation continues with the same app", async (t) => {
  const { calls } = fakeTenant(t, { failOnce: "PUT /k/v1/preview/app/acl.json" });
  const dataDirectory = directory(t);
  const interrupted = new Desk({ seed: SEED, env: ENV, dataDirectory, pollMs: 1 });
  t.mock.method(console, "error", () => {});
  await interrupted.start();
  assert.equal(interrupted.phase, "failed");
  assert.deepEqual(await interrupted.state(), {
    mode: "kintone",
    phase: "failed",
    steps: ["create", "fields", "permissions", "publish", "records"],
    done: ["create", "fields"],
    failure: "503 GAIA_XX",
  });
  await assert.rejects(interrupted.verify("protect-memos", receipts(SEED)["protect-memos"]));
  const resumed = new Desk({ seed: SEED, env: ENV, dataDirectory, pollMs: 1 });
  await resumed.start();
  assert.equal(resumed.phase, "ready");
  assert.equal(calls.filter((call) => call.endsWith("preview/app.json")).length, 1);
  assert.ok(!/secret/u.test(readFileSync(join(dataDirectory, "kintone-progress.json"), "utf8")));
});

test("the organizer's preflight logs in as everyone, then solves one app", async (t) => {
  const { calls } = fakeTenant(t);
  const lines = [];
  await preflight({ env: ENV, log: (line) => lines.push(line) });
  assert.equal(calls.length, 4, "the short form only reads");
  assert.ok(calls.every((call) => call.startsWith("GET ")));
  await preflight({ env: ENV, full: true, pollMs: 1, log: (line) => lines.push(line) });
  assert.match(lines.join("\n"), /owner, then HR: protect-memos=true return-to-owner=true/u);
  assert.ok(!/secret/u.test(lines.join("\n")));
  await assert.rejects(preflight({ env: {} }), /no tenant/u);
  await assert.rejects(
    preflight({ env: { ...ENV, KINTONE_KENTA_PASSWORD: "wrong" }, log: () => {} }),
    { name: "KintoneError" },
  );
});

test("a tenant that cannot be reached is named as a connection problem", async (t) => {
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  globalThis.fetch = async () => {
    throw new TypeError("fetch failed", { cause: Object.assign(new Error(), { code: "ENOTFOUND" }) });
  };
  const desk = new Desk({ seed: SEED, env: ENV, dataDirectory: directory(t), pollMs: 1 });
  await desk.start();
  const state = await desk.state();
  assert.deepEqual([state.phase, state.failure, state.stamps], ["failed", "ENOTFOUND", undefined]);
  await assert.rejects(desk.verify("protect-memos", receipts(SEED)["protect-memos"]));
});
