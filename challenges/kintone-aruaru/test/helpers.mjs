import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Desk, PRACTICE_PLAYER } from "../local/desk/desk.mjs";
import { KintoneClient } from "../local/desk/kintone.mjs";
import { appRights, FIELD } from "../local/desk/reception.mjs";

export const SEED = "test-seed";
export const MANAGER = PRACTICE_PLAYER.login;

export function directory(t) {
  const path = mkdtempSync(join(tmpdir(), "aruaru-"));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  return path;
}
/** A desk on the practice server, plus the client a visitor's browser would be. */
export async function practiceDesk(t, dataDirectory = directory(t)) {
  const desk = new Desk({ seed: SEED, dataDirectory, practicePort: 0, pollMs: 1 });
  await desk.start();
  t.after(() => desk.close());
  const baseUrl = `http://127.0.0.1:${desk.server.address().port}`;
  return { desk, app: desk.progress.app, player: new KintoneClient({ baseUrl, ...PRACTICE_PLAYER }) };
}

/** Field permissions where everybody has the given access and the managers keep everything. */
export const fieldRights = (access, managers = [MANAGER]) =>
  Object.entries(access).map(([field, accessibility]) => ({
    code: FIELD[field],
    entities: [
      ...managers.map((code) => ({ accessibility: "WRITE", entity: { type: "USER", code } })),
      { accessibility, entity: { type: "GROUP", code: "everyone" } },
    ],
  }));
export const everybody = (change, managers = [MANAGER]) =>
  appRights(managers).map((row) => (row.entity.type === "GROUP" ? { ...row, ...change } : row));
export const feelings = async (desk) => Object.values((await desk.state()).people);
