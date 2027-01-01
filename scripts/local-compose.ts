import { parse } from "yaml";

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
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
    config = parse(source, { merge: true });
  } catch {
    return ["invalid local Compose YAML"];
  }
  if (!record(config) || !record(config.services) || !Object.keys(config.services).length)
    return ["local Compose requires services"];
  const errors: string[] = [];
  for (const [name, service] of Object.entries(config.services)) {
    if (!record(service)) {
      errors.push(`${name}: invalid service`);
      continue;
    }
    const reject = (reason: string) => errors.push(`${name}: ${reason}`);
    if (!nonRoot(service.user)) reject("declare a non-root user");
    if (service.privileged !== undefined && service.privileged !== false) reject("privileged is forbidden");
    if (service.cap_add !== undefined) reject("cap_add is forbidden");
    if (service.network_mode !== undefined) reject("network_mode is forbidden");
    if (JSON.stringify(service.volumes ?? []).includes("docker.sock")) reject("Docker socket mount");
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
