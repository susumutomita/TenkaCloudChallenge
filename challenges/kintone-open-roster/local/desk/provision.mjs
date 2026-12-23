// Builds one roster app through the REST API, the same way on the practice server and on a real
// tenant. Every finished step is saved, so a restarted container continues instead of creating a
// second app: kintone has no public API that deletes an app.
import { formFields, formRecords, initialAppRights } from "./roster.mjs";

export const STEPS = ["create", "fields", "permissions", "publish", "records"];

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function publish(admin, app, { pollMs, deadlineMs }) {
  await admin.deploy(app);
  const deadline = Date.now() + deadlineMs;
  for (;;) {
    const status = await admin.deployStatus(app);
    if (status === "SUCCESS") return;
    if (status !== "PROCESSING") throw new Error(`App deployment ended as ${String(status)}`);
    if (Date.now() > deadline) throw new Error("App deployment did not finish in time");
    await pause(pollMs);
  }
}

/**
 * @param admin   KintoneClient of the organizer login
 * @param saved   { done: string[], app?, recordIds? }
 * @param save    persists the same object after every step
 */
export async function provision({
  admin,
  seed,
  logins,
  appName,
  saved = { done: [] },
  save = () => {},
  pollMs = 1_000,
  deadlineMs = 90_000,
}) {
  const progress = structuredClone(saved);
  const run = {
    create: async () => {
      const { app } = await admin.createApp(appName);
      progress.app = String(app);
    },
    fields: () => admin.addFields(progress.app, formFields()),
    permissions: () =>
      admin.putAppAcl(
        progress.app,
        initialAppRights({ admin: logins.admin, player: logins.player }),
      ),
    publish: () => publish(admin, progress.app, { pollMs, deadlineMs }),
    records: async () => {
      const { ids } = await admin.addRecords(progress.app, formRecords(seed, logins));
      progress.recordIds = ids.map(String);
    },
  };
  for (const step of STEPS) {
    if (progress.done.includes(step)) continue;
    await run[step]();
    progress.done.push(step);
    save(structuredClone(progress));
  }
  return progress;
}
