import { request } from "./runner.mjs";

// An edited Worker can supply arbitrary content. Never render it on the console origin,
// follow its redirects on the server, or forward the browser's other cookies.
export async function gate(req, res, body, apiOnly = false) {
  const cookie = /(?:^|;\s*)(memo_key=[a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie ?? "");
  const reply = await request(req.method, req.url, body, cookie?.[1]);
  if (reply.cookie && /^memo_key=[a-f0-9]{64};/.test(reply.cookie)) {
    res.setHeader("set-cookie", reply.cookie.split(";")[0] + "; Path=/; HttpOnly; SameSite=Strict");
  }
  res.setHeader("content-security-policy", apiOnly ? "default-src 'none'; sandbox" : "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
  res.setHeader("content-type", apiOnly ? "application/json; charset=utf-8" : reply.type || "text/plain");
  res.writeHead(reply.status);
  res.end(reply.status === 504
    ? "コードが終わらなかったので、起動し直しました / The code timed out and restarted."
    : reply.text);
}
