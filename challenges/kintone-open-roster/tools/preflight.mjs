#!/usr/bin/env node
// Organizer's check of a real kintone tenant before the event. Uses the same code as the desk.
//
//   node tools/preflight.mjs          log in as every configured user, change nothing
//   node tools/preflight.mjs --full   also build one app, solve it, and compare the verdicts
//
// --full leaves that app in the tenant: kintone has no public API that deletes an app.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Desk, realTenant } from "../local/desk/desk.mjs";
import { KintoneClient } from "../local/desk/kintone.mjs";
import { FIELD } from "../local/desk/roster.mjs";

const CHECKPOINTS = ["protect-memos", "return-to-owner"];
const row = (type, code, accessibility) => ({ accessibility, entity: { type, code } });

export async function preflight({ env, full = false, log = console.log, pollMs }) {
  const tenant = realTenant(env);
  if (!tenant) throw new Error("No KINTONE_* variable is set: there is no tenant to check.");
  const logins = { admin: tenant.admin, ...tenant.viewers };
  for (const [role, login] of Object.entries(logins)) {
    await new KintoneClient({ baseUrl: tenant.baseUrl, ...login }).apps();
    log(`ok   ${role} can log in`);
  }
  log(`--   ${tenant.player} (the visitor's user) has to be tried by hand in a browser`);
  if (!full) return;

  const dataDirectory = mkdtempSync(join(tmpdir(), "open-roster-preflight-"));
  try {
    const seed = `preflight-${Date.now()}`;
    const desk = new Desk({ seed, env, dataDirectory, ...(pollMs ? { pollMs } : {}) });
    await desk.start();
    if (desk.phase !== "ready")
      throw new Error(`The app was not prepared: ${desk.failure} (app ${desk.progress.app ?? "none"})`);
    const { app } = desk.progress;
    log(`ok   app ${app} is ready: ${tenant.baseUrl}/k/${app}/`);

    const hr = row("USER", tenant.viewers.misaki.login, "READ");
    const owner = row("FIELD_ENTITY", FIELD.owner, "WRITE");
    const everyone = row("GROUP", "everyone", "NONE");
    const stages = [
      ["as delivered", undefined, [false, false]],
      ["HR only", [hr, everyone], [true, false]],
      ["owner, then HR", [owner, hr, everyone], [true, true]],
    ];
    for (const [name, entities, expected] of stages) {
      if (entities) {
        await desk.admin.putFieldAcl(app, [{ code: FIELD.memo, entities }]);
        await desk.admin.deploy(app);
        while ((await desk.admin.deployStatus(app)) === "PROCESSING")
          await new Promise((done) => setTimeout(done, pollMs ?? 1_000));
        desk.observation = undefined;
      }
      const { stamps } = await desk.state();
      const got = CHECKPOINTS.map((id) => stamps[id] !== null);
      if (got.join() !== expected.join())
        throw new Error(`"${name}": expected ${expected}, the tenant gave ${got} (app ${app})`);
      log(`ok   ${name}: ${CHECKPOINTS.map((id, index) => `${id}=${got[index]}`).join(" ")}`);
    }
    log(`--   delete app ${app} by hand when you no longer need it`);
  } finally {
    rmSync(dataDirectory, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  preflight({ env: process.env, full: process.argv.includes("--full") }).catch((error) => {
    console.error(`NG   ${error.message}`);
    process.exitCode = 1;
  });
}
