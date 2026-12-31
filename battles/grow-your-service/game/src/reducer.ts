import type { CoordinationContext, ValidateResult } from "@tenkacloud/coordination-plugin-sdk";
import {
  MONTHS,
  advance,
  available,
  cost,
  initialCompany,
  parts,
  points,
  services,
  value,
  works,
} from "./rules";
import type { Op, Team, Run, Projection } from "./types";
import { makeYear } from "./year";

type State = { matchSecret: string; teams: Record<string, Team> };

export function initialState({ matchSecret, teamIds }: CoordinationContext): State {
  if (!matchSecret) throw new Error("matchSecret required");
  return {
    matchSecret,
    teams: Object.fromEntries(teamIds.map((id) => [id, { years: 0, best: 0, run: null }])),
  };
}

function includes<T>(list: readonly T[], item: unknown): item is T {
  return list.includes(item as T);
}

function isOp(input: unknown): input is Op {
  if (!input || typeof input !== "object" || Array.isArray(input)) return false;
  const op = input as Record<string, unknown>;
  const exact = (...keys: string[]) =>
    Object.keys(op).length === keys.length && keys.every((k) => Object.hasOwn(op, k));
  if (op.type === "start") return exact("type", "service") && includes(services, op.service);
  if (typeof op.year !== "number" || !Number.isSafeInteger(op.year) || op.year < 1) return false;
  if (op.type === "quit") return exact("type", "year");
  if (typeof op.month !== "number" || !Number.isInteger(op.month) || op.month < 1 || op.month > MONTHS)
    return false;
  if (op.type === "retry") return exact("type", "year", "month");
  return (
    op.type === "advance" &&
    exact("type", "year", "month", "work", "stop") &&
    (op.work === null || includes(works, op.work)) &&
    Array.isArray(op.stop) &&
    op.stop.length <= parts.length &&
    op.stop.every((p) => includes(parts, p)) &&
    new Set(op.stop).size === op.stop.length
  );
}

export function validateOp(state: State, teamId: string, op: unknown): ValidateResult {
  const ok = { ok: true } as const;
  const reject = (error: string) => ({ ok: false, error }) as const;
  if (!Object.hasOwn(state.teams, teamId) || !isOp(op)) return reject("invalid");
  const { run } = state.teams[teamId]!;
  if (op.type === "start") return run && !run.end ? reject("year_running") : ok;
  if (!run) return reject("no_year");
  if (run.year !== op.year) return reject("stale");
  if (op.type === "retry") {
    if (!run.end) return reject("year_running");
    return op.month <= run.history.length ? ok : reject("stale");
  }
  if (run.end) return reject("no_year");
  if (op.type === "quit") return ok;
  if (op.month !== run.history.length + 1) return reject("stale");
  const c = run.company;
  // Availability is checked before removing parts, so rebuilding one immediately is impossible.
  if (op.stop.some((p) => !c.parts.includes(p)) || (op.work && !available(c).includes(op.work)))
    return reject("work_unavailable");
  if (op.work && cost(c, op.work) > c.money) return reject("no_money");
  return ok;
}

function update(team: Team, op: Op, secret: string): Team {
  if (op.type === "start") {
    const year = team.years + 1;
    return {
      years: year,
      best: team.best,
      run: { year, service: op.service, practice: false, company: initialCompany(), end: null, history: [] },
    };
  }
  const run = team.run!;
  if (op.type === "quit") return { ...team, run: { ...run, end: "quit" } };
  if (op.type === "retry") {
    const history = run.history.slice(0, op.month - 1);
    return {
      ...team,
      run: { ...run, practice: true, end: null, company: run.history[op.month - 1]!.before, history },
    };
  }
  const { work, stop, month } = op;
  const before = run.company;
  const { wave } = makeYear(secret, run.year)[month - 1]!;
  const { next, ...result } = advance(before, run.service, { work, stop }, wave);
  const history = [...run.history, { work, stop, before, wave, ...result }];
  const end: Run["end"] = next.money < 0 ? "bankrupt" : month === MONTHS ? "finished" : null;
  const best = run.practice || end === "bankrupt" ? team.best : Math.max(team.best, value(next));
  return { ...team, best, run: { ...run, history, company: next, end } };
}

// The dispatcher calls validateOp before applyOp.
export function applyOp(state: State, teamId: string, op: Op): State {
  const team = update(state.teams[teamId]!, op, state.matchSecret);
  return { ...state, teams: { ...state.teams, [teamId]: team } };
}

export function projectForTeam(state: State, teamId: string): Projection {
  if (!Object.hasOwn(state.teams, teamId)) throw new Error("Unknown team");
  const team = state.teams[teamId]!;
  const { run } = team;
  if (!run || run.end) return { ...team, forecast: null };
  const year = makeYear(state.matchSecret, run.year);
  const i = run.history.length;
  const { wave, range } = year[i]!;
  return { ...team, forecast: { kind: wave.kind, range, next: year[i + 1]?.wave.kind ?? null } };
}

export function teamScores(state: State) {
  return Object.fromEntries(Object.entries(state.teams).map(([id, team]) => [id, points(team.best)]));
}
