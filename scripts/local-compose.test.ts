import { expect, test } from "bun:test";
import { checkComposeSeed } from "./validate-problems";

test("Compose requires a run seed without a default", () => {
  for (const value of ["${FLAG_SEED:-example}", "${FLAG_SEED-example}", "${FLAG_SEED:-}"]) {
    expect(checkComposeSeed(`FLAG_SEED: "${value}"`)).toHaveLength(1);
  }
  expect(checkComposeSeed('FLAG_SEED: "${FLAG_SEED:?required}"')).toEqual([]);
});
