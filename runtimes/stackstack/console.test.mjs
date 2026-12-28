import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const running = [];
after(() => running.forEach((server) => server.kill()));

const free = () =>
  new Promise((done) => {
    const probe = createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => done(port));
    });
  });

/** The board of one scenario, as a participant's browser reaches it. */
async function board(scenario) {
  const [port, verify] = [await free(), await free()];
  const dir = mkdtempSync(`${tmpdir()}/stackstack-`);
  const server = spawn(process.execPath, ["server.mjs"], {
    cwd: `${root}runtimes/stackstack/app`,
    env: {
      PATH: process.env.PATH,
      SCENARIO: scenario,
      CHALLENGE_PORT: String(port),
      VERIFY_PORT: String(verify),
      FLAG_SEED: "test",
      APP_OVERRIDE_DIR: dir,
      RECOVER_STATE_DIR: dir,
    },
    stdio: "ignore",
  });
  running.push(server);
  const at = (path) => `http://127.0.0.1:${port}${path}`;
  for (let tries = 0; tries < 100; tries += 1) {
    if (await fetch(at("/healthz")).then(() => true, () => false)) return at;
    await new Promise((done) => setTimeout(done, 50));
  }
  throw new Error(`${scenario} did not start`);
}

const problems = readdirSync(`${root}challenges`).filter((id) => id.startsWith("stackstack-"));

for (const id of problems) {
  const scenario = id.replace("stackstack-", "");
  test(`${id}: the API console runs every call of the problem`, async () => {
    const at = await board(scenario);
    const source = readFileSync(`${root}runtimes/stackstack/app/scenarios/${scenario}.mjs`, "utf8");
    const routes = [...source.matchAll(/^ {2}"((?:GET|POST|PUT|PATCH|DELETE) \/[^"]*)":/gm)].map(([, route]) => route);
    const text = readFileSync(`${root}challenges/${id}/metadata.json`, "utf8");
    // `GET /api/draft?id=...` and the like: the calls the instructions and hints name.
    const named = [...text.matchAll(/`(GET|POST|PUT|PATCH|DELETE) (\/[\w/.-]+)[^`]*`/g)].map(([, method, path]) => `${method} ${path}`);
    const answer = (route) => fetch(at(route.split(" ")[1]), { signal: AbortSignal.timeout(20_000) });
    for (const lang of ["ja", "en"]) {
      const { paths, components } = await (await fetch(at(`/openapi.json?lang=${lang}`))).json();
      const entry = (route) => paths[route.split(" ")[1]]?.[route.split(" ")[0].toLowerCase()];
      for (const route of new Set([...routes, ...named])) {
        if (entry(route)) continue;
        assert.ok(route.startsWith("GET "), `${lang}: ${route} is missing`);
        const type = (await answer(route)).headers.get("content-type");
        assert.match(type, /^text\/html/, `${lang}: ${route} is missing`);
      }
      const signedIn = Object.values(paths).flatMap((calls) => Object.values(calls)).some((call) => call.security);
      assert.equal(signedIn, components !== undefined);
    }
  });
}

test("stackstack-defend: the policy is answered with the form of a rule", async () => {
  const at = await board("defend");
  const answer = await fetch(at("/api/policy"));
  assert.equal(answer.status, 200);
  const { grammar } = await answer.json();
  assert.deepEqual(grammar.effect, ["allow", "deny"]);
  assert.deepEqual(grammar.actions, ["read", "publish"]);
});
