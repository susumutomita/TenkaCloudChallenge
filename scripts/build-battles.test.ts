import { expect, test } from "bun:test";
import { createRequire } from "node:module";
import { assertForBrowsers, finishedFiles } from "./build-battles";

const files = await finishedFiles();
const battle = "battles/crypto-battle";

test("a panel takes only what participants may read", () => {
  assertForBrowsers(battle, [
    `${battle}/portal/StatusPanel.tsx`,
    `${battle}/game/src/ladder.ts`,
    "runtimes/battle/panel.js",
    "node_modules/react-dom/client.js",
  ]);
  for (const module of ["reducer", "fixtures", "prng"].map((name) => `${battle}/game/src/${name}.ts`))
    expect(() => assertForBrowsers(battle, [module])).toThrow("only for the host");
  expect(() => assertForBrowsers("battles/forensic-casebook", ["battles/forensic-casebook/game/fixtures.ts"])).toThrow(
    "only for the host",
  );
  for (const module of ["battles/stackstack/portal/StatusPanel.tsx", "node_modules/yaml/index.js", "README.md"])
    expect(() => assertForBrowsers(battle, [module])).toThrow("nobody reviewed");
});

test("a finished file needs nothing but what the host gives it", () => {
  expect(files.map(({ path }) => path)).toContain(`${battle}/portal/panels.js`);
  for (const { path, text } of files) {
    const imports = new Bun.Transpiler({ loader: "js" }).scanImports(text).map(({ path: name }) => name);
    const allowed = path.endsWith("/coordination/plugin.js") ? ["node:crypto"] : [];
    expect(imports.filter((name) => !allowed.includes(name))).toEqual([]);
  }
});

test("a finished plugin has the rules of its match", () => {
  const plugins = files.filter(({ path }) => path.endsWith("/coordination/plugin.js"));
  expect(plugins.length).toBeGreaterThan(0);
  for (const { text } of plugins) {
    const module = { exports: {} as Record<string, Record<string, unknown>> };
    new Function("exports", "require", "module", text)(module.exports, createRequire(import.meta.url), module);
    for (const hook of ["initialState", "validateOp", "applyOp", "projectForTeam"])
      expect(typeof module.exports.default?.[hook]).toBe("function");
  }
});
