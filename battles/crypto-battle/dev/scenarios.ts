import { scoreItemInputs } from "../game/src/score-steal.fixture.ts";
import { STREAMING_ORDER_CONFIG } from "../game/src/reducer.ts";
import { artifactFields } from "../game/src/ledger-codec.ts";
import { storedTeamId } from "../game/src/ledger-codec.ts";
import { exposedKeyPositions } from "../game/src/ladder.ts";
/**
 * Issue #644: the deterministic starting positions the harness can jump to.
 *
 * A UI change is usually about ONE moment of the match — an empty board, a
 * ledger with shares on it, the instant after a ROTATE, the read-only end
 * screen. Waiting 25 minutes of wall clock to reach each one is why UI work on
 * this Battle was slow.
 *
 * Every scenario below is reached by REPLAYING REAL OPS through the real
 * reducer, never by hand-assembling a `CryptoBattleState`. That is the whole
 * design constraint: a hand-built state can express a position the game's own
 * rules can never produce, and then the UI gets tuned against a board that
 * cannot happen. Here, if the rules cannot reach a position, the scenario
 * cannot either — {@link buildScenario} throws rather than fake it.
 *
 * Ops are built through `../game/src/playtest.ts`'s `buildLeakOp` /
 * `buildProveSudokuOp` / `buildHuntOp`, the same builders the committed vertical
 * playtest fixture uses. `buildHuntOp` in particular takes only a
 * `CryptoBattleProjection`, so even the HUNT that seeds the "after a successful
 * hunt" position is built from public information — the harness cannot
 * shortcut through `state.teams[target].secret` even when setting itself up.
 *
 * The clock is scenario time in ms since match start (the reducer's
 * `eventNowMs`), never wall clock — so the same scenario name always produces
 * byte-identical state.
 */

import {
  buildClearingOp,
  buildFheOp,
  buildHuntOp,
  buildLeakOp,
  buildMpcOp,
  buildProveSudokuOp,
  buildRotateOp,
} from "../game/src/playtest.ts";
import { initialState, projectForTeam, tick } from "../game/src/reducer.ts";
import type {
  CryptoBattleConfig,
  CryptoBattleOp,
  CryptoBattleState,
} from "../game/src/types.ts";
import { createMatch, dispatch, type MatchHost } from "./host.ts";

export const DEV_EVENT_ID = "local-dev-644";
export const DEV_TEAMS: readonly [string, string] = ["alpha", "bravo"];

/**
 * A 25-minute match, same scaling as the committed vertical playtest fixture
 * (`../game/src/vertical-playtest-fixture.ts`'s `VERTICAL_CONFIG`): the clock
 * and contract cadence shrink, `threshold` / `shareCount` / `scores` do not,
 * because neither the Shamir math nor the scoring is time-scaled.
 *
 * Deliberately the same numbers as that fixture rather than a third set: a
 * harness that ran on its own private tuning would give UI work a different
 * board from the one the committed playtest reasons about.
 */
export const DEV_CONFIG: Partial<CryptoBattleConfig> = {
  matchDurationMs: 25 * 60_000,
  phaseBoundaries: {
    buildToPressureMs: 8 * 60_000,
    pressureToEndgameMs: 18 * 60_000,
  },
  contractIntervalMs: 60_000,
  contractTtlMs: 4 * 60_000,
  rushContractTtlMs: 2 * 60_000,
  rotateCooldownMs: 3 * 60_000,
};

export const SCENARIO_IDS = [
  "score-item",
  "waiting",
  "streaming",
  "enigma-order",
  "rsa-decrypt-order",
  "ecdsa-order",
  "ec-order",
  "anamorphic-order",
  "anamorphic-decrypt-order",
  "anamorphic-probability-order",
  "stark-order",
  "io-order",
  "snark-order",

  "schnorr-lightning",
  "fresh",
  "hint-booster",
  "lightning",
  "vigenere",
  "rsa",
  "rotor",
  "ledger-filling",
  "fhe-order",
  "fhe-legacy",
  "mpc-order",
  "rps-order",
  "rps-reuse",
  "hunt-reachable",
  "pi-reuse",
  "after-rotate",
  "ended",
] as const;
export type ScenarioId = (typeof SCENARIO_IDS)[number];

export interface ScenarioCopy {
  readonly ja: string;
  readonly en: string;
}

export const SCENARIO_LABELS: Readonly<Record<ScenarioId, ScenarioCopy>> = {
  "score-item": {ja:"AWSの鍵で復号してアイテムを獲得",en:"Decrypt with an AWS key to acquire an item"},
  "enigma-order": {ja:"エニグマ — 一桁の往復配線",en:"Enigma — one-digit return path"},
  "rsa-decrypt-order": {ja:"RSA復号 — 秘密鍵で一桁に戻す",en:"RSA decryption — recover one digit"},
  "ecdsa-order": {ja:"ECDSA — 署名の2個を計算",en:"ECDSA — compute a signature pair"},
  waiting: {
    ja: "デプロイ直後 — まだ誰も始めていない",
    en: "Just deployed — nobody has started it",
  },
  "snark-order": {ja:"SNARK — 計算と配線の不正を見つける",en:"SNARK — check gates and wires"},

  "schnorr-lightning": {ja:"Schnorr — ライトニングを使って証明する",en:"Schnorr — prove with lightning"},
  "anamorphic-decrypt-order": {ja:"アナモルフィック — 復号だけ",en:"Anamorphic — decryption only"},
  "anamorphic-probability-order": {ja:"アナモルフィック — 確率だけ",en:"Anamorphic — probability only"},
  "anamorphic-order": {ja:"アナモルフィック暗号 — 通常復号と隠れたビット",en:"Anamorphic — ordinary message and hidden bit"},
  "stark-order": {ja:"STARK — 実行表と折り畳みを検査",en:"STARK — trace and fold"},
  "io-order": {ja:"iO — 同じ機能と公開分布を比べる",en:"iO — compare functions and distributions"},
  "ec-order": {ja:"楕円曲線 — 7で割った余りで2点を足す",en:"Elliptic curve — add two points modulo7"},
  streaming: { ja: "新設定 — 間隔に変化・回答は3分", en: "Current pacing — varying arrivals, answer within 3m" },
  fresh: {
    ja: "開始直後 — Order が出たところ",
    en: "Just started — first Orders issued",
  },
  "rotor": { ja: "Rotor — 公開パケットと同じ4文字・通常5分TTL", en: "Rotor — fresh participant packet; standard five-minute TTL" },
  "rsa": { ja: "RSA — 最大域 n77/e7/m9・通常5分TTL", en: "RSA — maximum n77/e7/m9; standard five-minute TTL" },
  "vigenere": { ja: "Vigenère — bravo の3位置が公開済み・通常5分TTL", en: "Vigenère — bravo exposed three positions; standard five-minute TTL" },
  "lightning": { ja: "終盤のライトニング — 1題の計算正解を2倍", en: "Endgame lightning — double one calculation reward" },
  "hint-booster": { ja: "終盤のヒント支援 — 通常90分設定で残り10分", en: "Endgame hint support — 10 minutes left, standard 90-minute match" },
  "ledger-filling": {
    ja: "中盤 — LEAK と PROVE が Ledger に並ぶ",
    en: "Midgame — LEAK and PROVE side by side on the Ledger",
  },
  "fhe-legacy": {ja:"旧試合の暗号配送 — 19桁の数値", en:"Legacy encrypted delivery — 19-digit values"},
  "fhe-order": {
    ja: "暗号文のまま足す Order が開いている状態",
    en: "An encrypted-addition Order is open",
  },
  "rps-reuse": { ja: "じゃんけんの使い回し — bravo の次の手を予測", en: "RPS reuse — predict bravo’s next hand" },
  "rps-order": { ja: "相手とじゃんけん — まだ両者とも封じていない", en: "Rock-paper-scissors — neither team has sealed" },
  "mpc-order": {
    ja: "覆面つき小計の Order が開いている状態",
    en: "A masked-subtotal Order is open",
  },
  "hunt-reachable": {
    ja: "alpha の share が threshold 枚そろった状態",
    en: "alpha has leaked threshold-many shares",
  },
  "pi-reuse": {
    ja: "alpha が同じ付け替えで3回証明した — 解が復元できる",
    en: "alpha proved three times with one relabelling — the solution is recoverable",
  },
  "after-rotate": {
    ja: "alpha が ROTATE した直後 — 世代が変わる",
    en: "Right after alpha ROTATEd — the generation changed",
  },
  ended: {
    ja: "試合終了 — read-only",
    en: "Match over — read-only",
  },
};

/** Scenario setup counts real public shares; the participant readiness cards use the same public boundary. */
function distinctCurrentGenerationShareCount(
  state: CryptoBattleState,
  targetTeamId: string,
): number {
  const target = state.teams[targetTeamId];
  if (!target) return 0;
  // [Issue #679] `state.publicLedger` holds the compact persisted form
  // (`StoredArtifact`, see ../game/src/ledger-codec.ts) -- `k`/`tm`/`g`/`i`
  // below are that form's own field names.
  const indices = new Set<number>();
  for (const artifact of state.publicLedger.map(artifactFields)) {
    if (artifact.k !== "share") continue;
    if (storedTeamId(artifact, state.teams) !== targetTeamId) continue;
    if (artifact.g !== target.generation) continue;
    indices.add(artifact.i);
  }
  return indices.size;
}

/** The team's own open contracts, oldest first. */
function openContractIds(state: CryptoBattleState, teamId: string): readonly string[] {
  return state.contracts
    .filter((contract) => contract.teamId === teamId && contract.status === "open")
    .map((contract) => contract.id);
}

interface Driver {
  readonly host: MatchHost;
  nowMs: number;
  advance(byMs: number): void;
  play(teamId: string, op: CryptoBattleOp): boolean;
}

function makeDriver(config: Partial<CryptoBattleConfig> = DEV_CONFIG, matchSecret?: string, item = false): Driver {
  const host = createMatch({ eventId: DEV_EVENT_ID, teamIds: DEV_TEAMS, ...(matchSecret === undefined ? {} : { matchSecret }), ...(item ? {deploymentInputs:scoreItemInputs(DEV_TEAMS)} : {}) }, config);
  const driver: Driver = {
    host,
    nowMs: 0,
    advance(byMs) {
      driver.nowMs += byMs;
      host.state = tick(host.state, driver.nowMs);
    },
    /**
     * Returns whether the reducer accepted the op. Callers that REQUIRE the op
     * check the result and throw — a scenario that silently skipped a move it
     * meant to make would hand the UI a position it does not describe, which is
     * the same class of lie as a hand-built state.
     */
    play(teamId, op) {
      const result = dispatch(host.state, teamId, op);
      if (!result.ok) return false;
      host.state = result.state;
      host.version += 1;
      return true;
    },
  };
  host.state = tick(host.state, 0);
  return driver;
}

function mustPlay(driver: Driver, teamId: string, op: CryptoBattleOp, what: string): void {
  if (!driver.play(teamId, op)) {
    throw new Error(`scenario setup could not ${what}: the reducer rejected the op`);
  }
}

/** LEAK every currently-open contract for `teamId`. Returns how many landed. */
function leakOpenContracts(driver: Driver, teamId: string): number {
  let leaked = 0;
  for (const contractId of openContractIds(driver.host.state, teamId)) {
    if (driver.play(teamId, buildLeakOp(contractId))) leaked += 1;
  }
  return leaked;
}

/**
 * [Issue #645] Serve any open FHE / MPC Orders for `teamId`.
 *
 * Uses the same `buildFheOp` / `buildMpcOp` a participant's script would, off
 * the team's own projection — so a scenario reaches its position by playing the
 * game rather than by writing a state that looks like it was played.
 */
function serveComputationOrders(driver: Driver, teamId: string): number {
  let served = 0;
  const prime = driver.host.state.config.prime;
  for (const order of projectForTeam(driver.host.state, teamId).myContracts) {
    if (order.status !== "open") continue;
    const op =
      order.task.kind === "homomorphic-sum"
        ? buildFheOp(order, prime)
        : order.task.kind === "masked-total"
          ? buildMpcOp(order, prime)
          : undefined;
    if (op && driver.play(teamId, op)) served += 1;
  }
  return served;
}

/**
 * [Issue #709] Make `teamId` PROVE three times with ONE relabelling.
 *
 * The careless prover is one argument to the shipped builder: `pi` is normally
 * chosen fresh from the vault's used list, and passing a fixed one is the
 * mistake written out. This is a dev-harness fixture whose whole purpose is
 * to let an author see the consequence on screen -- three opened groups
 * sharing a tag, and the sudoku HUNT card lighting up for bravo.
 */
function proveThriceWithOneRelabelling(driver: Driver, teamId: string): boolean {
  const FIXED_PI = [2, 3, 4, 1] as const;
  let proved = 0;
  for (let round = 0; round < 12 && proved < 3; round += 1) {
    for (const order of projectForTeam(driver.host.state, teamId).myContracts) {
      if (proved >= 3) break;
      if (order.status !== "open" || !order.allowedMethods.includes("prove")) continue;
      const vault = projectForTeam(driver.host.state, teamId).vault;
      if (driver.play(teamId, buildProveSudokuOp(vault, order.id, FIXED_PI))) proved += 1;
    }
    if (proved < 3) driver.advance(60_000);
  }
  return proved >= 3;
}

/** PROVE the oldest open contract for `teamId` that accepts PROVE, with a fresh relabelling. */
function proveOldestContract(driver: Driver, teamId: string): boolean {
  const projection = projectForTeam(driver.host.state, teamId);
  const order = projection.myContracts.find(
    (c) => c.status === "open" && c.allowedMethods.includes("prove"),
  );
  if (!order) return false;
  // [Issue #709] `buildProveSudokuOp` reads the vault's used list and picks a
  // relabelling not yet spent, so a scenario that reaches a "PROVE happened"
  // position reached it the way a careful participant would.
  return driver.play(teamId, buildProveSudokuOp(projection.vault, order.id));
}

/**
 * Advance minute by minute, leaking alpha's contracts and proving bravo's,
 * until `stop` is satisfied or the budget runs out.
 *
 * Iterating rather than scripting fixed moves is what keeps the scenarios
 * honest against `fixtures.ts`: which share index a contract asks for is
 * derived from the seed, so "leak three contracts" does not reliably produce
 * three DISTINCT indices. The loop asks the state, it does not assume.
 */
/**
 * [Issue #645] Advance the clock WITHOUT anyone serving their Orders.
 *
 * The Order-showcase scenarios need a belt with an unserved Order on it; using
 * `playUntil` would clear the very Order they exist to display.
 */
function playUntilRaw(
  driver: Driver,
  stop: (state: CryptoBattleState) => boolean,
  budgetMinutes: number,
): boolean {
  for (let minute = 0; minute < budgetMinutes; minute += 1) {
    if (stop(driver.host.state)) return true;
    driver.advance(60_000);
  }
  return stop(driver.host.state);
}

function playUntil(
  driver: Driver,
  stop: (state: CryptoBattleState) => boolean,
  budgetMinutes: number,
): boolean {
  for (let minute = 0; minute < budgetMinutes; minute += 1) {
    leakOpenContracts(driver, "alpha");
    proveOldestContract(driver, "bravo");
    // [Issue #645] Both teams also serve their FHE / MPC Orders, so a mid-match
    // scenario shows the ledger every method actually produces.
    serveComputationOrders(driver, "alpha");
    serveComputationOrders(driver, "bravo");
    if (stop(driver.host.state)) return true;
    driver.advance(60_000);
  }
  return stop(driver.host.state);
}

export interface Scenario {
  readonly id: ScenarioId;
  readonly host: MatchHost;
  /** Scenario time (ms since match start) the position was reached at. */
  readonly nowMs: number;
}

export function buildScenario(id: ScenarioId): Scenario {
  const driver = makeDriver(id === "fhe-legacy" ? {...DEV_CONFIG, prime:"2305843009213693951"} : (id === "score-item" || id === "enigma-order" || id === "rsa-decrypt-order" || id === "ecdsa-order" || id === "streaming" || id === "ec-order" || id === "anamorphic-order" || id === "anamorphic-decrypt-order" || id === "anamorphic-probability-order" || id === "stark-order" || id === "io-order" || id === "snark-order" || id === "schnorr-lightning") ? STREAMING_ORDER_CONFIG : id === "hint-booster" || id === "lightning" || id === "vigenere" || id === "rsa" || id === "rotor" ? {} : DEV_CONFIG, id === "rotor" ? "rotor-reader-5279136" : id === "rsa" ? "rsa-max-110" : id === "anamorphic-order" ? "anamorphic-encrypt-0" : id === "anamorphic-probability-order" ? "anamorphic-probability-0" : id === "schnorr-lightning" ? "schnorr-lightning-0" : id === "snark-order" ? "snark-order-0" : undefined, id === "score-item");

  switch (id) {
    case "score-item": {
      for(let i=0;i<90;i++) {
        driver.advance(10_000);
        // Real answers establish target points; this setup does not mint scores.
        for(const team of DEV_TEAMS) {
          const projection = projectForTeam(driver.host.state, team);
          for (const candidate of projection.myContracts) {
            if (candidate.status !== "open" || ["ssm-decrypt", "reveal-share", "zk-sudoku", "rps-duel"].includes(candidate.task.kind)) continue;
            const answer = buildClearingOp(candidate, projection.vault, projection.prime);
            if (answer) driver.play(team, answer);
          }
          const order=driver.host.state.contracts.find(c=>c.teamId===team && c.status==="open" && c.allowedMethods.includes("leak"));
          if(order)driver.play(team,{kind:"leak",contractId:order.id});
        }
        if(DEV_TEAMS.every(team=>driver.host.state.contracts.some(c=>c.teamId===team&&c.status==="open"&&c.task.kind==="ssm-decrypt")))break;
      }
      if(!driver.host.state.contracts.some(c=>c.task.kind==="ssm-decrypt"&&c.status==="open"))throw new Error("Item scenario did not reach its Order");
      break;
    }

    // [Issue #677] The screen a deployed match shows before anyone plays: no
    // Orders, no clock, one button. `makeDriver` starts the match because every
    // other position here is a match in progress, so this one unwinds that.
    case "waiting":
      driver.host.state = initialState({ eventId: DEV_EVENT_ID, teamIds: DEV_TEAMS }, DEV_CONFIG);
      break;

    case "enigma-order":
    case "rsa-decrypt-order":
    case "ecdsa-order": {
      const kind=id==="enigma-order"?"enigma-encrypt":id==="rsa-decrypt-order"?"rsa-decrypt":"ecdsa-sign";
      for(let i=0;i<100;i++){
        if(driver.host.state.contracts.some(c=>c.teamId==="alpha"&&c.status==="open"&&c.task.kind===kind))break;
        driver.advance(30000);
        if(i===99)throw new Error(`no ${kind} worksheet reached`);
      }
      break;
    }
    case "snark-order": {
      for(let t=0;t<=1_200_000;t+=30_000){driver.advance(30_000);if(driver.host.state.contracts.some(c=>c.teamId==="alpha"&&c.status==="open"&&c.task.kind==="snark-constraints"))break;}
      if(!driver.host.state.contracts.some(c=>c.teamId==="alpha"&&c.status==="open"&&c.task.kind==="snark-constraints"))throw new Error("no SNARK worksheet reached");
      break;
    }
    case "schnorr-lightning": {
      driver.advance(60 * 60_000);
      for (let i=0;i<30;i++) {
        const view=projectForTeam(driver.host.state,"alpha");
        if(view.lightning?.status === "available" && view.myContracts.some(c=>c.status === "open" && c.schnorr && !c.allowedMethods.includes("leak"))) break;
        driver.advance(30_000);
        if(i===29) throw new Error("no Schnorr lightning order reached");
      }
      break;
    }
    case "anamorphic-order":
    case "anamorphic-decrypt-order":
    case "anamorphic-probability-order": {
      const exercise=id==="anamorphic-decrypt-order"?"decrypt":id==="anamorphic-probability-order"?"probability":"encrypt";
      for(let i=0;i<150;i++) {
        if(driver.host.state.contracts.some(c=>c.teamId==="alpha"&&c.status==="open"&&c.task.kind==="anamorphic-rejection"&&c.task.exercise===exercise))break;
        driver.advance(30_000);
        if(i===149)throw new Error("no anamorphic worksheet reached");
      }
      break;
    }
    case "stark-order": {
      for(let i=0;i<150;i++) {
        if(driver.host.state.contracts.some(c=>c.teamId==="alpha"&&c.status==="open"&&c.task.kind==="stark-trace"))break;
        driver.advance(30_000);
        if(i===149)throw new Error("no STARK worksheet reached");
      }
      break;
    }
    case "io-order": {
      for(let i=0;i<150;i++) {
        if(driver.host.state.contracts.some(c=>c.teamId==="alpha"&&c.status==="open"&&c.task.kind==="io-equivalence"))break;
        driver.advance(30_000);
        if(i===149)throw new Error("no iO worksheet reached");
      }
      break;
    }
    case "ec-order": {
      for(let i=0;i<150;i++) {
        const found=driver.host.state.contracts.some(c=>c.teamId==="alpha"&&c.status==="open"&&c.task.kind==="ec-add"&&c.task.left&&c.task.right&&c.task.left[0]!==c.task.right[0]);
        if(found)break;
        serveComputationOrders(driver, "alpha");
        driver.advance(30_000);
        if(i===149)throw new Error("no EC worksheet reached");
      }
      break;
    }
    case "streaming":
    case "fresh":
      break;

    case "rotor":
      driver.advance(36 * 60_000);
      mustPlay(driver, "bravo", { kind: "leak", contractId: "bravo-c43" }, "publish the fresh Rotor reader pair");
      serveComputationOrders(driver, "bravo");
      break;

    case "rsa":
      driver.advance(61 * 60_000);
      break;

    case "vigenere": {
      // Keep the normal match clock/cadence. Only bravo's public LEAK moves
      // prepare the opponent's worksheet; alpha's current Order stays open.
      driver.advance(31 * 60_000);
      let covered = false;
      for (let i = 0; i < 6; i++) {
        if (i > 0) driver.advance(5 * 60_000);
        const orders = projectForTeam(driver.host.state, "bravo").myContracts.filter(c => c.status === "open" && c.task.kind === "caesar-shift" && c.task.rung === "vigenere");
        for (const order of orders) mustPlay(driver, "bravo", { kind: "leak", contractId: order.id }, "expose a Vigenère key position");
        const pairs = projectForTeam(driver.host.state, "alpha").publicLedger.filter(a => a.kind === "cipher-pair" && a.rung === "vigenere" && a.teamId === "bravo").filter(a => a.kind === "cipher-pair");
        if (exposedKeyPositions(pairs, "vigenere").length === 3) { covered = true; break; }
      }
      if (!covered) throw new Error("vigenere scenario lacks three public positions");
      break;
    }

    case "lightning":
    case "hint-booster":
      driver.advance(59 * 60_000);
      serveComputationOrders(driver, "bravo");
      driver.advance(60_000);
      if (projectForTeam(driver.host.state, "alpha").hintBooster?.status !== "active"
        || projectForTeam(driver.host.state, "bravo").hintBooster?.status !== "ineligible") {
        throw new Error("scenario hint-booster must support alpha only");
      }
      if (id === "lightning") {
        driver.advance(60_000);
        if (projectForTeam(driver.host.state, "alpha").lightning?.status !== "available") throw new Error("lightning scenario must award alpha a card");
      }
      break;

    case "ledger-filling": {
      // One LEAK and one PROVE on the ledger is the minimum that shows the
      // contrast the UI exists to teach: a share went public, a proof did not.
      if (
        !playUntil(
          driver,
          (state) =>
            state.publicLedger.map(artifactFields).some((a) => a.k === "share") &&
            state.publicLedger.map(artifactFields).some((a) => a.k === "sudoku-reveal"),
          10,
        )
      ) {
        throw new Error("scenario 'ledger-filling' never reached a mixed ledger");
      }
      break;
    }

    case "fhe-legacy":
    case "fhe-order": {
      // Stop as soon as an encrypted-addition Order is on alpha's belt, without
      // serving it -- the point of this position is to SHOW the Order.
      if (
        !playUntilRaw(
          driver,
          (state) =>
            state.contracts.some(
              (c) => c.teamId === "alpha" && c.status === "open" && c.task.kind === "homomorphic-sum",
            ),
          10,
        )
      ) {
        throw new Error("scenario 'fhe-order' never saw an open homomorphic-sum Order");
      }
      break;
    }

    case "rps-reuse": {
      for (let round = 0; round < 3; round++) {
        if (!playUntilRaw(driver, state => state.contracts.some(c => c.teamId === "bravo" && c.status === "open" && c.task.kind === "rps-duel"), 10)) throw new Error("rps-reuse scenario did not reach a duel");
        const a = driver.host.state.contracts.find(c => c.teamId === "alpha" && c.status === "open" && c.task.kind === "rps-duel")!;
        const b = driver.host.state.contracts.find(c => c.teamId === "bravo" && c.status === "open" && c.task.kind === "rps-duel")!;
        // Fixed teaching choices, driven through the real commitment gates.
        const bHand = round === 0 ? 1 : round === 1 ? 3 : 2;
        mustPlay(driver, "bravo", {kind:"rps-commit",contractId:b.id,commitment:round===0?2:round===1?9:8}, "seal bravo");
        if (round === 2) break;
        mustPlay(driver, "alpha", {kind:"rps-commit",contractId:a.id,commitment:13}, "seal alpha");
        mustPlay(driver, "bravo", {kind:"rps-open",contractId:b.id,hand:bHand,randomness:2}, "open bravo");
        mustPlay(driver, "alpha", {kind:"rps-open",contractId:a.id,hand:1,randomness:1}, "open alpha");
        driver.advance(DEV_CONFIG.contractIntervalMs!);
      }
      break;
    }
    case "rps-order": {
      if (!playUntilRaw(driver, state => state.contracts.some(c => c.teamId === "alpha" && c.status === "open" && c.task.kind === "rps-duel"), 10)) {
        throw new Error("scenario 'rps-order' never saw a paired duel");
      }
      break;
    }
    case "mpc-order": {
      if (
        !playUntilRaw(
          driver,
          (state) =>
            state.contracts.some(
              (c) => c.teamId === "alpha" && c.status === "open" && c.task.kind === "masked-total",
            ),
          10,
        )
      ) {
        throw new Error("scenario 'mpc-order' never saw an open masked-total Order");
      }
      break;
    }

    case "pi-reuse": {
      if (!proveThriceWithOneRelabelling(driver, "alpha")) {
        throw new Error("scenario 'pi-reuse' could not get three proofs under one relabelling");
      }
      break;
    }

    case "hunt-reachable": {
      const threshold = driver.host.state.config.threshold;
      if (
        !playUntil(
          driver,
          (state) => distinctCurrentGenerationShareCount(state, "alpha") >= threshold,
          20,
        )
      ) {
        throw new Error(
          `scenario 'hunt-reachable' never reached ${threshold} distinct alpha shares`,
        );
      }
      break;
    }

    case "after-rotate": {
      const threshold = driver.host.state.config.threshold;
      if (
        !playUntil(
          driver,
          (state) => distinctCurrentGenerationShareCount(state, "alpha") >= threshold,
          20,
        )
      ) {
        throw new Error("scenario 'after-rotate' could not reach a hunt-worthy ledger first");
      }
      // bravo actually hunts, so the board shows a real -penalty / +bonus and a
      // real `huntedGenerations` entry rather than a rotate out of nowhere.
      const bravoView = projectForTeam(driver.host.state, "bravo");
      const huntOp = buildHuntOp(bravoView, "alpha", {
        prime: driver.host.state.config.prime,
        threshold,
      });
      if (!huntOp) throw new Error("scenario 'after-rotate' could not build a HUNT from the ledger");
      mustPlay(driver, "bravo", huntOp, "land bravo's HUNT");

      // ROTATE has a cooldown measured from the match start, so the clock has to
      // move past it before alpha may re-key.
      driver.advance(driver.host.state.config.rotateCooldownMs);
      mustPlay(driver, "alpha", buildRotateOp(), "rotate alpha to a new generation");
      break;
    }

    case "ended": {
      playUntil(driver, () => false, 6);
      driver.advance(driver.host.state.config.matchDurationMs);
      if (driver.host.state.phase !== "ended") {
        throw new Error("scenario 'ended' did not reach the ended phase");
      }
      break;
    }
  }

  return { id, host: driver.host, nowMs: driver.nowMs };
}
