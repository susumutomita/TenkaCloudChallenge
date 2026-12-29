import { expect, test } from "bun:test";
import { initialState, applyOp, projectForTeam, validateOp, teamScores } from "./reducer";
import { makeYear } from "./year";
import { initialCompany, points, value, type Work, type Part } from "./rules";
import type { Op } from "./types";

const context = { matchSecret: "private", eventId: "public", teamIds: ["a", "b"] };
const start = { type: "start", service: "ticket" } as const;
const quit = { type: "quit", year: 1 } as const;
const retry = { type: "retry", year: 1, month: 1 } as const;
const step = (month: number, work: Work | null = null, stop: Part[] = []): Op => ({
  type: "advance",
  year: 1,
  month,
  work,
  stop,
});
function match() {
  let state = initialState(context);
  return {
    play(op: Op, id = "a") {
      expect(validateOp(state, id, op)).toEqual({ ok: true });
      state = applyOp(state, id, op);
    },
    reject(op: unknown, error: string) {
      expect(validateOp(state, "a", op)).toEqual({ ok: false, error });
    },
    view: (id = "a") => projectForTeam(state, id),
    score: () => teamScores(state).a!,
  };
}

test("only the requesting team's past, current range and next kind leave the host", () => {
  expect(() => initialState({ ...context, matchSecret: undefined })).toThrow("matchSecret");
  const m = match();
  m.play(start);
  m.play(start, "b");
  const year = makeYear(context.matchSecret, 1);
  for (let i = 0; i < 12; i++) {
    const { wave, range } = year[i]!;
    const view = m.view();
    expect(view).toEqual(m.view("b"));
    expect(Object.keys(view).sort()).toEqual(["best", "forecast", "run", "years"]);
    expect(view.forecast).toEqual({ kind: wave.kind, range, next: year[i + 1]?.wave.kind ?? null });
    expect(Object.keys(view.run!).sort()).toEqual([
      "company",
      "end",
      "history",
      "practice",
      "service",
      "year",
    ]);
    expect(view.run!.history.map((h) => h.wave)).toEqual(year.slice(0, i).map((m) => m.wave));
    expect(JSON.stringify(view)).not.toContain("private");
    expect(JSON.stringify(view)).not.toContain("matchSecret");
    m.play(step(i + 1));
    expect(m.view("b").run!.history).toHaveLength(i);
    m.play(step(i + 1), "b");
  }
  expect(m.view().forecast).toBeNull();
  expect(m.view().run!.end).toBe("finished");
});

test("invalid shapes, unknown fields and unavailable work are rejected", () => {
  const m = match();
  for (const op of [
    null,
    [],
    42,
    {},
    { type: "tick" },
    ...[start, step(1), retry, quit].map((op) => ({ ...op, x: 1 })),
    { ...start, service: "sale" },
    { ...step(1), work: "db4" },
    { ...step(1), stop: ["cache", "cache"] },
    { ...step(1), stop: ["auto"] },
    step(13),
    step(1.5),
  ])
    m.reject(op, "invalid");
  for (const op of [step(1), retry, quit]) m.reject(op, "no_year");
  m.play(start);
  for (const op of [start, retry]) m.reject(op, "year_running");
  for (const op of [quit, retry, step(1)]) m.reject({ ...op, year: 2 }, "stale");
  for (const work of ["server3", "auto", "db3"] as const) m.reject(step(1, work), "work_unavailable");
  m.reject(step(1, null, ["cache"]), "work_unavailable");
  m.play(step(1, "server2"));
  m.reject(step(1), "stale");
  m.reject(step(2, "server3"), "no_money");
  m.play(quit);
  m.reject(step(2), "no_year");
  m.reject({ ...retry, month: 2 }, "stale");
});

test("session occupies two months, parts can stop together but not rebuild immediately", () => {
  const m = match();
  m.play(start);
  m.play(step(1, "session"));
  m.reject(step(2, "auto"), "work_unavailable");
  m.reject(step(2, "cdn"), "work_unavailable");
  m.play(step(2));
  m.play(step(3, "auto"));
  m.reject(step(4, "server2"), "work_unavailable");
  const n = match();
  n.play(start);
  n.play(step(1, "cdn"));
  n.play(step(2, "cache"));
  n.reject(step(3, "cdn", ["cdn"]), "work_unavailable");
  n.play(step(3, null, ["cdn", "cache"]));
  expect(n.view().run!.company.parts).toEqual([]);
  n.play(step(4, "cdn"));
});

test("bankruptcy, repeated practice, quit and new years preserve the match record", () => {
  const m = match();
  m.play(start);
  m.play(step(1, "waf"));
  const score = m.score();
  expect(score).toBeGreaterThan(0);
  m.play(step(2, "queue"));
  expect(m.view().run!.end).toBe("bankrupt");
  expect(m.score()).toBe(score);
  const second = m.view().run!.history[1]!.before;
  m.play({ ...retry, month: 2 });
  expect(m.view().run!.company).toEqual(second);
  expect(m.view().run!.history).toHaveLength(1);
  m.play(quit);
  m.play(retry);
  expect(m.view().run!.practice).toBe(true);
  expect(m.view().run!.company).toEqual(initialCompany());
  for (let i = 1; i <= 12; i++) m.play(step(i));
  expect(points(value(m.view().run!.company))).toBeGreaterThan(score);
  expect(m.score()).toBe(score);
  m.play(start);
  expect(m.view().run).toMatchObject({ year: 2, practice: false, history: [] });
  m.play({ ...step(1), year: 2 } as Op);
  const record = m.score();
  expect(record).toBeGreaterThan(score);
  m.play({ ...quit, year: 2 });
  expect(m.score()).toBe(record);
});

test("exactly zero coins at month end still allows another month", () => {
  let state = initialState(context);
  state = applyOp(state, "a", start);
  state.teams.a!.run!.company.money = 100;
  const op = step(1, "cache");
  // Use a fully affordable build and exactly cover running costs with sales.
  state.teams.a!.run!.company.regulars = 140;
  expect(validateOp(state, "a", op)).toEqual({ ok: true });
  state = applyOp(state, "a", op);
  expect(projectForTeam(state, "a").run!.company.money).toBe(0);
  expect(validateOp(state, "a", step(2))).toEqual({ ok: true });
});
