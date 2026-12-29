import { expect, test } from "bun:test";
import { createRequire } from "node:module";
import { assertForBrowsers, finishedFiles, withFunctions } from "./build-battles";

const files = (await finishedFiles()).filter(({ path }) => path.endsWith(".js"));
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
  for (const module of ["battles/stackstack/portal/StatusPanel.tsx", "node_modules/yaml/index.js", "README.md"])
    expect(() => assertForBrowsers(battle, [module])).toThrow("nobody reviewed");
});

test("grow-your-service previews rules without the year generator or reducer", () => {
  const path = "battles/grow-your-service";
  assertForBrowsers(path, [`${path}/game/src/rules.ts`]);
  for (const name of ["year", "reducer"])
    expect(() => assertForBrowsers(path, [`${path}/game/src/${name}.ts`])).toThrow("only for the host");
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

test("a function in a template is its own file, in ASCII", () => {
  const before = "      Code:\n        # Written by `make build` from desk.py.\n        ZipFile: |\n          old\n\n          old\n  Next:\n";
  const after = withFunctions(before, (name) => (name === "desk.py" ? 'A = "窓口 𠮷"\n\nB = 1\n' : ""));
  expect(after).toBe(
    before.replace("          old\n\n          old\n", '          A = "\\u7a93\\u53e3 \\U00020bb7"\n\n          B = 1\n'),
  );
  expect(withFunctions(after.replaceAll("make build", "hand"), () => "")).toContain("u7a93");
});
