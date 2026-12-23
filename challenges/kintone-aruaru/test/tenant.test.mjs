// The real-tenant path, with the practice server standing in for a tenant that publishes slowly.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { Desk, realTenant } from "../local/desk/desk.mjs";
import { tenantOrigin } from "../local/desk/kintone.mjs";
import { PracticeKintone } from "../local/desk/practice.mjs";
import { preflight } from "../tools/preflight.mjs";
import { directory, everybody, feelings, fieldRights, SEED } from "./helpers.mjs";

const ENV = {
  KINTONE_BASE_URL: "https://example.cybozu.com",
  KINTONE_USER: "booth",
  KINTONE_PASSWORD: "b-secret",
  KINTONE_STAFF_USER: "u-hinata",
  KINTONE_STAFF_PASSWORD: "h-secret",
};
const WITH_PLAYER = { ...ENV, KINTONE_PLAYER_USER: "visitor" };

function fakeTenant(t, { failOnce } = {}) {
  const tenant = new PracticeKintone({
    users: [
      { login: "booth", password: "b-secret", creator: true },
      { login: "u-hinata", password: "h-secret" },
      { login: "visitor", password: "never-given-to-the-desk" },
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
    // kintone's description takes everything but a GET, deleting included, as a JSON body.
    assert.ok(init.method === "GET" || url.search === "", `${init.method} ${url}`);
    const call = `${init.method} ${url.pathname}`;
    calls.push(call);
    if (failure === call) {
      failure = undefined;
      return Response.json({ code: "GAIA_XX", message: "try later" }, { status: 503 });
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
  /** What a person does in kintone's own screens. */
  const as = (login) => (method, path, input) =>
    tenant.handle(method, `/k/v1/${path}`, input, tenant.users.get(login));
  return { calls, as };
}
const tenantDesk = async (t, env = ENV, dataDirectory = directory(t)) => {
  const desk = new Desk({ seed: SEED, env, dataDirectory, pollMs: 1 });
  await desk.start();
  return desk;
};

test("nothing configured means practice; half a configuration is an error", () => {
  assert.equal(realTenant({}), undefined);
  assert.equal(realTenant({ KINTONE_BASE_URL: "" }), undefined);
  assert.throws(() => realTenant({ KINTONE_USER: "x" }), /Missing for a real kintone: KINTONE_BASE_URL/u);
  assert.throws(() => realTenant({ KINTONE_PLAYER_USER: "x" }), /Missing/u);
  assert.throws(() => realTenant({ ...ENV, KINTONE_STAFF_USER: "booth" }), /different/u);
  assert.throws(() => realTenant({ ...ENV, KINTONE_PLAYER_USER: "u-hinata" }), /different/u);
  assert.equal(realTenant(ENV).player, "booth", "two kintone users are enough");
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

test("a visitor fixes the real app in kintone, and starting over reuses it", async (t) => {
  const { calls, as } = fakeTenant(t);
  const desk = await tenantDesk(t, WITH_PLAYER);
  const { app } = desk.progress;
  const before = await desk.state();
  assert.equal(before.settingsUrl, `https://example.cybozu.com/k/admin/app/flow?app=${app}`);
  assert.equal(before.player, "visitor");
  assert.equal(before.login, undefined);
  assert.doesNotMatch(JSON.stringify(before), /secret/u, "no password reaches the visitor");
  assert.deepEqual(Object.values(before.people), ["leak", "risk", "nameless"]);

  const visitor = as("visitor");
  const managers = ["booth", "visitor"];
  desk.begin();
  visitor("PUT", "preview/app/acl.json", { app, rights: everybody({ recordDeletable: false }, managers) });
  visitor("PUT", "preview/field/acl.json", { app, rights: fieldRights({ phone: "NONE" }, managers) });
  visitor("POST", "preview/app/deploy.json", { apps: [{ app }] });
  assert.deepEqual(await feelings(desk), ["fine", "fine", "fine"]);
  assert.equal(desk.verify((await desk.state()).code), true);

  await desk.reset();
  assert.deepEqual(await feelings(desk), ["leak", "risk", "nameless"]);
  assert.equal(calls.filter((call) => call.endsWith("preview/app.json")).length, 1, "one app only");
});

test("open screens share a look: two requests, and more often only while somebody plays", async (t) => {
  const { calls } = fakeTenant(t);
  const desk = await tenantDesk(t);
  calls.length = 0;
  await Promise.all([desk.state(), desk.state(), desk.state()]);
  assert.equal(calls.length, 2);
  desk.observation.at -= 5_000;
  await desk.state();
  assert.equal(calls.length, 2, "nobody is playing yet");
  desk.begin();
  await desk.state();
  assert.equal(calls.length, 4);
  desk.observation.at -= 5_000;
  await desk.state();
  assert.equal(calls.length, 6);
});

test("an interrupted preparation continues with the same app", async (t) => {
  const { calls } = fakeTenant(t, { failOnce: "PUT /k/v1/preview/app/acl.json" });
  const data = directory(t);
  t.mock.method(console, "error", () => {});
  const interrupted = await tenantDesk(t, ENV, data);
  const { phase, done, failure, code } = await interrupted.state();
  assert.deepEqual([phase, done, failure, code], ["failed", ["create"], "503 GAIA_XX", undefined]);
  const resumed = await tenantDesk(t, ENV, data);
  assert.equal(resumed.phase, "ready");
  assert.equal(calls.filter((call) => call.endsWith("preview/app.json")).length, 1);
  assert.doesNotMatch(readFileSync(join(data, "kintone-progress.json"), "utf8"), /secret/u);
});

test("a tenant that cannot be reached is named as a connection problem, and can be retried", async (t) => {
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
  });
  t.mock.method(console, "error", () => {});
  globalThis.fetch = async () => {
    throw new TypeError("fetch failed", { cause: Object.assign(new Error(), { code: "ENOTFOUND" }) });
  };
  const desk = await tenantDesk(t);
  assert.equal((await desk.state()).failure, "ENOTFOUND");
  assert.equal(desk.begin(), false);
  fakeTenant(t);
  await desk.reset();
  assert.equal(desk.phase, "ready");
});

test("the organizer's preflight logs in as both users, then solves one app", async (t) => {
  const { calls } = fakeTenant(t);
  const lines = [];
  const log = (line) => lines.push(line);
  await preflight({ env: ENV, log });
  assert.deepEqual(new Set(calls), new Set(["GET /k/v1/apps.json"]), "the short form only reads");
  await preflight({ env: ENV, full: true, pollMs: 1, log });
  assert.match(lines.join("\n"), /everything fixed: fine, fine, fine/u);
  assert.doesNotMatch(lines.join("\n"), /secret/u);
  await assert.rejects(preflight({ env: {} }), /no kintone/u);
  await assert.rejects(preflight({ env: { ...ENV, KINTONE_STAFF_PASSWORD: "wrong" }, log }), {
    name: "KintoneError",
  });
});
