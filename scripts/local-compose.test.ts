import { expect, test } from "bun:test";
import { checkComposeSeed } from "./validate-problems";
import { readFileSync } from "node:fs";
import { checkSeedContract, checkSeedStartup, seedEntrypoints } from "./seed-contract";

test("Compose requires a run seed without a default", () => {
  for (const value of ["${FLAG_SEED:-example}", "${FLAG_SEED-example}", "${FLAG_SEED:-}"]) {
    expect(checkComposeSeed(`FLAG_SEED: "${value}"`)).toHaveLength(1);
  }
  expect(checkComposeSeed('FLAG_SEED: "${FLAG_SEED:?required}"')).toEqual([]);
});

for (const [id, services] of seedEntrypoints) {
  const dir = `${import.meta.dir}/../challenges/${id}/local`;
  const required = "${FLAG_SEED:?required}";
  for (const [name, path] of Object.entries(services)) {
    test(`${id}/${name} rejects seed defaults in Compose and startup`, () => {
      const validate = (environment: unknown) => {
        const config = Object.fromEntries(Object.keys(services).map(key => [
          key, { environment: key === name ? environment : { FLAG_SEED: required } },
        ]));
        return checkSeedContract(id, dir, JSON.stringify({ services: config }));
      };
      expect(validate({ FLAG_SEED: required })).toEqual([]);
      expect(validate([`FLAG_SEED=${required}`])).toEqual([]);
      for (const env of [{}, { FLAG_SEED: "example" }, ["FLAG_SEED=example"],
        ["FLAG_SEED=${FLAG_SEED:-example}"], { FLAG_SEED: "${FLAG_SEED}" }])
        expect(validate(env)).toHaveLength(1);

      const source = readFileSync(`${dir}/${path}`, "utf8");
      expect(checkSeedStartup(path, source)).toBe(true);
      const changes = path.endsWith(".sh")
        ? ['FLAG_SEED="${FLAG_SEED:-example}"', 'export FLAG_SEED=example', ': "${FLAG_SEED:=example}"']
        : ['?? "example"', '|| "example"'].map(op =>
            source.replace("process.env.FLAG_SEED;", `process.env.FLAG_SEED ${op};`));
      for (const change of changes)
        expect(checkSeedStartup(path, path.endsWith(".sh") ? change + "\n" + source : change)).toBe(false);
      expect(checkSeedStartup(path, source.replace("local-dev-seed", "example"))).toBe(false);
    });
  }
}
