// The test service has no listening sockets. Its D1 store lives only for the test.
export const testConfig = String.raw`
using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  services = [
    (name = "app", worker = (
      modules = [(name = "test.js", esModule = embed "test.js"),
                 (name = "index.js", esModule = embed "index.js")],
      compatibilityDate = "2026-12-01",
      bindings = [(name = "DB", wrapped = (moduleName = "cloudflare-internal:d1-api",
        innerBindings = [(name = "fetcher", service = (name = "d1", props = (json = "{\"database\":\"memo\"}")))]))],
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
);
`;
