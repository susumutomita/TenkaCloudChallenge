// Two listeners. 8081 answers TenkaCloud's /verify and is published on loopback; 8082 answers the
// participant's web server over the Compose network and is never published.
import { createServer } from "node:http";
import { Desk } from "./desk.mjs";

const MAX_BODY = 16 * 1024;
const send = (response, status, body) => {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(body));
};
async function readJson(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY) throw Object.assign(new Error("too large"), { status: 413 });
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (typeof body === "object" && body !== null) return body;
  } catch {
    // Reported below.
  }
  throw Object.assign(new Error("invalid JSON"), { status: 400 });
}
const listener = (routes) =>
  createServer(async (request, response) => {
    const { pathname } = new URL(request.url ?? "/", "http://desk.invalid");
    const route = routes[`${request.method} ${pathname}`];
    if (!route) return send(response, 404, { error: "not found" });
    try {
      const [status, body] = await route(request);
      send(response, status, body);
    } catch (error) {
      if (!error.status) console.error(pathname, error.message);
      send(response, error.status ?? 503, { error: "unavailable" });
    }
  });

export function verifyListener(desk) {
  return listener({
    "GET /healthz": () => [200, { ok: true }],
    "POST /verify": async (request) => {
      const { submission } = await readJson(request);
      return [200, { correct: desk.verify(submission) }];
    },
  });
}
export function deskListener(desk) {
  return listener({
    "GET /state": async () => [200, await desk.state()],
    "POST /begin": () => (desk.begin() ? [200, { ok: true }] : [409, { error: "not ready" }]),
    "POST /reset": () => {
      // Preparing a real app takes a while; the page follows it through /state.
      const started = desk.reset();
      return started ? [202, { ok: true }] : [409, { error: "not ready" }];
    },
  });
}

if (import.meta.main) {
  const desk = new Desk({
    seed: process.env.FLAG_SEED,
    env: process.env,
    dataDirectory: process.env.DATA_DIRECTORY ?? "/data",
  });
  const servers = [verifyListener(desk).listen(8081), deskListener(desk).listen(8082)];
  for (const signal of ["SIGTERM", "SIGINT"])
    process.on(signal, () => {
      desk.close();
      for (const server of servers) server.close();
      process.exit(0);
    });
  await desk.start();
  console.log(`desk: ${desk.mode} ${desk.phase}`);
}
