import { expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";

// Each host renders its own controls and the consequences of a wrong answer.
// The story, total points and names of services inside the exercise stay intact.
const hostText = [
  /起動・再開|環境を開く|(?:Flag|フラグ)\s*提出|「提出」|解説と(?:対策|予防)|Simulator Console|TenkaCloud の Simulator/iu,
  /start\s*\/\s*resume|open environment|submit flag|\*\*submit\*\*|explanation and (?:prevention|remediation)|TenkaCloud Simulator/iu,
  /減点|点(?:が|を)?(?:引かれ|減り|失い)|ペナルティ/u,
  /(?:wrong|incorrect|hint|mistake)[^.\n]*(?:costs?|loses?|deduct|penalt)|points? (?:are )?deducted/iu,
];
const matchesHost = (text: string) => hostText.some((rule) => rule.test(text));

test("the gate recognizes controls and deductions in either language", () => {
  for (const text of [
    "「起動・再開」", "「Flag 提出」", "5 点引かれる", "点が引かれます",
    "Start / resume", "Select **Submit**", "Each wrong answer costs 5 points.",
    "You can try again after a wrong answer, but each one costs 1 or 2 points.",
  ]) expect(matchesHost(text)).toBe(true);
  for (const text of ["100 点です。", "A correct answer earns 100 points.", "TenkaCloud Inc."]) {
    expect(matchesHost(text)).toBe(false);
  }
});

const root = new URL("../challenges/", import.meta.url);
for (const dir of readdirSync(root, { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  test(`${dir.name} has portable Japanese and English instructions`, () => {
    const metadata = JSON.parse(readFileSync(new URL(`${dir.name}/metadata.json`, root), "utf8"));
    for (const instructions of [metadata.instructions, metadata.i18n.en.instructions]) {
      for (const rule of hostText) expect(instructions).not.toMatch(rule);
    }
  });
}
