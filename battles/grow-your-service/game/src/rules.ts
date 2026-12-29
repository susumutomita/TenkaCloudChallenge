// Shared by the host and the forecast preview. No random choices here.
export const MONTHS = 12;
export const WAVES = 5;
export const FIRST_WAVE = 3;
export const FAILURE_MONTHS = [4, 11] as const;
export const ranges = {
  calm: [[0, 0]],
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
} as const;
export type Kind = keyof typeof ranges;
export type Wave = { kind: Kind; strength: number; failure?: "server" | "db" };
export const traffic = {
  photo: [6, 3, 1],
  news: [2, 7, 1],
  ticket: [1, 4, 5],
  sale: [1, 3, 6],
} as const;
export type Service = Exclude<keyof typeof traffic, "sale">;
export const services: Service[] = ["photo", "news", "ticket"];

export const parts = ["cache", "cdn", "queue", "waf", "standby"] as const;
export type Part = (typeof parts)[number];
export const works = ["server2", "server3", "session", "auto", "db2", "db3", ...parts] as const;
export type Work = (typeof works)[number];
export type Plan = { work: Work | null; stop: Part[] };
export type Company = {
  money: number;
  regulars: number;
  server: "server1" | "server2" | "server3" | "auto";
  db: "db1" | "db2" | "db3";
  session: "none" | "building" | "ready";
  parts: Part[];
};
export function initialCompany(): Company {
  return { money: 500, regulars: 100, server: "server1", db: "db1", session: "none", parts: [] };
}

export const limits = {
  server1: 2000,
  server2: 10000,
  server3: 50000,
  auto: Infinity,
  db1: 2000,
  db2: 10000,
  db3: 50000,
};
const floor = Math.floor;
export const value = (c: Company) => c.money + c.regulars * 3;
export const points = (best: number) => floor(best / 100);
export function cost(c: Company, work: Work) {
  const migration = floor((c.regulars * 20) / 100);
  return {
    server2: 100,
    server3: 500,
    session: 100 + floor((c.regulars * 30) / 100),
    auto: 200,
    db2: 100 + migration,
    db3: 500 + migration,
    cache: 100,
    cdn: 80,
    queue: 150,
    waf: 150,
    standby: 100,
  }[work];
}
const monthly = {
  server1: 10,
  server2: 80,
  server3: 400,
  session: 0,
  auto: 150,
  db1: 10,
  db2: 100,
  db3: 500,
  cache: 120,
  cdn: 100,
  queue: 120,
  waf: 150,
};
export function upkeep(c: Company, item: keyof typeof monthly | Part, serverLoad = 0, percent = 0) {
  if (item === "standby") return monthly[c.db];
  if (item === "auto") return monthly.auto + floor((serverLoad * percent) / 10000);
  return monthly[item];
}

export function available(c: Company): Work[] {
  if (c.session === "building") return [];
  return works.filter((w) => {
    switch (w) {
      case "server2":
        return c.server === "server1";
      case "server3":
        return c.server === "server2";
      case "db2":
        return c.db === "db1";
      case "db3":
        return c.db === "db2";
      case "session":
        return c.session === "none";
      case "auto":
        return c.session === "ready" && c.server !== "auto";
      default:
        return !c.parts.includes(w);
    }
  });
}

export function build(c: Company, { work, stop }: Plan): Company {
  const next: Company = { ...c, parts: c.parts.filter((p) => !stop.includes(p)) };
  if (c.session === "building") next.session = "ready";
  switch (work) {
    case null:
      break;
    case "server2":
    case "server3":
    case "auto":
      next.server = work;
      break;
    case "db2":
    case "db3":
      next.db = work;
      break;
    case "session":
      next.session = "building";
      break;
    default:
      next.parts.push(work);
  }
  return next;
}

export const fullness = (load: number, limit: number) => Math.ceil((load * 100) / limit);
const throughput = (load: number, limit: number) =>
  load === 0 ? 100 : Math.min(100, floor((limit * 100) / load));

/** Compute one month for a validated plan, including the exact loads for the diagram. */
export function advance(c: Company, service: Service, plan: Plan, wave: Wave) {
  const next = build(c, plan);
  const has = (part: Part) => next.parts.includes(part);
  const { kind, strength, failure } = wave;
  const admitted = (people: number) => (has("waf") ? floor((people * 95) / 100) : people);
  const regulars = admitted(c.regulars);
  const visitors = kind === "tv" || kind === "sale" ? admitted(c.regulars * strength) : 0;
  const bots = kind === "bot" ? floor((c.regulars * strength * 10) / (has("waf") ? 10 : 1)) : 0;
  const [image, read, write] = traffic[service];
  const [vImage, vRead, vWrite] = traffic[kind === "sale" ? "sale" : service];
  const images = regulars * image + visitors * vImage;
  const reads = regulars * read + visitors * vRead;
  const server = floor(images / (has("cdn") ? 10 : 1)) + reads + regulars * write + visitors * vWrite + bots;
  const db =
    floor(reads / (has("cache") ? 5 : 1)) +
    regulars * write +
    floor((visitors * vWrite) / (has("queue") ? 5 : 1)) +
    bots;
  const serverRate = throughput(server, limits[next.server]);
  const dbRate = throughput(db, limits[next.db]);
  const outage = (failure === "server" && next.server !== "auto") || (failure === "db" && !has("standby"));
  const capacity = Math.min(serverRate, dbRate);
  const percent = outage ? Math.min(50, capacity) : capacity;
  const reason: "failure" | "server" | "db" | null =
    percent < capacity ? "failure" : percent === 100 ? null : serverRate <= dbRate ? "server" : "db";
  const served = floor((regulars * percent) / 100);
  const guests = floor((visitors * percent) / 100);
  const revenue = served + (kind === "sale" ? guests : 0);
  const maintenance =
    upkeep(next, next.server, server, percent) +
    upkeep(next, next.db) +
    next.parts.reduce((sum, p) => sum + upkeep(next, p), 0);
  const expense = plan.work ? cost(c, plan.work) : 0;
  next.money = c.money - expense - maintenance + revenue;
  next.regulars =
    floor((served * 3) / 2) + floor((c.regulars - served) / 2) + (kind === "tv" ? floor(guests / 5) : 0);
  return { next, server, db, percent, reason, served, guests, revenue, maintenance, expense };
}
