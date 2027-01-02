import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";

// The key is the service that must receive a required Compose variable.
const wordpress = {
  wordpress: "wordpress/seed-and-start.sh",
  wpinit: "wpinit/init.sh",
  verify: "verify/server.mjs",
};
export const seedEntrypoints = new Map<string, Record<string, string>>([
  ["sqli-demo", { "sqli-demo": "app/server.mjs", verify: "verify/server.mjs" }],
  ["wp-exposed-backup", wordpress],
  ["wp-midnight-admin", wordpress],
]);

export function checkSeedStartup(path: string, source: string): boolean {
  if (path.endsWith(".sh")) {
    // An empty expansion in the case guard handles unset variables under set -u.
    return /case\s+"\$\{FLAG_SEED:-\}"\s+in/.test(source) &&
      /local-dev-seed[^\n]*exit 1/.test(source) &&
      /\*\) [^\n]*exit 1/.test(source) &&
      !/\bFLAG_SEED=|\$\{FLAG_SEED:?[=-](?!\})/.test(source);
  }
  return /const\s+FLAG_SEED\s*=\s*process\.env\.FLAG_SEED\s*;/.test(source) &&
    /if\s*\(\s*!FLAG_SEED[^{}]*FLAG_SEED\s*===\s*["']local-dev-seed["']\s*\)\s*\{\s*throw/.test(source) &&
    !/\bFLAG_SEED\s*(?:\?\?|\|\||&&)?=(?!=)(?!\s*process\.env\.FLAG_SEED\s*;)/.test(source);
}

export function checkSeedContract(id: string, dir: string, source: string): string[] {
  const entries = seedEntrypoints.get(id);
  if (!entries) return [];
  const errors: string[] = [];
  let services;
  try {
    services = parse(source, { merge: true })?.services;
  } catch {
    return ["invalid Compose YAML for seed contract"];
  }
  for (const [name, path] of Object.entries(entries)) {
    const env = services?.[name]?.environment;
    const bindings = Array.isArray(env)
      ? env.filter(v => typeof v === "string" && /^FLAG_SEED(?:=|$)/.test(v))
          .map(v => v.slice("FLAG_SEED=".length))
      : [env?.FLAG_SEED];
    if (bindings.length !== 1 || typeof bindings[0] !== "string" ||
        !/^\$\{FLAG_SEED:\?[^}]*\}$/.test(bindings[0]))
      errors.push(`${name}: require a non-empty FLAG_SEED from Compose`);
    try {
      if (!checkSeedStartup(path, readFileSync(join(dir, path), "utf8")))
        errors.push(`${path}: require the injected FLAG_SEED without a default`);
    } catch {
      errors.push(`${path}: missing seed entrypoint`);
    }
  }
  return errors;
}
