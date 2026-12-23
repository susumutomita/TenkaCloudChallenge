import assert from "node:assert/strict";
import { test } from "node:test";
import { KintoneClient } from "../local/desk/kintone.mjs";
import { FIELD, leakCode, receipts } from "../local/desk/roster.mjs";
import {
  applyFields,
  everyone,
  gates,
  memoRights,
  owner,
  practiceDesk,
  SEED,
  user,
} from "./helpers.mjs";

const code = (expected) => (error) => error.code === expected;

test("a login is required and the viewers' logins cannot be guessed from the player's", async (t) => {
  const { player, app } = await practiceDesk(t);
  for (const login of [
    { login: "tantou", password: "wrong" },
    { login: "haruka", password: "practice" },
    { login: "desk", password: "practice" },
    { login: "__proto__", password: "undefined" },
  ]) {
    const client = new KintoneClient({ baseUrl: player.baseUrl, ...login });
    await assert.rejects(client.records(app), code("CB_WA01"));
  }
});

test("the player manages this app and nothing else", async (t) => {
  const { player, app } = await practiceDesk(t);
  await assert.rejects(player.createApp("another"), code("CB_NO02"));
  await assert.rejects(player.records("999"), code("GAIA_AP01"));
  await assert.rejects(player.records("__proto__"), code("GAIA_AP01"));
  await assert.rejects(player.evaluate(app, ["constructor"]), code("GAIA_RE01"));
  await assert.rejects(player.request("DELETE", "records.json", { body: { app } }), code("PRACTICE_404"));
});

test("colleagues cannot change the settings", async (t) => {
  const { desk, app } = await practiceDesk(t);
  await assert.rejects(desk.eyes.haruka.putFieldAcl(app, []), code("CB_NO02"));
  await assert.rejects(desk.eyes.haruka.deploy(app), code("CB_NO02"));
});

test("unusable permission rows are refused and change nothing", async (t) => {
  const { desk, player, app } = await practiceDesk(t);
  for (const rights of [
    "all",
    [{ code: "無いフィールド", entities: [] }],
    [{ code: FIELD.memo, entities: [user("nobody", "READ")] }],
    [{ code: FIELD.memo, entities: [{ ...everyone("NONE"), accessibility: "HIDE" }] }],
    [{ code: FIELD.memo, entities: [{ ...owner("WRITE"), entity: { type: "FIELD_ENTITY", code: FIELD.name } }] }],
    [...memoRights(everyone("NONE")), ...memoRights(everyone("READ"))],
  ])
    await assert.rejects(player.putFieldAcl(app, rights), code("CB_VA01"));
  await player.deploy(app);
  assert.deepEqual(await gates(desk), { protect: false, owner: false });
});

test("a stale revision is refused", async (t) => {
  const { player, app } = await practiceDesk(t);
  const { revision } = await player.request("GET", "preview/field/acl.json", { query: { app } });
  await player.putFieldAcl(app, memoRights(everyone("NONE")));
  await assert.rejects(
    player.request("PUT", "preview/field/acl.json", { body: { app, rights: [], revision } }),
    code("GAIA_CO02"),
  );
});

test("pending changes can be thrown away", async (t) => {
  const { player, app } = await practiceDesk(t);
  await player.putFieldAcl(app, memoRights(everyone("NONE")));
  await player.request("POST", "preview/app/deploy.json", { body: { apps: [{ app }], revert: true } });
  const { rights } = await player.request("GET", "preview/field/acl.json", { query: { app } });
  assert.deepEqual(rights, []);
});

test("a restart keeps the app, the settings and the answers", async (t) => {
  const run = await practiceDesk(t);
  await applyFields(run, memoRights(owner("WRITE"), user("misaki", "READ"), everyone("NONE")));
  run.desk.close();
  const again = await practiceDesk(t, { dataDirectory: run.directory });
  assert.equal(again.app, run.app);
  assert.equal(Object.keys(again.desk.practice.state.apps).length, 1, "no second app");
  assert.deepEqual(await gates(again.desk), { protect: true, owner: true });
  assert.equal(await again.desk.verify("return-to-owner", receipts(SEED)["return-to-owner"]), true);
  assert.equal(await again.desk.verify("find-the-memo", leakCode(SEED)), true);
});
