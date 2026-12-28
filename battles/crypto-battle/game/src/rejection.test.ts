import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { outcomeError } from "../../portal/FastMovePanel.tsx";
import { rejectionMessage } from "../../portal/rejection.ts";
import { applyOp, initialState, projectForTeam, STREAMING_ORDER_CONFIG, tick, validateOp } from "./reducer.ts";

/** Stand-ins for the values that the judge puts into its words. */
const SAMPLES: Readonly<Record<string, string>> = {
  "contract.status": "completed",
  "answer.length": "2", "expected.length": "3", "target.generation": "2", "op.generation": "1",
  "expectedLength": "2", "state.config.maxHuntAttemptsPerTarget": "3", "level": "1",
  "state.config.rotateCooldownMs - sinceLastRotateMs": "61500",
};

/** Every reason written in the judge's sources, with its placeholders filled in. */
function reasons(): readonly string[] {
  const found = new Set<string>();
  for (const file of ["reducer.ts", "rps.ts", "rps-hunt.ts", "score-steal.ts"]) {
    const source = readFileSync(new URL(file, import.meta.url), "utf8");
    for (const start of source.matchAll(/\berror:\s*|\breject\(/g)) {
      // One reason, or the branches of a conditional: read to the end of the object or call.
      const rest = source.slice(start.index + start[0].length);
      for (const [, choice, , plain, template] of rest.slice(0, endOf(rest)).matchAll(/(===\s*)?("([^"]*)"|`([^`]*)`)/g)) {
        if (choice) continue;
        found.add(plain ?? template!.replace(/\$\{([^}]*)\}/g, (_, name: string) => SAMPLES[name] ?? "x"));
      }
    }
  }
  return [...found];
}

function endOf(text: string): number {
  let quote = "";
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]!;
    if (quote) { if (char === quote) quote = ""; }
    else if (char === '"' || char === "`") quote = char;
    else if (char === "}" || char === ")" && !text.slice(0, i).includes("(") || char === ";") return i;
  }
  return text.length;
}

describe("a refused move", () => {
  const all = reasons();

  test("the judge's reasons are found in its sources", () => {
    expect(all.length).toBeGreaterThan(90);
    expect(all).toContain("ciphertext does not match this Order");
    expect(all).toContain("enter one decimal integer from 0 up to n-1");
    expect(all).toContain("Choose another team with points");
  });

  test("every reason has a Japanese text", () => {
    expect(all.filter(reason => !/[ぁ-んァ-ヶ一-龠]/.test(rejectionMessage(reason, "ja")))).toEqual([]);
  });

  test("no reason shows an internal name to an English reader", () => {
    const internal = /contract "|recovered(Secret|Key)|canonical|reducer|tick\(\)|undefined|ms more|op kind|\bpartial\b|rung/;
    expect(all.map(reason => rejectionMessage(reason, "en")).filter(text => internal.test(text))).toEqual([]);
  });

  test("numbers of the judge reach the participant in readable units", () => {
    expect(rejectionMessage("rotate is on cooldown for 61500ms more", "ja")).toBe("秘密を作り直せるまで、あと 62 秒です。");
    expect(rejectionMessage("answer has 2 symbols, the Order asks for 3", "en")).toBe("You entered 2, but this Order asks for 3.");
  });

  test("a wrong first answer says what to check, costs nothing and stays open", () => {
    let state = applyOp(initialState({ eventId: "first", teamIds: ["a", "b"], matchSecret: "first-answer" }, STREAMING_ORDER_CONFIG), "a", { kind: "start" });
    state = tick(state, 0);
    const order = projectForTeam(state, "a").myContracts[0]!;
    const wrong = ["0", "1"].map(first => validateOp(state, "a", { kind: "cipher", contractId: order.id, answer: [first, "0", "0"] })).find(result => !result.ok)!;
    if (wrong.ok) throw new Error("test setup: one of two different answers must be wrong");
    expect(outcomeError({ kind: "rejected", error: wrong.error }, "ja")).toContain("各数字に鍵を足し");
    expect(outcomeError({ kind: "rejected", error: wrong.error }, "en")).toContain("Add the key to every number");
    expect(state.contracts.find(contract => contract.id === order.id)!.status).toBe("open");
    expect(state.teams.a!.score).toBe(0);
  });

  test("a reason nobody has listed stays visible", () => {
    expect(rejectionMessage("something new", "ja")).toBe("something new");
  });
});
