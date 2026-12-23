import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Desk, PRACTICE_PLAYER } from "../local/desk/desk.mjs";
import { KintoneClient } from "../local/desk/kintone.mjs";
import { FIELD } from "../local/desk/roster.mjs";

export const SEED = "test-seed";
export const MEMO = FIELD.memo;

/** A desk on the practice server, plus the client a participant's browser would be. */
export async function practiceDesk(t, { seed = SEED, dataDirectory } = {}) {
  const directory = dataDirectory ?? mkdtempSync(join(tmpdir(), "open-roster-"));
  const desk = new Desk({ seed, dataDirectory: directory, practicePort: 0, pollMs: 1 });
  await desk.start();
  t.after(() => {
    desk.close();
    if (!dataDirectory) rmSync(directory, { recursive: true, force: true });
  });
  const player = new KintoneClient({
    baseUrl: `http://127.0.0.1:${desk.server.address().port}`,
    ...PRACTICE_PLAYER,
  });
  return { desk, player, app: desk.progress.app, directory };
}

export const user = (code, accessibility) => ({ accessibility, entity: { type: "USER", code } });
export const owner = (accessibility) => ({
  accessibility,
  entity: { type: "FIELD_ENTITY", code: FIELD.owner },
});
export const everyone = (accessibility) => ({
  accessibility,
  entity: { type: "GROUP", code: "everyone" },
});

export async function applyFields({ player, app }, rights) {
  await player.putFieldAcl(app, rights);
  await player.deploy(app);
}
export const memoRights = (...entities) => [{ code: MEMO, entities }];

export async function gates(desk) {
  const { stamps } = await desk.state();
  return { protect: stamps["protect-memos"] !== null, owner: stamps["return-to-owner"] !== null };
}
