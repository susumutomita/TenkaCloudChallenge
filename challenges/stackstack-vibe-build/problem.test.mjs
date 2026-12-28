import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { checks, rules } from "./local/app/rules.mjs";

const metadata = JSON.parse(readFileSync(new URL("metadata.json", import.meta.url), "utf8"));
const free = () =>
  new Promise((done) => {
    const probe = createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => done(port));
    });
  });

let app;
let page;
let scorer;
before(async () => {
  const [port, verify] = [await free(), await free()];
  app = spawn(process.execPath, ["server.mjs"], {
    cwd: fileURLToPath(new URL("local/app", import.meta.url)),
    env: { PATH: process.env.PATH, CHALLENGE_PORT: String(port), VERIFY_PORT: String(verify) },
    stdio: "ignore",
  });
  page = `http://127.0.0.1:${port}`;
  scorer = `http://127.0.0.1:${verify}`;
  for (let tries = 0; tries < 100; tries += 1) {
    if (await fetch(`${scorer}/healthz`).then(({ ok }) => ok, () => false)) return;
    await new Promise((done) => setTimeout(done, 50));
  }
  throw new Error("the app did not start");
});
after(() => app.kill());

const save = async (source) => (await fetch(`${page}/api/source`, { method: "PUT", body: source })).json();
const check = async (lang = "en") => (await (await fetch(`${page}/api/selfcheck?lang=${lang}`)).json()).checks;
const submit = async (checkpointId, submission) =>
  (await fetch(`${scorer}/verify`, { method: "POST", body: JSON.stringify({ checkpointId, submission }) })).json();
const failed = (results) => results.filter(({ receipt }) => !receipt).map(({ id }) => id);

const line = Object.fromEntries(rules.map(({ id, example }) => [id, example]));
/** An implementation made of the examples that the page shows, so that following them works. */
const good = `
const text = (value) => ((text) => ${line.R9}.replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;"))(String(value));
export function search({ query, posts }) {
  const q = typeof query === "string" ? query.trim() : "";
  ${line.R1}
  ${line.R2}
  let matches = [];
  for (const post of posts) {
    ${line.R6}
    if (!(${line.R5} || ${line.R5.replace("title", "body")})) continue;
    ${line.R4}
  }
  if (matches.length === 0) ${line.R8}
  matches = ${line.R7};
  ${line.R3}
}
export function renderResults({ query, matches }) {
  return "<p>" + text(query) + "</p>" + matches.map((post) => "<p>" + text(post.title) + " " + text(post.author) + "</p>").join("");
}`;

test("the app and the problem page name the same checks", () => {
  const named = (list, label) => list.map((entry) => [entry.id, entry[label]]);
  assert.deepEqual(named(checks, "ja"), named(metadata.scoring.checks, "label"));
  assert.deepEqual(named(checks, "en"), named(metadata.i18n.en.checks, "label"));
});

test("the first code passes no check, and every reason names a rule in both languages", async () => {
  for (const lang of ["ja", "en"]) {
    const results = await check(lang);
    assert.equal(failed(results).length, checks.length);
    for (const { rules: named, wrong, examples } of results) assert.ok(named.length && wrong && examples.length);
  }
});

test("the examples of the page add up to a right answer, and its receipts are accepted", async () => {
  assert.equal((await save(good)).error, null);
  const results = await check();
  assert.deepEqual(failed(results), []);
  for (const { id, receipt } of results) assert.deepEqual(await submit(id, ` ${receipt}\n`), { checkpointId: id, correct: true });
  assert.equal((await submit(results[0].id, results[1].receipt)).correct, false);
  assert.equal((await submit(results[0].id, "TC{no}")).correct, false);
  assert.equal((await submit("constructor", "x")).error, "unknown_checkpoint");

  await fetch(`${page}/api/source`, { method: "DELETE" });
  assert.equal((await submit(results[0].id, results[0].receipt)).correct, false, "a receipt does not outlive the code");
});

const slips = [
  ["the term is not refused when it is empty", line.R1, "", ["search-bad-queries"]],
  ["64 characters are refused", "q.length > 64", "q.length >= 64", ["search-bad-queries"]],
  ["only the title is searched", ` || ${line.R5.replace("title", "body")}`, "", ["search-answers", "search-bad-queries", "drafts-withheld", "results-are-text"]],
  ["upper and lower case differ", "q.toLowerCase()", "q", ["search-order"]],
  ["everything is published", line.R6, "", ["drafts-withheld"]],
  ["the withheld posts leak beside matches", "body: { query: q, matches } }", "body: { query: q, matches, debug: posts } }", ["drafts-withheld"]],
  ["the list is cut before it is sorted", line.R7, "matches.slice(0, 10).sort((a, b) => b.id - a.id)", ["search-order"]],
  ["no match is an error", line.R8, "return { status: 404, body: { error: 'none' } };", ["search-order", "results-are-text"]],
  ["symbols are deleted", 'replaceAll("<", "&lt;")', 'replaceAll("<", "")', ["results-are-text"]],
  ["the author is not escaped", "text(post.author)", "post.author", ["results-are-text"]],
  ["the term is not escaped", "text(query)", "query", ["results-are-text"]],
  ["nothing is returned", "for (const post of posts)", "for (const post of [])", checks.map(({ id }) => id)],
];
for (const [name, from, to, expected] of slips) {
  test(`found: ${name}`, async () => {
    const source = good.replaceAll(from, to);
    assert.notEqual(source, good);
    assert.equal((await save(source)).error, null);
    assert.deepEqual(failed(await check()), expected);
  });
}

test("search is checked while renderResults does not run", async () => {
  for (const [from, to] of [
    ["export function renderResults", "function renderResults"],
    ['return "<p>" + text(query)', "return missing + text(query)"],
  ]) {
    assert.match((await save(good.replace(from, to))).error, /renderResults|missing/);
    assert.deepEqual(failed(await check()), ["results-are-text"]);
  }
});

test("code that cannot run says why, and the app goes on", async () => {
  assert.match((await save("const a = 1;\nconst b = ;")).error, /^SyntaxError.*line 2/);
  assert.match((await save("export function search() {}")).error, /renderResults/);
  await save(good.replace("let matches = [];", "for (;;) {}"));
  assert.match((await (await fetch(`${page}/api/search?q=a`)).json()).detail, /did not answer/);
  await save(good.replace("let matches = [];", "process.exit();"));
  assert.match((await (await fetch(`${page}/api/search?q=a`)).json()).detail, /ended/);
  await save(good);
  assert.deepEqual(failed(await check()), []);
});
