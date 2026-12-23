import assert from "node:assert/strict";
import { test } from "node:test";
import { FIELD, leakCode, receipts } from "../local/desk/roster.mjs";
import {
  applyFields,
  everyone,
  gates,
  MEMO,
  memoRights,
  owner,
  practiceDesk,
  SEED,
  user,
} from "./helpers.mjs";

const none = { protect: false, owner: false };
const first = { protect: true, owner: false };
const both = { protect: true, owner: true };

test("at the start every colleague reads every memo and no stamp is issued", async (t) => {
  const { desk } = await practiceDesk(t);
  const { screens, phase } = await desk.state();
  assert.equal(phase, "ready");
  for (const screen of screens) {
    assert.equal(screen.people.length, 6);
    assert.ok(screen.people.every((person) => person.fields[MEMO].visible));
  }
  const haruka = screens.find((screen) => screen.id === "haruka");
  const sakura = haruka.people.find((person) => person.key === "sakura");
  assert.match(sakura.fields[MEMO].value, new RegExp(leakCode(SEED).replace(/[{}]/gu, "\\$&")));
  assert.deepEqual(await gates(desk), none);
});

test("HR only: the memos are protected, the owners are still locked out", async (t) => {
  const run = await practiceDesk(t);
  await applyFields(run, memoRights(user("misaki", "READ"), everyone("NONE")));
  assert.deepEqual(await gates(run.desk), first);
});

test("the person in question first, then HR: both stamps", async (t) => {
  const run = await practiceDesk(t);
  await applyFields(run, memoRights(owner("WRITE"), user("misaki", "READ"), everyone("NONE")));
  assert.deepEqual(await gates(run.desk), both);
  const { screens } = await run.desk.state();
  const kenta = screens.find((screen) => screen.id === "kenta");
  assert.deepEqual(
    kenta.people.filter((person) => person.fields[MEMO].visible).map((person) => person.key),
    ["kenta"],
  );
  assert.ok(!JSON.stringify(kenta).includes(leakCode(SEED)));
});

test("equivalent settings count too: an omitted Everyone, Everyone written first, rows by name", async (t) => {
  const run = await practiceDesk(t);
  const equivalent = [
    [owner("WRITE"), user("misaki", "READ")],
    [everyone("NONE"), owner("WRITE"), user("misaki", "READ")],
    [owner("WRITE"), user("kenta", "NONE"), user("misaki", "READ"), everyone("NONE")],
  ];
  for (const rows of equivalent) {
    await applyFields(run, memoRights(...rows));
    assert.deepEqual(await gates(run.desk), both);
  }
});

test("HR is a person on the roster too: HR's row above the owner's locks HR's own memo", async (t) => {
  const run = await practiceDesk(t);
  await applyFields(run, memoRights(user("misaki", "READ"), owner("WRITE"), everyone("NONE")));
  assert.deepEqual(await gates(run.desk), first);
});

test("HR may read a memo, not rewrite somebody else's", async (t) => {
  const run = await practiceDesk(t);
  await applyFields(run, memoRights(owner("WRITE"), user("misaki", "WRITE"), everyone("NONE")));
  assert.deepEqual(await gates(run.desk), first);
});

test("the first matching row decides", async (t) => {
  const run = await practiceDesk(t);
  await applyFields(
    run,
    memoRights(user("haruka", "NONE"), owner("WRITE"), user("misaki", "READ"), everyone("NONE")),
  );
  assert.deepEqual(await gates(run.desk), first, "Haruka's own row shuts her out of her own memo");
});

test("read-only for the owner is not enough to correct a memo", async (t) => {
  const run = await practiceDesk(t);
  await applyFields(run, memoRights(owner("READ"), user("misaki", "READ"), everyone("NONE")));
  assert.deepEqual(await gates(run.desk), first);
});

const shortcuts = {
  "hide the memo from everybody": memoRights(everyone("NONE")),
  "hide it from one colleague by name": memoRights(user("haruka", "NONE"), everyone("READ")),
  "name each owner": memoRights(
    user("misaki", "READ"),
    user("haruka", "WRITE"),
    user("kenta", "WRITE"),
    everyone("NONE"),
  ),
  "hide the names as well": [
    ...memoRights(owner("WRITE"), user("misaki", "READ"), everyone("NONE")),
    { code: FIELD.name, entities: [user("misaki", "READ"), everyone("NONE")] },
  ],
  "hide who is at home today": [
    ...memoRights(owner("WRITE"), user("misaki", "READ"), everyone("NONE")),
    { code: FIELD.today, entities: [everyone("NONE")] },
  ],
};
for (const [name, rights] of Object.entries(shortcuts))
  test(`shortcut earns nothing: ${name}`, async (t) => {
    const run = await practiceDesk(t);
    await applyFields(run, rights);
    assert.deepEqual(await gates(run.desk), none);
  });

test("shortcut earns nothing: close the whole app", async (t) => {
  const run = await practiceDesk(t);
  const { rights } = await run.player.request("GET", "app/acl.json", { query: { app: run.app } });
  await run.player.putAppAcl(
    run.app,
    rights.map((row) =>
      row.entity.code === "everyone" ? { ...row, recordViewable: false, recordEditable: false } : row,
    ),
  );
  await run.player.deploy(run.app);
  const { screens, stamps } = await run.desk.state();
  assert.ok(screens.every((screen) => !screen.opened && screen.people.length === 0));
  assert.deepEqual(Object.values(stamps), [null, null]);
});

test("a change that was not published reaches nobody", async (t) => {
  const run = await practiceDesk(t);
  await run.player.putFieldAcl(
    run.app,
    memoRights(owner("WRITE"), user("misaki", "READ"), everyone("NONE")),
  );
  assert.deepEqual(await gates(run.desk), none);
  await run.player.deploy(run.app);
  assert.deepEqual(await gates(run.desk), both);
});

test("verify checks the stamp and the app at the moment of submission", async (t) => {
  const run = await practiceDesk(t);
  const { desk } = run;
  const stamps = receipts(SEED);
  assert.equal(await desk.verify("find-the-memo", ` ${leakCode(SEED)}\n`), true);
  assert.equal(await desk.verify("find-the-memo", "TC{memo_0000000000}"), false);
  assert.equal(await desk.verify("find-the-memo", undefined), false);
  assert.equal(await desk.verify("no-such-checkpoint", "x"), undefined);
  assert.equal(await desk.verify("constructor", "x"), undefined);
  assert.equal(await desk.verify("protect-memos", stamps["protect-memos"]), false, "not yet true");
  await applyFields(run, memoRights(owner("WRITE"), user("misaki", "READ"), everyone("NONE")));
  assert.equal(await desk.verify("protect-memos", stamps["protect-memos"]), true);
  assert.equal(await desk.verify("return-to-owner", stamps["protect-memos"]), false, "wrong stamp");
  assert.equal(await desk.verify("return-to-owner", stamps["return-to-owner"]), true);
  assert.equal(desk.reset(), true);
  assert.equal(await desk.verify("return-to-owner", stamps["return-to-owner"]), false, "undone");
});

test("answers differ between runs", () => {
  assert.notEqual(leakCode("a"), leakCode("b"));
  assert.notDeepEqual(receipts("a"), receipts("b"));
});
