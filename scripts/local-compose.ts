import { parseDocument, visit } from "yaml";

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// Validate a single self-contained manifest. Do not guess at effective
// settings supplied by other files, aliases or host environment expansion.
const serviceKeys = new Set([
  "user", "build", "image", "environment", "depends_on", "entrypoint", "restart",
  "volumes", "ports", "healthcheck", "privileged", "cap_add", "network_mode",
]);

function supportedMount(mount: unknown, volumes: Record<string, unknown>): boolean {
  if (typeof mount !== "string") return false;
  if (mount === "./wpinit/init.sh:/usr/local/bin/init.sh:ro") return true;
  const [name, target, mode, ...rest] = mount.split(":");
  return Object.hasOwn(volumes, name) && target?.startsWith("/") &&
    (!mode || mode === "ro" || mode === "rw") && rest.length === 0;
}

function loopback(port: unknown): boolean {
  return typeof port === "string"
    ? /^127\.0\.0\.1:\d+:\d+(?:\/(?:tcp|udp))?$/.test(port)
    : record(port) && port.host_ip === "127.0.0.1";
}

function nonRoot(user: unknown): boolean {
  if (typeof user !== "string" && typeof user !== "number") return false;
  const name = String(user ?? "").split(":")[0];
  return /^(?:[1-9]\d*|[a-z_][a-z0-9_-]*)$/i.test(name) && name !== "root";
}

export function checkLocalCompose(source: string): string[] {
  let config: unknown;
  try {
    const doc = parseDocument(source);
    if (doc.errors.length || doc.warnings.length) return ["unsupported local Compose YAML"];
    let unsupported = false;
    visit(doc, {
      Alias() { unsupported = true; },
      Pair(_, pair) { if (String(pair.key) === "<<") unsupported = true; },
    });
    if (unsupported) return ["local Compose requires explicit settings"];
    config = doc.toJS();
  } catch {
    return ["invalid local Compose YAML"];
  }
  if (!record(config) || !record(config.services) || !Object.keys(config.services).length)
    return ["local Compose requires services"];
  if (Object.keys(config).some(key => !["name", "services", "volumes"].includes(key)))
    return ["unsupported top-level local Compose setting"];
  const volumes = config.volumes ?? {};
  if (!record(volumes) || Object.values(volumes).some(value =>
      value !== null && (!record(value) || Object.keys(value).length > 0)))
    return ["local Compose requires plain named volumes"];
  const errors: string[] = [];
  for (const [name, service] of Object.entries(config.services)) {
    if (!record(service)) {
      errors.push(`${name}: invalid service`);
      continue;
    }
    const reject = (reason: string) => errors.push(`${name}: ${reason}`);
    if (Object.keys(service).some(key => !serviceKeys.has(key)))
      reject("unsupported local Compose service setting");
    const { environment, ...settings } = service;
    if (JSON.stringify(settings).includes("$") ||
        JSON.stringify(environment ?? {}).replaceAll("$$", "").replaceAll(
          /\$\{FLAG_SEED:\?[^}]*\}/g, "").includes("$"))
      reject("unsupported local Compose interpolation");
    if (!nonRoot(service.user)) reject("declare a non-root user");
    if (service.privileged !== undefined && service.privileged !== false) reject("privileged is forbidden");
    if (service.cap_add !== undefined) reject("cap_add is forbidden");
    if (service.network_mode !== undefined) reject("network_mode is forbidden");
    if (JSON.stringify(service.volumes ?? []).includes("docker.sock")) reject("Docker socket mount");
    else if (service.volumes !== undefined && (!Array.isArray(service.volumes) ||
        !service.volumes.every(mount => supportedMount(mount, volumes))))
      reject("unsupported local Compose mount");
    if (service.ports !== undefined) {
      if (!Array.isArray(service.ports) || !service.ports.every(loopback))
        reject("publish only on 127.0.0.1");
      const health = service.healthcheck;
      if (!record(health) || health.disable || !Array.isArray(health.test) ||
          !["CMD", "CMD-SHELL"].includes(health.test[0]) || !health.test[1])
        reject("published services require a health check");
    }
  }
  return errors;
}
