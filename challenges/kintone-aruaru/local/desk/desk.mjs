// The desk prepares the app, looks at it, keeps the clock and answers /verify. It is the only part
// that holds the logins and the seed.
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { KintoneClient, KintoneError, tenantOrigin } from "./kintone.mjs";
import { PracticeKintone, practiceServer } from "./practice.mjs";
import { prepare, STEPS } from "./prepare.mjs";
import { look, sameText, smileCode, staffPassword } from "./reception.mjs";

/** The practice login the participant's browser uses. Public on purpose: it opens nothing else. */
export const PRACTICE_PLAYER = { login: "kanri", password: "practice" };
const PRACTICE_STAFF = "uketsuke";
const REQUIRED = [
  "KINTONE_BASE_URL",
  "KINTONE_USER",
  "KINTONE_PASSWORD",
  "KINTONE_STAFF_USER",
  "KINTONE_STAFF_PASSWORD",
];
/** A real tenant counts requests per app and day, so look often only while somebody plays. */
const FRESH_MS = { playing: 3_000, waiting: 30_000 };

/** `undefined` = practice server. Half a configuration is an error, never a silent fallback. */
export function realTenant(env) {
  const has = (key) => Boolean(env[key]?.trim());
  if (![...REQUIRED, "KINTONE_PLAYER_USER"].some(has)) return undefined;
  const missing = REQUIRED.filter((key) => !has(key));
  if (missing.length > 0) throw new Error(`Missing for a real kintone: ${missing.join(", ")}`);
  const manager = { login: env.KINTONE_USER.trim(), password: env.KINTONE_PASSWORD };
  const staff = { login: env.KINTONE_STAFF_USER.trim(), password: env.KINTONE_STAFF_PASSWORD };
  const player = env.KINTONE_PLAYER_USER?.trim() || manager.login;
  if ([manager.login, player].includes(staff.login))
    throw new Error("KINTONE_STAFF_USER must be a different kintone user from the others.");
  return { baseUrl: tenantOrigin(env.KINTONE_BASE_URL), manager, staff, player };
}

function jsonFile(path) {
  return {
    read() {
      try {
        return JSON.parse(readFileSync(path, "utf8"));
      } catch (error) {
        if (error.code === "ENOENT") return undefined;
        throw error;
      }
    },
    write(value) {
      writeFileSync(`${path}.next`, JSON.stringify(value), { mode: 0o600 });
      renameSync(`${path}.next`, path);
    },
  };
}

export class Desk {
  constructor({ seed, env = {}, dataDirectory, practicePort = 8090, pollMs }) {
    if (!seed) throw new Error("FLAG_SEED is required");
    this.seed = seed;
    this.practicePort = practicePort;
    this.pollMs = pollMs;
    this.tenant = realTenant(env);
    this.mode = this.tenant ? "kintone" : "practice";
    mkdirSync(dataDirectory, { recursive: true });
    this.progressFile = jsonFile(join(dataDirectory, `${this.mode}-progress.json`));
    this.practiceFile = jsonFile(join(dataDirectory, "practice.json"));
    // The name tells apps apart in a real tenant's list, where several teams have one each.
    this.progress = this.progressFile.read() ?? {
      done: [],
      name: `イベント受付 ${randomBytes(2).toString("hex")}`,
    };
    this.phase = "preparing";
  }

  async start() {
    const { baseUrl, manager, staff, player } = this.tenant ?? (await this.#startPractice());
    this.manager = new KintoneClient({ baseUrl, ...manager });
    this.staff = new KintoneClient({ baseUrl, ...staff });
    this.builder = new KintoneClient({ baseUrl, ...manager, timeoutMs: 15_000 });
    this.managers = [...new Set([manager.login, player])];
    await this.#prepare();
  }
  close() {
    this.server?.close();
  }

  async #startPractice() {
    const staff = { login: PRACTICE_STAFF, password: staffPassword(this.seed) };
    this.practice = new PracticeKintone({
      users: [{ ...PRACTICE_PLAYER, creator: true }, staff],
      saved: this.practiceFile.read(),
      persist: (state) => this.practiceFile.write(state),
    });
    this.server = practiceServer(this.practice);
    await new Promise((resolve, reject) => {
      this.server.once("error", reject);
      this.server.listen(this.practicePort, "0.0.0.0", resolve);
    });
    return {
      baseUrl: `http://127.0.0.1:${this.server.address().port}`,
      manager: PRACTICE_PLAYER,
      staff,
      player: PRACTICE_PLAYER.login,
    };
  }
  #save(change) {
    this.progress = { ...this.progress, ...change };
    this.progressFile.write(this.progress);
  }
  async #prepare() {
    this.phase = "preparing";
    this.failure = undefined;
    this.observation = undefined;
    try {
      await prepare({
        client: this.builder,
        managers: this.managers,
        appName: this.progress.name,
        saved: this.progress,
        save: (progress) => this.#save(progress),
        pollMs: this.pollMs,
      });
      this.phase = "ready";
    } catch (error) {
      this.phase = "failed";
      this.failure =
        error instanceof KintoneError
          ? `${error.status} ${error.code}`
          : (error.cause?.code ?? error.name);
      console.error(`preparing the app failed after [${this.progress.done}]:`, this.failure);
    }
  }

  /** Put this app, and only this app, back to its slips. Also how to try again after a failure. */
  reset() {
    if (this.phase === "preparing") return undefined;
    const done = this.progress.done.includes("create") ? ["create"] : [];
    this.#save({ done, startedAt: null, finishedAt: null });
    return this.#prepare();
  }
  begin() {
    if (this.phase !== "ready") return false;
    if (!this.progress.startedAt) {
      this.#save({ startedAt: Date.now() });
      this.observation = undefined;
    }
    return true;
  }

  /** Open screens share one look, for as long as it is fresh. */
  async observe() {
    const { startedAt, finishedAt } = this.progress;
    const fresh = FRESH_MS[startedAt && !finishedAt ? "playing" : "waiting"];
    if (!this.observation || !this.tenant || Date.now() - this.observation.at >= fresh) {
      const { manager, staff } = this;
      const { app, ids } = this.progress;
      const started = { at: Date.now(), looking: look({ manager, staff, app, ids }) };
      this.observation = started;
      started.looking.catch(() => {
        if (this.observation === started) this.observation = undefined;
      });
    }
    const { observation } = this;
    const seen = await observation.looking;
    // A look that began before somebody started over says nothing about the new round.
    if (this.observation === observation && !this.progress.finishedAt)
      if (Object.values(seen.people).every((feeling) => feeling === "fine")) {
        const now = Date.now();
        this.#save({ startedAt: this.progress.startedAt ?? now, finishedAt: now });
      }
    return seen;
  }

  async state() {
    const base = { mode: this.mode, phase: this.phase, steps: STEPS, done: this.progress.done };
    if (this.phase !== "ready") return { ...base, failure: this.failure };
    const seen = await this.observe();
    const { app, startedAt = null, finishedAt = null } = this.progress;
    return {
      ...base,
      ...seen,
      app,
      clock: { elapsed: startedAt ? (finishedAt ?? Date.now()) - startedAt : null, finishedAt },
      code: finishedAt ? smileCode(this.seed) : null,
      ...(this.tenant
        ? {
            settingsUrl: `${this.tenant.baseUrl}/k/admin/app/flow?app=${app}`,
            player: this.tenant.player,
          }
        : { login: PRACTICE_PLAYER }),
    };
  }

  /** The code exists only on a page where all three smiled, so it is the whole proof. */
  verify(submission) {
    return typeof submission === "string" && sameText(submission.trim(), smileCode(this.seed));
  }
}
