import { test, expect } from "bun:test";
import {
  advance,
  initialCompany,
  points,
  value,
  type Service,
  type Wave,
  type Work,
  type Part,
} from "./rules";

type Row = [
  Wave,
  Work | null,
  Part[],
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number?,
  number?,
];
const calm: Wave = { kind: "calm", strength: 0 };
const tv = (strength: number): Wave => ({ kind: "tv", strength });
const bot = (strength: number): Wave => ({ kind: "bot", strength });
function replay(service: Service, rows: Row[]) {
  let company = initialCompany(),
    best = 0;
  for (const [wave, work, stop, ...numbers] of rows) {
    const { next, server, db, percent, served, guests, revenue, maintenance, expense } = advance(
      company,
      service,
      { work, stop },
      wave,
    );
    const actual = [server, db, percent, served, guests, revenue, maintenance, expense, next.money];
    if (next.money >= 0) {
      actual.push(next.regulars, value(next));
      best = Math.max(best, value(next));
    }
    expect<(number | undefined)[]>(actual).toEqual(numbers);
    company = next;
  }
  return points(best);
}

test("#1016 見本 1 写真アルバムの 12 か月", () => {
  expect(
    replay("photo", [
      [calm, "server2", [], 1000, 400, 100, 100, 0, 100, 90, 100, 410, 150, 860],
      [calm, null, [], 1500, 600, 100, 150, 0, 150, 90, 0, 470, 225, 1145],
      [tv(3), "cdn", [], 4140, 3600, 55, 123, 371, 123, 190, 80, 323, 309, 1250],
      [calm, "db2", [], 1421, 1236, 100, 309, 0, 309, 280, 161, 191, 463, 1580],
      [bot(4), "waf", [], 3871, 3608, 100, 439, 0, 439, 430, 150, 50, 670, 2060],
      [{ ...calm, failure: "db" }, null, ["waf"], 3082, 2680, 50, 335, 0, 335, 280, 0, 105, 669, 2112],
      [tv(4), "cache", [], 15387, 5352, 64, 428, 1712, 428, 400, 100, 33, 1104, 3345],
      [calm, null, [], 5078, 1766, 100, 1104, 0, 1104, 400, 0, 737, 1656, 5705],
      [bot(2), "session", [], 40737, 35769, 24, 397, 0, 397, 400, 596, 138, 1224, 3810],
      [calm, null, ["cache"], 5630, 4896, 100, 1224, 0, 1224, 280, 0, 1082, 1836, 6590],
      [tv(3), "auto", [], 33782, 29376, 34, 624, 1872, 624, 464, 200, 1042, 1916, 6790],
      [calm, "db3", [], 8813, 7664, 100, 1916, 0, 1916, 838, 883, 1237, 2874, 9859],
    ]),
  ).toBe(98);
});

test("#1016 見本 2 チケット販売で倒産", () => {
  expect(
    replay("ticket", [
      [calm, "cdn", [], 910, 900, 100, 100, 0, 100, 120, 80, 400, 150, 850],
      [calm, "cache", [], 1365, 870, 100, 150, 0, 150, 240, 100, 210, 225, 885],
      [tv(3), "queue", [], 8190, 2520, 24, 54, 162, 54, 360, 150, -246],
    ]),
  ).toBe(8);
});

test("sale guests pay but don't stay, and WAF rounds the two groups separately", () => {
  const c = {
    ...initialCompany(),
    regulars: 101,
    server: "server2" as const,
    parts: ["waf", "queue", "cache", "cdn"] as Part[],
  };
  const outcome = advance(c, "photo", { work: null, stop: [] }, { kind: "sale", strength: 2 });
  // 95 regulars + 191 visitors. Images and reads are combined before division.
  expect(outcome).toMatchObject({
    server: 95 * 4 + 191 * 9 + 76,
    db: 171 + 95 + 229,
    served: 95,
    guests: 191,
    revenue: 286,
  });
  expect(outcome.next.regulars).toBe(145);
});

test("failure protection and a server-first tie", () => {
  const plan = { work: null, stop: [] };
  const c = { ...initialCompany(), regulars: 401, parts: ["standby"] as Part[] };
  // The server can handle 49%, so the DB failure isn't the binding limit.
  expect(advance(c, "photo", plan, { ...calm, failure: "db" }).reason).toBe("server");
  const auto = { ...c, server: "auto" as const, db: "db2" as const };
  for (const failure of ["server", "db"] as const)
    expect(advance(auto, "ticket", plan, { ...calm, failure }).percent).toBe(100);
  expect(advance(auto, "ticket", { work: null, stop: ["standby"] }, { ...calm, failure: "db" }).percent).toBe(
    50,
  );
  const tie = advance({ ...c, regulars: 1000 }, "ticket", plan, bot(6));
  expect(tie.percent).toBe(2);
  expect(tie.reason).toBe("server");
});
