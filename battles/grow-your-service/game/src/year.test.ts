import { test, expect } from "bun:test";
import { makeYear } from "./year";
import {
  advance,
  available,
  cost,
  initialCompany,
  points,
  services,
  upkeep,
  value,
  type Company,
  type Service,
  type Work,
  type Plan,
  type Kind,
} from "./rules";

test("200 deterministic years have five waves of two kinds and one independent failure", () => {
  const allowed = {
    tv: [
      [2, 3],
      [3, 4],
      [4, 5],
    ],
    sale: [
      [1, 2],
      [2, 3],
    ],
    bot: [
      [2, 4],
      [4, 6],
    ],
    calm: [[0, 0]],
  };
  for (let i = 1; i <= 200; i++) {
    const year = makeYear("match", i);
    expect(year).toEqual(makeYear("match", i));
    expect(year).toHaveLength(12);
    expect(year.slice(0, 2).map((m) => m.wave.kind)).toEqual(["calm", "calm"]);
    const waves = year.filter((m) => m.wave.kind !== "calm");
    expect(waves).toHaveLength(5);
    expect(new Set(waves.map((m) => m.wave.kind)).size).toBe(2);
    for (const { range, wave } of year) {
      expect(allowed[wave.kind]).toContainEqual([...range]);
      expect(range).toContain(wave.strength);
    }
    const failures = year.flatMap(({ wave }, j) => (wave.failure ? [j + 1] : []));
    expect(failures).toHaveLength(1);
    expect(failures[0]!).toBeWithin(4, 12);
    expect(["db", "server"]).toContain(year[failures[0]! - 1]!.wave.failure!);
  }
  expect(makeYear("match", 1)).not.toEqual(makeYear("other", 1));
});

type Forecast = { range: readonly [number, number]; kind: Kind };
type Strategy = (company: Company, service: Service, forecast: Forecast) => Plan;
const affordable = (c: Company) => available(c).filter((w) => cost(c, w) <= c.money);
// Spend on the highest monthly cost first. Never stop a part.
const buy: Strategy = (c) => ({
  stop: [],
  work: affordable(c).sort((a, b) => upkeep(c, b) - upkeep(c, a))[0] ?? null,
});
// Prefer throughput, then company value at the upper end of the visible forecast.
const repair: Strategy = (c, service, { kind, range }) => {
  const stop = c.parts.filter((p) => p === "waf" && kind !== "bot");
  let best = -1,
    worth = -Infinity,
    choice: Work | null = null;
  for (const work of [null, ...affordable(c)]) {
    const { next, percent } = advance(c, service, { work, stop }, { kind, strength: range[1] });
    if (next.money >= 0 && (percent > best || (percent === best && value(next) > worth))) {
      best = percent;
      worth = value(next);
      choice = work;
    }
  }
  return { work: choice, stop };
};

function simulate(service: Service, strategy: Strategy) {
  const scores = [];
  let bankrupt = 0;
  for (let year = 1; year <= 60; year++) {
    let company = initialCompany(),
      best = 0;
    for (const { range, wave } of makeYear("balance", year)) {
      const plan = strategy(company, service, { range, kind: wave.kind });
      company = advance(company, service, plan, wave).next;
      if (company.money < 0) {
        bankrupt++;
        break;
      }
      best = Math.max(best, value(company));
    }
    scores.push(points(best));
  }
  scores.sort((a, b) => a - b);
  return { bankrupt, median: (scores[29]! + scores[30]!) / 2 };
}
for (const service of services)
  test(service + " over 60 years", () => {
    const idle = simulate(service, () => ({ work: null, stop: [] })),
      spending = simulate(service, buy),
      current = simulate(service, repair);
    console.log(service, { idle, spending, current });
    expect(idle.bankrupt).toBe(0);
    expect(spending.bankrupt).toBe(60);
    expect(current.median).toBeGreaterThanOrEqual(2 * idle.median);
  });
