// The participant's web server. It holds no login, no seed and no verdict: it serves the page,
// passes the desk's view through, and forwards the practice API with whatever login the browser sent.
import { readFile } from "node:fs/promises";
import { createServer, request as httpRequest } from "node:http";

const FILES = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/app.js", ["app.js", "text/javascript; charset=utf-8"]],
  ["/text.js", ["text.js", "text/javascript; charset=utf-8"]],
  ["/reaction.js", ["reaction.js", "text/javascript; charset=utf-8"]],
  ["/style.css", ["style.css", "text/css; charset=utf-8"]],
]);
const HEADERS = {
  "Cache-Control": "no-store",
  "Content-Security-Policy":
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};
const TIMEOUT_MS = 15_000;

function forward(request, response, target) {
  const { "content-type": type, "content-length": length } = request.headers;
  const login = request.headers["x-cybozu-authorization"];
  const upstream = httpRequest(
    target,
    {
      method: request.method,
      timeout: TIMEOUT_MS,
      headers: {
        ...(type ? { "content-type": type } : {}),
        ...(length ? { "content-length": length } : {}),
        ...(login ? { "x-cybozu-authorization": login } : {}),
      },
    },
    (answer) => {
      response.writeHead(answer.statusCode ?? 502, {
        ...HEADERS,
        "Content-Type": answer.headers["content-type"] ?? "application/json",
      });
      answer.pipe(response);
    },
  );
  upstream.on("timeout", () => upstream.destroy(new Error("timeout")));
  upstream.on("error", () => {
    if (response.headersSent) return response.destroy();
    response.writeHead(502, { ...HEADERS, "Content-Type": "application/json" });
    response.end(JSON.stringify({ error: "unavailable" }));
  });
  request.pipe(upstream);
}

export function webServer({ deskUrl, practiceUrl }) {
  return createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://web.invalid");
    const route = `${request.method} ${url.pathname}`;
    if (route === "GET /healthz") {
      response.writeHead(200, HEADERS).end("ok");
    } else if (route === "GET /api/state") {
      forward(request, response, new URL("/state", deskUrl));
    } else if (route === "POST /api/reset") {
      // A custom header makes other sites ask first, and the answer to that question is no.
      if (request.headers["x-open-roster"] !== "1") response.writeHead(403, HEADERS).end();
      else forward(request, response, new URL("/reset", deskUrl));
    } else if (url.pathname.startsWith("/k/v1/")) {
      forward(request, response, new URL(url.pathname + url.search, practiceUrl));
    } else if (request.method === "GET" && FILES.has(url.pathname)) {
      const [name, type] = FILES.get(url.pathname);
      const content = await readFile(new URL(`public/${name}`, import.meta.url));
      response.writeHead(200, { ...HEADERS, "Content-Type": type }).end(content);
    } else {
      response.writeHead(404, HEADERS).end();
    }
  });
}

if (import.meta.main) {
  const server = webServer({
    deskUrl: process.env.DESK_URL ?? "http://desk:8082",
    practiceUrl: process.env.PRACTICE_URL ?? "http://desk:8090",
  }).listen(8080);
  for (const signal of ["SIGTERM", "SIGINT"])
    process.on(signal, () => {
      server.close();
      process.exit(0);
    });
}
