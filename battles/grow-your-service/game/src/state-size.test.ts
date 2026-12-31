import { test, expect } from "bun:test";
import { initialState, applyOp, validateOp } from "./reducer";
import { parts, MONTHS } from "./rules";
import { interTeamCoordination } from "../../metadata.json";
import type { Op } from "./types";

test("stateBudget covers a full year and a deliberately overfull history", () => {
  const { baseBytes, bytesPerTeam } = interTeamCoordination.stateBudget;
  const id = "t".repeat(128);
  let state = initialState({ eventId: "match", matchSecret: "s".repeat(128), teamIds: [] });
  const bytes = () => Buffer.byteLength(JSON.stringify(state));
  const base = bytes();
  state = initialState({ ...state, eventId: "match", teamIds: [id] });
  const play = (op: Op) => {
    expect(validateOp(state, id, op).ok).toBe(true);
    state = applyOp(state, id, op);
  };
  play({ type: "start", service: "ticket" });
  for (let month = 1; month <= MONTHS; month++)
    play({ type: "advance", year: 1, month, work: null, stop: [] });
  const full = bytes() - base;
  // Growth is at most ×2.5 in five TV months and ×1.5 otherwise. Pad all
  // figures and even stop every part in every month for a conservative bound.
  const team = state.teams[id]!;
  team.years = team.run!.year = Number.MAX_SAFE_INTEGER;
  team.best = 999999999;
  team.run!.end = "bankrupt";
  for (const c of [team.run!.company, ...team.run!.history.map((h) => h.before)]) {
    Object.assign(c, {
      regulars: 9999999,
      money: -999999999,
      parts: [...parts],
      session: "building",
      server: "server3",
      db: "db3",
    });
  }
  for (const h of team.run!.history) {
    Object.assign(h, {
      work: "session",
      stop: [...parts],
      wave: { kind: "sale", strength: 5, failure: "server" },
      reason: "failure",
      server: 999999999,
      db: 999999999,
      percent: 100,
      served: 9999999,
      guests: 99999999,
      revenue: 99999999,
      maintenance: 99999999,
      expense: 9999999,
    });
  }
  console.log({ base, full, padded: bytes() - base });
  expect(base).toBeLessThanOrEqual(baseBytes);
  expect(bytes() - base).toBeLessThanOrEqual(bytesPerTeam);
});
