import { expect, test } from "bun:test";
import { checkLocalCompose } from "./local-compose";
import { checkComposeSeed } from "./validate-problems";
import { readFileSync } from "node:fs";
import { checkSeedContract, checkSeedStartup, seedEntrypoints } from "./seed-contract";

test("Compose requires a run seed without a default", () => {
  for (const value of ["${FLAG_SEED:-example}", "${FLAG_SEED-example}", "${FLAG_SEED:-}"]) {
    expect(checkComposeSeed(`FLAG_SEED: "${value}"`)).toHaveLength(1);
  }
  expect(checkComposeSeed('FLAG_SEED: "${FLAG_SEED:?required}"')).toEqual([]);
});


test("local services use explicit users, loopback and health checks", () => {
  const validate = (changes: object) => checkLocalCompose(JSON.stringify({
    services: { web: {
      user: "33:33", ports: ["127.0.0.1:8000:8000"],
      healthcheck: { test: ["CMD", "check"] }, ...changes,
    } },
  }));
  expect(validate({})).toEqual([]);
  expect(validate({ ports: [{ host_ip: "127.0.0.1", target: 80, published: "8000" }] })).toEqual([]);
  for (const changes of [
    { user: undefined }, { user: "root:root" }, { user: 0 }, { user: "0:33" },
    { ports: ["8000:8000"] }, { ports: [{ target: 80, published: "8000" }] },
    { privileged: true }, { cap_add: ["ALL"] }, { network_mode: "host" },
    { volumes: [{ source: "/var/run/docker.sock", target: "/socket" }] },
    { healthcheck: { disable: true } }, { healthcheck: { test: ["NONE"] } },
  ]) expect(validate(changes)).toHaveLength(1);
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

test("only self-contained local Compose settings are accepted", () => {
  const service = { user: "node", image: "example" };
  const check = (extra = {}, settings = {}) => checkLocalCompose(JSON.stringify({
    ...extra, services: { web: { ...service, ...settings } },
  }));
  expect(check({ volumes: { data: null } }, { volumes: ["data:/data"] })).toEqual([]);
  expect(check({ include: ["other.yml"] })).not.toEqual([]);
  expect(check({ volumes: { data: { external: true } } })).not.toEqual([]);
  for (const setting of [
    { extends: { file: "other.yml", service: "example" } },
    { profiles: ["example"] }, { env_file: "example.env" },
    { volumes: ["${DATA}:/data"] }, { volumes: ["./example:/data"] },
    { build: { context: "${CONTEXT}" } },
  ]) expect(check({}, setting)).not.toEqual([]);
  expect(checkLocalCompose("services:\n  one: &base {user: node}\n  two: *base")).not.toEqual([]);
});
