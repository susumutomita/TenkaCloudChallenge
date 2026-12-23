import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { test } from "node:test";
import { webServer } from "../local/web/server.mjs";
import { reaction } from "../local/web/public/reaction.js";
import { TEXT } from "../local/web/public/text.js";
import { formFields, people } from "../local/desk/roster.mjs";
import { STEPS } from "../local/desk/provision.mjs";
import {
  applyFields,
  everyone,
  memoRights,
  owner,
  practiceDesk,
  SEED,
  user,
} from "./helpers.mjs";

const keys = async (desk) => {
  const { screens } = await desk.state();
  return screens.map((screen) => reaction(screen).key);
};

test("what the colleagues say follows the settings", async (t) => {
  const run = await practiceDesk(t);
  const says = async (rights) => {
    await applyFields(run, rights);
    return keys(run.desk);
  };
  assert.deepEqual(await keys(run.desk), ["leak", "leak", "hrOverreach"]);
  assert.deepEqual(await says(memoRights(everyone("NONE"))), ["ownHidden", "ownHidden", "hrBlind"]);
  const hrFirst = memoRights(user("misaki", "READ"), owner("WRITE"), everyone("NONE"));
  assert.deepEqual(await says(hrFirst), ["fine", "fine", "hrLocked"]);
  const ownerFirst = memoRights(owner("WRITE"), user("misaki", "READ"), everyone("NONE"));
  assert.deepEqual(await says(ownerFirst), ["fine", "fine", "hrFine"]);
  const names = [{ code: "氏名", entities: [everyone("NONE")] }];
  assert.deepEqual(await says(names), ["hidden", "hidden", "hidden"]);
});

test("both languages say the same things, and every value on the roster has an English form", () => {
  const shape = (value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, shape(inner)]))
      : typeof value;
  const { fields, values, memoCode, ...english } = TEXT.en;
  const { fields: _fields, values: _values, ...japanese } = TEXT.ja;
  assert.deepEqual(shape(english), shape(japanese));
  assert.deepEqual(Object.keys(TEXT.ja.steps), STEPS);
  for (const code of Object.keys(formFields())) assert.ok(fields[code], code);
  for (const person of people(SEED)) {
    for (const value of [person.name, person.team, person.today, person.skill])
      assert.ok(values[value], value);
    assert.ok(values[person.memo] ?? memoCode("TC{x}"), person.memo);
  }
});

test("the participant's image carries no answers and no way to compute them", () => {
  const dockerfile = readFileSync(new URL("../local/Dockerfile", import.meta.url), "utf8");
  const web = dockerfile.slice(dockerfile.indexOf("AS web"), dockerfile.indexOf("AS desk"));
  assert.deepEqual(web.match(/^COPY .*/gmu), ["COPY web/ ./"]);
  // Such a line is looked up on the network at every build, so a venue without Internet cannot start.
  assert.doesNotMatch(dockerfile, /^#\s*syntax\s*=/mu);
  for (const file of ["server.mjs", "public/app.js", "public/reaction.js", "public/text.js"]) {
    const source = readFileSync(new URL(`../local/web/${file}`, import.meta.url), "utf8");
    assert.doesNotMatch(source, /FLAG_SEED|KINTONE_|createHmac|TC\{\w/u, file);
  }
});

test("the page is served with a strict policy and forwards only the desk's public routes", async (t) => {
  const seen = [];
  const desk = createServer((request, response) => {
    seen.push(`${request.method} ${request.url}`);
    response.setHeader("Content-Type", "application/json").end("{}");
  }).listen(0, "127.0.0.1");
  await once(desk, "listening");
  const origin = `http://127.0.0.1:${desk.address().port}`;
  const web = webServer({ deskUrl: origin, practiceUrl: origin }).listen(0, "127.0.0.1");
  await once(web, "listening");
  t.after(() => {
    web.close();
    desk.close();
  });
  const get = (path, init) => fetch(`http://127.0.0.1:${web.address().port}${path}`, init);
  const page = await get("/");
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-security-policy"), /script-src 'self'/u);
  assert.doesNotMatch(await page.text(), /<script(?![^>]*src=)|\son\w+=|style="/u);
  assert.equal((await get("/api/state")).status, 200);
  assert.equal((await get("/api/reset", { method: "POST" })).status, 403);
  assert.equal((await get("/api/reset", { method: "POST", headers: { "X-Open-Roster": "1" } })).status, 200);
  for (const path of ["/verify", "/state", "/server.mjs", "/..%2fserver.mjs", "/public/app.js"])
    assert.equal((await get(path)).status, 404, path);
  assert.deepEqual(seen, ["GET /state", "POST /reset"]);
});
