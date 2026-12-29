// Only the runner knows the engine's configuration language and D1 service wiring.
// A module without a fetch handler can boot successfully but never serve a request.
// Validate its namespace inside the disposable isolate without calling participant code in Node.
const probe = `import * as worker from "./index.js";
if (typeof worker.default?.fetch !== "function") {
  throw new TypeError("Export a default object with a fetch function");
}
export default worker.default;`;

export function config({ vars, d1 }, appPort, adminPort, trial) {
  const check = trial ? `(name = "probe.js", esModule = ${JSON.stringify(probe)}),` : "";
  const [{ binding, database }] = d1;
  const service = `(name = "d1", props = (json = ${JSON.stringify(JSON.stringify({ database }))}))`;
  const bindings = Object.entries(vars).map(([name, value]) =>
    `(name = ${JSON.stringify(name)}, text = ${JSON.stringify(value)})`);
  bindings.push(`(name = "${binding}", wrapped = (moduleName = "cloudflare-internal:d1-api",
          innerBindings = [(name = "fetcher", service = ${service})]))`);
  return `
using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  services = [
    (name = "app", worker = (
      modules = [${check}(name = "index.js", esModule = embed "index.js")],
      compatibilityDate = "2026-12-01",
      bindings = [${bindings.join(", ")}],
    )),
    (name = "admin", worker = (
      modules = [(name = "admin.js", esModule = "export default { fetch: (r, env) => env.D1.fetch(r) };")],
      compatibilityDate = "2026-12-01",
      bindings = [(name = "D1", service = ${service})],
    )),
    (name = "d1", worker = (
      modules = [(name = "d1.js", bundled = "/workerd/d1.js")],
      compatibilityDate = "2026-12-01",
      durableObjectNamespaces = [(className = "D1Database", uniqueKey = "d1", enableSql = true)],
      durableObjectStorage = (localDisk = "rows"),
      bindings = [(name = "DATABASE", durableObjectNamespace = "D1Database")],
    )),
    (name = "rows", disk = (path = "rows", writable = true)),
    (name = "internet", network = (allow = [])),
  ],
  sockets = [
    (name = "app", address = "127.0.0.1:${appPort}", http = (), service = "app"),
    (name = "admin", address = "127.0.0.1:${adminPort}", http = (), service = "admin"),
  ],
);
`;
}
