import assert from "node:assert/strict";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { test } from "node:test";
import { STEPS } from "../local/desk/prepare.mjs";
import { webServer } from "../local/web/server.mjs";
import { TEXT } from "../local/web/public/text.js";

test("both languages say the same things, for every step and every feeling", () => {
  const shape = (value) =>
    value && typeof value === "object"
      ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, shape(inner)]))
      : typeof value;
  assert.deepEqual(shape(TEXT.en), shape(TEXT.ja));
  assert.deepEqual(Object.keys(TEXT.ja.steps), STEPS);
  // The keys reception.test.mjs shows the desk to send.
  assert.deepEqual(Object.values(TEXT.ja.say).map((lines) => Object.keys(lines)), [
    ["leak", "gone", "fine"],
    ["risk", "fine"],
    ["closed", "missing", "nameless", "readonly", "fine"],
  ]);
});

test("the participant's image carries no answers and no way to compute them", () => {
  const dockerfile = readFileSync(new URL("../local/Dockerfile", import.meta.url), "utf8");
  const web = dockerfile.slice(dockerfile.indexOf("AS web"), dockerfile.indexOf("AS desk"));
  assert.deepEqual(web.match(/^COPY .*/gmu), ["COPY web/ ./"]);
  // Such a line is looked up on the network at every build, so a venue without Internet cannot start.
  assert.doesNotMatch(dockerfile, /^#\s*syntax\s*=/mu);
  for (const file of ["server.mjs", "public/app.js", "public/text.js"]) {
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
  for (const path of ["/api/begin", "/api/reset"]) {
    assert.equal((await get(path, { method: "POST" })).status, 403);
    assert.equal((await get(path, { method: "POST", headers: { "X-Aruaru": "1" } })).status, 200);
  }
  for (const path of ["/verify", "/state", "/server.mjs", "/..%2fserver.mjs", "/public/app.js"])
    assert.equal((await get(path)).status, 404, path);
  assert.deepEqual(seen, ["GET /state", "POST /begin", "POST /reset"]);
});
