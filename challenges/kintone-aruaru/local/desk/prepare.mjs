// Builds the reception app, slips included, through the REST API: the same way on a real tenant and
// on the practice server. Every finished step is saved, so a restarted container goes on with the
// same app, and starting over reuses it: kintone has no public API that deletes an app.
import {
  appRights,
  forgottenFieldRights,
  formFields,
  guestRecords,
  publishedFieldRights,
} from "./reception.mjs";

export const STEPS = ["create", "form", "publish", "guests", "forget"];

/**
 * @param client    KintoneClient of the login that owns the app
 * @param managers  logins that may change the app's settings, that owner included
 * @param saved     { done: string[], app?, ids? }
 * @param save      called with a copy after every step
 */
export async function prepare({ client, managers, appName, saved, save, pollMs }) {
  const progress = structuredClone(saved);
  const run = {
    create: async () => {
      progress.app = String((await client.createApp(appName)).app);
    },
    form: async () => {
      const present = await client.previewFields(progress.app);
      const missing = Object.entries(formFields()).filter(([code]) => !Object.hasOwn(present, code));
      if (missing.length > 0) await client.addFields(progress.app, Object.fromEntries(missing));
      await client.putAppAcl(progress.app, appRights(managers));
      await client.putFieldAcl(progress.app, publishedFieldRights(managers));
    },
    publish: () => client.publish(progress.app, { pollMs }),
    guests: async () => {
      const old = await client.records(progress.app);
      if (old.length > 0)
        await client.deleteRecords(
          progress.app,
          old.map((record) => record.$id.value),
        );
      progress.ids = (await client.addRecords(progress.app, guestRecords())).ids.map(String);
    },
    forget: () => client.putFieldAcl(progress.app, forgottenFieldRights(managers)),
  };
  for (const step of STEPS) {
    if (progress.done.includes(step)) continue;
    await run[step]();
    progress.done.push(step);
    save(structuredClone(progress));
  }
  return progress;
}
