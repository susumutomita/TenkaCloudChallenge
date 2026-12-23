// The desk owns everything a participant must not hold: the logins, the seed and the verdict.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { judge, lookAs, screens } from "./judge.mjs";
import { KintoneClient, KintoneError, tenantOrigin } from "./kintone.mjs";
import { PracticeKintone, practiceServer } from "./practice.mjs";
import { provision, STEPS } from "./provision.mjs";
import {
  initialAppRights,
  leakCode,
  people,
  practicePassword,
  receipts,
  sameText,
  VIEWERS,
} from "./roster.mjs";

/** The practice login the participant's browser uses. Public on purpose: it opens nothing else. */
export const PRACTICE_PLAYER = { login: "tantou", password: "practice" };
const PRACTICE_ADMIN = "desk";
const PRACTICE_NAMES = {
  desk: "点検デスク",
  tantou: "あなた（アプリ担当）",
  haruka: "はるか",
  kenta: "けんた",
  misaki: "みさき",
};
const REAL_KEYS = [
  "KINTONE_ADMIN_USER",
  "KINTONE_ADMIN_PASSWORD",
  "KINTONE_PLAYER_USER",
  ...VIEWERS.flatMap(({ id }) => [
    `KINTONE_${id.toUpperCase()}_USER`,
    `KINTONE_${id.toUpperCase()}_PASSWORD`,
  ]),
];

/** `undefined` = practice server. Half a configuration is an error, never a silent fallback. */
export function realTenant(env) {
  const given = ["KINTONE_BASE_URL", ...REAL_KEYS].filter((key) => env[key]?.trim());
  if (given.length === 0) return undefined;
  const missing = ["KINTONE_BASE_URL", ...REAL_KEYS].filter((key) => !given.includes(key));
  if (missing.length > 0) throw new Error(`Missing for a real tenant: ${missing.join(", ")}`);
  const viewers = Object.fromEntries(
    VIEWERS.map(({ id }) => [
      id,
      {
        login: env[`KINTONE_${id.toUpperCase()}_USER`].trim(),
        password: env[`KINTONE_${id.toUpperCase()}_PASSWORD`],
      },
    ]),
  );
  const tenant = {
    baseUrl: tenantOrigin(env.KINTONE_BASE_URL),
    admin: { login: env.KINTONE_ADMIN_USER.trim(), password: env.KINTONE_ADMIN_PASSWORD },
    player: env.KINTONE_PLAYER_USER.trim(),
    viewers,
  };
  const logins = [tenant.admin.login, tenant.player, ...Object.values(viewers).map((v) => v.login)];
  if (new Set(logins.slice(1)).size !== logins.length - 1 || logins.slice(2).includes(logins[0]))
    throw new Error("The player and the three viewers must be four different kintone users.");
  return tenant;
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
    this.phase = "preparing";
    this.progress = this.progressFile.read() ?? { done: [] };
  }

  async start() {
    if (this.tenant) this.#connectTenant();
    else await this.#startPractice();
    try {
      this.progress = await provision({
        admin: this.admin,
        seed: this.seed,
        logins: this.logins,
        appName: `社員名簿 ${practicePassword(this.seed, "app-name").slice(0, 6)}`,
        saved: this.progress,
        save: (progress) => {
          this.progress = progress;
          this.progressFile.write(progress);
        },
        ...(this.pollMs ? { pollMs: this.pollMs } : {}),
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
  close() {
    this.server?.close();
  }

  #connectTenant() {
    const { baseUrl, admin, player, viewers } = this.tenant;
    this.admin = new KintoneClient({ baseUrl, ...admin, timeoutMs: 15_000 });
    this.eyes = Object.fromEntries(
      Object.entries(viewers).map(([id, login]) => [id, new KintoneClient({ baseUrl, ...login })]),
    );
    this.logins = {
      admin: admin.login,
      player,
      ...Object.fromEntries(Object.entries(viewers).map(([id, { login }]) => [id, login])),
    };
  }
  async #startPractice() {
    const login = (name) => ({
      login: name,
      name: PRACTICE_NAMES[name],
      password: practicePassword(this.seed, name),
    });
    this.practice = new PracticeKintone({
      users: [
        { ...login(PRACTICE_ADMIN), creator: true },
        { ...PRACTICE_PLAYER, name: PRACTICE_NAMES[PRACTICE_PLAYER.login] },
        ...VIEWERS.map(({ id }) => login(id)),
      ],
      saved: this.practiceFile.read(),
      persist: (state) => this.practiceFile.write(state),
    });
    this.server = practiceServer(this.practice);
    await new Promise((resolve, reject) => {
      this.server.once("error", reject);
      this.server.listen(this.practicePort, "0.0.0.0", resolve);
    });
    const baseUrl = `http://127.0.0.1:${this.server.address().port}`;
    const client = (name) => new KintoneClient({ baseUrl, ...login(name) });
    this.admin = client(PRACTICE_ADMIN);
    this.eyes = Object.fromEntries(VIEWERS.map(({ id }) => [id, client(id)]));
    this.logins = {
      admin: PRACTICE_ADMIN,
      player: PRACTICE_PLAYER.login,
      ...Object.fromEntries(VIEWERS.map(({ id }) => [id, id])),
    };
  }

  // ---- looking and judging ---------------------------------------------------------------------

  get seeded() {
    return people(this.seed).map((person, index) => ({
      id: this.progress.recordIds[index],
      person,
    }));
  }
  async #look() {
    const ids = this.progress.recordIds;
    const looks = await Promise.all(
      VIEWERS.map(async ({ id }) => [id, await lookAs(this.eyes[id], this.progress.app, ids)]),
    );
    return Object.fromEntries(looks);
  }
  /** On a real tenant several open tabs share one look every two seconds. */
  async observe() {
    const maxAge = this.tenant ? 2_000 : 0;
    if (!this.observation || Date.now() - this.observation.at >= maxAge) {
      const looking = this.#look();
      this.observation = { at: Date.now(), looking };
      looking.catch(() => {
        this.observation = undefined;
      });
    }
    return this.observation.looking;
  }

  async state() {
    const base = { mode: this.mode, phase: this.phase, steps: STEPS, done: this.progress.done };
    if (this.phase !== "ready") return { ...base, failure: this.failure };
    const looks = await this.observe();
    const passed = judge(looks, this.seeded, this.logins);
    const stamps = receipts(this.seed);
    return {
      ...base,
      ...(this.tenant
        ? {
            appUrl: `${this.tenant.baseUrl}/k/${this.progress.app}/`,
            settingsUrl: `${this.tenant.baseUrl}/k/admin/app/flow?app=${this.progress.app}`,
            player: this.tenant.player,
          }
        : { app: this.progress.app, login: PRACTICE_PLAYER }),
      screens: screens(looks, this.seeded),
      stamps: Object.fromEntries(
        Object.entries(stamps).map(([id, stamp]) => [id, passed[id] ? stamp : null]),
      ),
    };
  }

  reset() {
    if (!this.practice || this.phase !== "ready") return false;
    this.practice.reset(this.progress.app, initialAppRights(this.logins));
    return true;
  }

  /** `undefined` = no such checkpoint. Throws when the app cannot be read, so no one is penalized. */
  async verify(checkpointId, submission) {
    const answer = typeof submission === "string" ? submission.trim() : "";
    if (checkpointId === "find-the-memo") return sameText(answer, leakCode(this.seed));
    const stamps = receipts(this.seed);
    if (!Object.hasOwn(stamps, checkpointId)) return undefined;
    if (!sameText(answer, stamps[checkpointId])) return false;
    if (this.phase !== "ready") throw new Error("The app is not ready");
    return judge(await this.#look(), this.seeded, this.logins)[checkpointId];
  }
}
