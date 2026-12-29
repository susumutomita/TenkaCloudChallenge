import type { Company, Kind, Plan, Service, Wave, advance } from "./rules";

export type Op =
  | { type: "start"; service: Service }
  | ({ type: "advance"; year: number; month: number } & Plan)
  | { type: "retry"; year: number; month: number }
  | { type: "quit"; year: number };

export type Month = Plan & {
  before: Company;
  wave: Wave;
} & Omit<ReturnType<typeof advance>, "next">;

export type Run = {
  year: number;
  service: Service;
  practice: boolean;
  company: Company;
  end: "finished" | "bankrupt" | "quit" | null;
  history: Month[];
};

export type Team = { years: number; best: number; run: Run | null };
export type Projection = Team & {
  forecast: { kind: Kind; range: readonly [number, number]; next: Kind | null } | null;
};
