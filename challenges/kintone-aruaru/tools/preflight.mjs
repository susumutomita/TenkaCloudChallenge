#!/usr/bin/env node
// Organizer's check of a real kintone before the event. Uses the same code as the exercise.
//
//   node tools/preflight.mjs          log in as both users, change nothing
//   node tools/preflight.mjs --full   also build one app, fix it step by step, compare the faces
//
// --full leaves that app in kintone: there is no public API that deletes an app.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Desk, realTenant } from "../local/desk/desk.mjs";
import { KintoneClient } from "../local/desk/kintone.mjs";
import { appRights, forgottenFieldRights, FIELD } from "../local/desk/reception.mjs";

export async function preflight({ env, full = false, log = console.log, pollMs }) {
  const tenant = realTenant(env);
  if (!tenant) throw new Error("KINTONE_* is not set: there is no kintone to check.");
  const { baseUrl, manager, staff } = tenant;
  for (const login of [manager, staff]) {
    await new KintoneClient({ baseUrl, ...login }).apps();
    log(`ok   ${login.login} can log in`);
  }
  if (!full) return;

  const dataDirectory = mkdtempSync(join(tmpdir(), "aruaru-preflight-"));
  try {
    const desk = new Desk({ seed: `preflight-${Date.now()}`, env, dataDirectory, pollMs });
    await desk.start();
    const { app } = desk.progress;
    if (desk.phase !== "ready")
      throw new Error(`The app was not prepared: ${desk.failure} (app ${app ?? "none"})`);
    const { settingsUrl } = await desk.state();
    log(`ok   app ${app} is ready. Open its settings in a browser once: ${settingsUrl}`);

    const noDelete = appRights(desk.managers).map((row) =>
      row.entity.type === "GROUP" ? { ...row, recordDeletable: false } : row,
    );
    const phoneOnly = forgottenFieldRights(desk.managers).filter(({ code }) => code === FIELD.phone);
    const stages = [
      ["as delivered", undefined, "leak, risk, nameless"],
      ["published", () => {}, "fine, risk, nameless"],
      ["deleting taken away", () => desk.builder.putAppAcl(app, noDelete), "fine, fine, nameless"],
      ["everything fixed", () => desk.builder.putFieldAcl(app, phoneOnly), "fine, fine, fine"],
    ];
    for (const [name, change, expected] of stages) {
      if (change) {
        await change();
        await desk.builder.publish(app, { pollMs });
        desk.observation = undefined;
      }
      const got = Object.values((await desk.observe()).people).join(", ");
      if (got !== expected) throw new Error(`"${name}": expected ${expected}; kintone gave ${got}`);
      log(`ok   ${name}: ${got}`);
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
