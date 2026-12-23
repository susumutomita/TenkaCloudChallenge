// What makes each of the three smile, and what does not, seen through the practice server.
import assert from "node:assert/strict";
import { test } from "node:test";
import { FIELD, GUESTS, smileCode } from "../local/desk/reception.mjs";
import { directory, everybody, feelings, fieldRights, practiceDesk, SEED } from "./helpers.mjs";

const NO_DELETE = everybody({ recordDeletable: false });

test("three slips, three fixes, and the faces change one at a time", async (t) => {
  const { desk, player, app } = await practiceDesk(t);
  assert.deepEqual(await feelings(desk), ["leak", "risk", "nameless"]);
  assert.equal((await desk.state()).code, null);

  await player.publish(app);
  assert.deepEqual(await feelings(desk), ["fine", "risk", "nameless"], "it only had to be published");

  await player.putAppAcl(app, NO_DELETE);
  assert.deepEqual(await feelings(desk), ["fine", "risk", "nameless"], "saving alone reaches nobody");
  await player.publish(app);
  assert.deepEqual(await feelings(desk), ["fine", "fine", "nameless"]);

  await player.putFieldAcl(app, fieldRights({ name: "READ", phone: "NONE" }));
  await player.publish(app);
  assert.deepEqual(await feelings(desk), ["fine", "fine", "fine"]);
  const { code, clock } = await desk.state();
  assert.equal(code, smileCode(SEED));
  assert.ok(clock.finishedAt);
  assert.equal(desk.verify(` ${code}\n`), true);
});

test("settings that work are right, however they are written", async (t) => {
  const { desk, player, app } = await practiceDesk(t);
  // No rule for the name at all, and the staff named one by one for the numbers.
  const [phone] = fieldRights({ phone: "NONE" });
  phone.entities.splice(1, 0, { accessibility: "NONE", entity: { type: "USER", code: "uketsuke" } });
  await player.putFieldAcl(app, [phone]);
  await player.putAppAcl(app, everybody({ recordDeletable: false, recordAddable: false }));
  await player.publish(app);
  assert.deepEqual(await feelings(desk), ["fine", "fine", "fine"]);
});

test("shortcuts leave somebody unhappy, and nobody gets the code", async (t) => {
  const { desk, player, app } = await practiceDesk(t);
  const good = fieldRights({ phone: "NONE" });
  const attempt = async (rights, fields) => {
    await player.putAppAcl(app, rights);
    await player.putFieldAcl(app, fields);
    await player.publish(app);
    const state = await desk.state();
    assert.equal(state.code, null);
    return Object.values(state.people);
  };
  const closed = everybody({ recordViewable: false, recordEditable: false, recordDeletable: false });
  assert.deepEqual(await attempt(closed, good), ["fine", "fine", "closed"]);
  const readOnly = everybody({ recordEditable: false, recordDeletable: false });
  assert.deepEqual(await attempt(readOnly, good), ["fine", "fine", "readonly"]);
  const noCheck = fieldRights({ phone: "NONE", came: "READ" });
  assert.deepEqual(await attempt(NO_DELETE, noCheck), ["fine", "fine", "readonly"]);
  const readable = fieldRights({ phone: "READ" });
  assert.deepEqual(await attempt(NO_DELETE, readable), ["leak", "fine", "fine"]);
});

test("removing the numbers or the guests protects nobody", async (t) => {
  const { desk, player, app } = await practiceDesk(t);
  await player.putAppAcl(app, NO_DELETE);
  await player.putFieldAcl(app, fieldRights({ phone: "NONE" }));
  desk.practice.state.apps[app].records[desk.progress.ids[2]][FIELD.phone].value = "";
  await player.publish(app);
  assert.deepEqual(await feelings(desk), ["gone", "fine", "fine"]);
  await player.deleteRecords(app, [desk.progress.ids[5]]);
  assert.deepEqual(await feelings(desk), ["fine", "fine", "missing"]);
  assert.equal((await desk.state()).code, null);
});

test("the clock, starting over, and a restarted container", async (t) => {
  const data = directory(t);
  const { desk, player, app } = await practiceDesk(t, data);
  assert.equal((await desk.state()).clock.elapsed, null);
  assert.equal(desk.begin(), true);
  const { startedAt } = desk.progress;
  desk.begin();
  assert.equal(desk.progress.startedAt, startedAt, "a second start does not wind the clock back");
  await player.putAppAcl(app, NO_DELETE);
  await player.publish(app);
  await player.deleteRecords(app, desk.progress.ids.slice(0, 2));

  const { desk: resumed } = await practiceDesk(t, data);
  assert.equal(resumed.progress.startedAt, startedAt);
  assert.deepEqual(await feelings(resumed), ["fine", "fine", "missing"]);

  await resumed.reset();
  assert.equal(resumed.progress.app, app, "the same app, not another one");
  assert.deepEqual(await feelings(resumed), ["leak", "risk", "nameless"]);
  const { screen, clock } = await resumed.state();
  assert.equal(clock.elapsed, null);
  assert.deepEqual(screen.guests.map(({ phone }) => phone), GUESTS.map(({ phone }) => phone));
});

test("the code differs per run and nothing else is accepted", async (t) => {
  const { desk } = await practiceDesk(t);
  assert.notEqual(smileCode("a"), smileCode("b"));
  for (const wrong of ["", "TC{smile_}", smileCode("another"), null, 7, { toString: () => smileCode(SEED) }])
    assert.equal(desk.verify(wrong), false);
});

test("the visitor's login cannot read the staff's, and the staff cannot change settings", async (t) => {
  const { desk, app } = await practiceDesk(t);
  assert.ok(!JSON.stringify(await desk.state()).includes("uketsuke"));
  await assert.rejects(desk.staff.putAppAcl(app, NO_DELETE), { status: 403 });
  await assert.rejects(desk.staff.publish(app), { status: 403 });
  const records = await desk.staff.records(app);
  assert.ok(records.every((record) => !(FIELD.name in record)), "a hidden value is never sent");
});
