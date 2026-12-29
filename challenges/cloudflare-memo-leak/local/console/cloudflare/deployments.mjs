import { readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { query, runner } from "./runner.mjs";

export function deployments({ directory, starter, database, binding, setup }) {
  const file = join(directory, "deployments.json");
  let history = [];
  const live = () => history.at(-1);
  const list = () => history.map(({ version, at }) => ({ version, at })).reverse();
  const install = source => runner("PUT", "/worker", {
    source, vars: {}, d1: [{ database, binding }],
  });

  async function save(next) {
    await writeFile(file + ".new", JSON.stringify(next));
    await rename(file + ".new", file);
    history = next;
  }

  async function deploy(source) {
    await install(source);
    try {
      await save([...history, { version: history.length + 1, at: new Date().toISOString(), source }]);
      return live();
    } catch (error) {
      await install(live().source);
      throw error;
    }
  }

  async function reset() {
    await runner("DELETE", "/state");
    await install(starter);
    await query(database, setup);
    await save([{ version: 1, at: new Date().toISOString(), source: starter }]);
    return live();
  }

  async function init() {
    try {
      history = JSON.parse(await readFile(file, "utf8"));
    } catch (error) {
      if (error.code === "ENOENT") return reset();
      throw error;
    }
    await install(live().source);
  }

  async function rollback(version) {
    const found = history.find(entry => entry.version === version);
    if (!found) throw Object.assign(new Error("Unknown version"), { status: 404 });
    return deploy(found.source);
  }
  return { init, live, list, deploy, rollback, reset };
}
