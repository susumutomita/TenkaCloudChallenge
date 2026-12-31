import { createHash } from "node:crypto";
import { MONTHS, WAVES, FIRST_WAVE, FAILURE_MONTHS, ranges, type Wave } from "./rules";

export function makeYear(secret: string, year: number) {
  if (!secret) throw new Error("matchSecret required");
  let index = 0;
  function draw(count: number) {
    const hex = createHash("sha256").update([secret, "year", year, index++].join("|")).digest("hex");
    return parseInt(hex.slice(0, 8), 16) % count;
  }
  const take = <T>(pool: T[]) => pool.splice(draw(pool.length), 1)[0]!;
  const months = Array.from({ length: MONTHS }, () => ({
    wave: { kind: "calm", strength: 0 } as Wave,
    range: ranges.calm[0] as readonly [number, number],
  }));
  const pool = months.slice(FIRST_WAVE - 1);
  const selected = Array.from({ length: WAVES }, () => take(pool));
  const kinds = ["tv", "sale", "bot"] as const;
  const pair = [...kinds];
  take(pair);
  let assignments;
  do {
    assignments = selected.map(() => pair[draw(pair.length)]!);
  } while (new Set(assignments).size !== pair.length);
  selected.forEach((month, i) => {
    const kind = assignments[i]!;
    const choices = ranges[kind];
    const range = choices[draw(choices.length)]!;
    month.range = range;
    month.wave = { kind, strength: range[draw(range.length)]! };
  });
  const [first, last] = FAILURE_MONTHS;
  months[first - 1 + draw(last - first + 1)]!.wave.failure = draw(2) ? "server" : "db";
  return months;
}
