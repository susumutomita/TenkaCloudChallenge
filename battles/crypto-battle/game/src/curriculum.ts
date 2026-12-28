import { deriveBigInt } from "./prng.ts";
import type { ContractPlan } from "./fixtures.ts";

type Topic = "caesar" | "vigenere" | Exclude<ContractPlan["taskKind"], "caesar-shift">;

/** One short text, then one press or one round of additions, multiplications and remainders. */
const SHORT: readonly Topic[] = ["caesar", "vigenere", "homomorphic-sum", "masked-total", "reveal-share", "rsa-encrypt", "rsa-decrypt"];
/** Several steps in which each result feeds the next one. */
const CHAINED: readonly Topic[] = ["rotor-encrypt", "enigma-encrypt", "zk-sudoku"];
/** An idea of its own that has to be read first: curves, proof systems, obfuscation, anamorphic encryption. */
const ADVANCED: readonly Topic[] = ["ecdsa-sign", "ec-add", "snark-constraints", "stark-trace", "io-equivalence", "anamorphic-rejection"];

const TOPICS: readonly Topic[] = [...SHORT, ...CHAINED, ...ADVANCED];

/**
 * What each round of non-duel Orders is drawn from; every later round holds all topics.
 *
 * All topics used to be in the first round. In most matches the third Order, one minute
 * after the start, was then already one of the advanced topics. The two warm-up rounds
 * take the first ten to twelve minutes at the default arrival rate. The opening Order is
 * the shift cipher, so the first round leaves it out.
 */
const WARM_UP: readonly (readonly Topic[])[] = [SHORT.filter(topic => topic !== "caesar"), [...SHORT, ...CHAINED]];

/** The first Order is one shift cipher with one answer; the free choice between LEAK and PROVE follows it. */
const OPENING = 2;

export function curriculumPlan(seed: string, index: number, base: ContractPlan, shareCount = 5): ContractPlan {
  if (index === 0) return { ...base, taskKind: "caesar-shift", rung: "caesar", privacyConstraint: "none", requestedShareIndices: [] };
  if (index === 1) {
    const share = 1 + Number(deriveBigInt(seed, "curriculum:opening-share", 0, BigInt(shareCount)));
    return { ...base, taskKind: "reveal-share", rung: undefined, privacyConstraint: "none", requestedShareIndices: [share] };
  }
  let offset = index - OPENING, round = 0;
  while (offset >= (WARM_UP[round] ?? TOPICS).length) offset -= (WARM_UP[round++] ?? TOPICS).length;
  const bag = [...(WARM_UP[round] ?? TOPICS)];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Number(deriveBigInt(seed, `curriculum:${round}`, i, BigInt(i + 1)));
    [bag[i], bag[j]] = [bag[j]!, bag[i]!];
  }
  const topic = bag[offset]!;
  if (topic === "caesar" || topic === "vigenere")
    return { ...base, taskKind: "caesar-shift", rung: topic, keyPosition: topic === "vigenere" ? round % 3 : undefined, privacyConstraint: "none", requestedShareIndices: [] };
  return {
    ...base,
    rung: undefined,
    taskKind: topic,
    privacyConstraint: topic === "reveal-share" ? "must-disclose" : topic === "rotor-encrypt" || topic === "rsa-encrypt" ? "none" : "no-raw-disclosure",
    requestedShareIndices: topic === "reveal-share" ? [round % shareCount + 1] : [],
  };
}
