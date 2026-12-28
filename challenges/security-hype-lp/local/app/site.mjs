import { createServer } from "node:http";
import { pathToFileURL } from "node:url";

// This participant process receives rendered public artifacts only. It never owns a
// scenario, fixture seed, answer mapping, or grading implementation.
const PUBLIC_PATHS = new Set(["/", "/mail", "/chat", "/company", "/news", "/registry", "/domains"]);
const MAX_SURFACE_BYTES = 64 * 1024;
const say = (en, ja) => `<span lang="en">${en}</span><span lang="ja">${ja}</span>`;
const RECEIPT = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Training</title>
<style>:root:lang(en) span:lang(ja),:root:lang(ja) span:lang(en){display:none}body{font:1rem/1.7 system-ui,sans-serif;max-width:40rem;margin:3rem auto;padding:0 1rem}</style>
<script>if (/^ja\\b/i.test(navigator.language)) document.documentElement.lang = "ja";</script></head>
<body><h1>${say("On a real page, your password would be gone now", "本物のページなら、いまパスワードが渡っていました")}</h1>
<p>${say("This is training. Nothing that you entered was stored or passed on.", "これは訓練です。入力した内容は、保存も転送もしていません。")}</p>
<p>${say("Never enter a password or a one-time code on a page that an email led you to.", "メールから開いたページには、パスワードもワンタイムコードも入力しないでください。")}</p>
<p><a href="/">${say("Back to the page", "案内のページへ戻る")}</a></p></body></html>`;

function send(response, status, type, body) {
  response.writeHead(status, {
    "content-type": type, "cache-control": "no-store",
    "x-content-type-options": "nosniff", "referrer-policy": "no-referrer",
  });
  response.end(body);
}

async function discardBody(request) {
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > 16 * 1024) throw new Error("too_large");
  }
}

async function readSurface(response) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > MAX_SURFACE_BYTES) throw new Error("surface_too_large");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function siteServer(verifierOrigin) {
  const origin = new URL(verifierOrigin);
  if (origin.protocol !== "http:" || origin.username || origin.password || origin.pathname !== "/" || origin.search || origin.hash) {
    throw new Error("VERIFIER_ORIGIN must be a plain internal HTTP origin");
  }
  const server = createServer(async (request, response) => {
    // Do not normalize attacker-controlled paths into permitted routes or accept full URLs.
    const path = typeof request.url === "string" ? request.url.split("?")[0] : "";
    const text = "text/plain; charset=utf-8";
    if (request.method === "POST" && path === "/diagnosis") {
      try { await discardBody(request); } catch { return send(response, 413, text, "request too large"); }
      return send(response, 200, "text/html; charset=utf-8", RECEIPT);
    }
    if (request.method !== "GET" && request.method !== "HEAD") return send(response, 405, text, "method not allowed");
    if (path !== "/healthz" && !PUBLIC_PATHS.has(path) && !/^\/assets\/stock\/\d{4}\.svg$/.test(path)) {
      return send(response, 404, text, "not found");
    }
    const upstream = new URL(path === "/healthz" ? "/healthz" : "/surface", origin);
    if (path !== "/healthz") upstream.searchParams.set("path", path);
    try {
      // No participant headers or body, no redirects, fixed origin, finite response budget.
      const result = await fetch(upstream, { redirect: "error", signal: AbortSignal.timeout(3000) });
      if (result.status === 404) return send(response, 404, text, "not found");
      if (result.status !== 200) throw new Error("surface_unavailable");
      const body = await readSurface(result);
      return send(response, 200, result.headers.get("content-type") || text, request.method === "HEAD" ? "" : body);
    } catch {
      return send(response, 503, text, "training surface unavailable");
    }
  });
  server.requestTimeout = 5000;
  server.headersTimeout = 5000;
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = siteServer(process.env.VERIFIER_ORIGIN);
  server.listen(8080, "0.0.0.0", () => console.log("site on :8080"));
}
