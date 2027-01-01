import { expect, test } from "bun:test";
import { checkLocalCompose } from "./local-compose";
import { checkComposeSeed } from "./validate-problems";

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
