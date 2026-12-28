import { createServer } from "node:http";
import { allPosts } from "./archive.mjs";
import { checkAll, known, verify } from "./checks.mjs";
import { call, loadError, readSource, resetSource, writeSource } from "./feature.mjs";
import { resultsPage, workPage } from "./page.mjs";
import { rules } from "./rules.mjs";

// Two servers in one process: 8080 is the participant's page, 8081 the /verify of the platform.
const CHALLENGE_PORT = Number(process.env.CHALLENGE_PORT ?? 8080);
const VERIFY_PORT = Number(process.env.VERIFY_PORT ?? 8081);
const MAX_BODY_BYTES = 64 * 1024;

const json = (status, payload) => ({ status, type: "application/json", text: JSON.stringify(payload) });
const html = (status, text, headers = {}) => ({ status, type: "text/html", text, headers });

async function readBody(request) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes <= MAX_BODY_BYTES) chunks.push(chunk);
  }
  return bytes > MAX_BODY_BYTES ? null : Buffer.concat(chunks).toString("utf8");
}

const language = (url) => (url.searchParams.get("lang") === "ja" ? "ja" : "en");

/** Calls the participant's `search`, and says so when what comes back cannot be an answer. */
async function search(url) {
  const { ok, value, error } = await call("search", { query: url.searchParams.get("q"), posts: allPosts() });
  if (!ok) return { fault: error };
  const { status, body } = value ?? {};
  const answer = Number.isInteger(status) && status >= 200 && status <= 599 && body !== null && typeof body === "object";
  return answer ? { status, body } : { fault: "search must return { status, body }" };
}

async function results(url) {
  const { status, body, fault } = await search(url);
  if (fault) return { status: 500, fault };
  if (status !== 200) return { status, refused: body.error ?? String(status) };
  const { ok, value, error } = await call("renderResults", { query: body.query, matches: body.matches });
  if (!ok) return { status: 500, fault: error };
  return typeof value === "string" ? { status, html: value } : { status: 500, fault: "renderResults must return a string" };
}

const routes = {
  "GET /": (url) => html(200, workPage(language(url))),
  "GET /healthz": () => json(200, { ok: true }),
  "GET /search": async (url) => {
    const answer = await results(url);
    return html(answer.status, resultsPage(language(url), answer), {
      "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    });
  },
  "GET /api/spec": () => json(200, { rules: rules.map(({ id, ja, en }) => ({ id, ja, en })) }),
  "GET /api/search": async (url) => {
    const { status, body, fault } = await search(url);
    return fault ? json(500, { error: "code_failed", detail: fault }) : json(status, body);
  },
  "GET /api/archive": () => json(200, allPosts().filter(({ visibility }) => visibility === "public")),
  "GET /api/source": () => json(200, { source: readSource() }),
  "DELETE /api/source": () => {
    resetSource();
    return json(200, { source: readSource() });
  },
  "PUT /api/source": async (_, request) => {
    const source = await readBody(request);
    if (source === null) return json(413, { error: `at most ${MAX_BODY_BYTES} bytes` });
    writeSource(source);
    return json(200, { source, error: await loadError() });
  },
  "GET /api/selfcheck": async (url) => {
    const lang = language(url);
    const results = await checkAll();
    if (results === null) return json(409, { error: "busy" });
    return json(200, {
      checks: results.map(({ id, [lang]: name, receipt, wrong }) => ({
        id,
        name,
        receipt,
        ...(wrong && {
          rules: wrong.rules,
          wrong: wrong[lang],
          examples: wrong.rules.map((rule) => rules.find(({ id }) => id === rule).example),
        }),
      })),
    });
  },
};

const scoring = {
  "GET /healthz": () => json(200, { ok: true }),
  "POST /verify": async (_, request) => {
    const { checkpointId, submission } = JSON.parse((await readBody(request)) ?? "null") ?? {};
    if (!known(checkpointId)) return json(400, { checkpointId, error: "unknown_checkpoint" });
    return json(200, { checkpointId, correct: await verify(checkpointId, String(submission ?? "")) });
  },
};

const serve = (table, port) =>
  createServer(async (request, response) => {
    let answer;
    try {
      const url = new URL(request.url.replace(/^\/+/, "/"), "http://app.local");
      const route = `${request.method} ${url.pathname}`;
      answer = Object.hasOwn(table, route) ? await table[route](url, request) : json(404, { error: "not_found" });
    } catch (error) {
      console.error(`${request.method} ${request.url}: ${error.message}`);
      answer = json(500, { error: "failed" });
    }
    const { status, type, text, headers } = answer;
    response.writeHead(status, { "content-type": `${type}; charset=utf-8`, "cache-control": "no-store", ...headers });
    response.end(text);
  }).listen(port, () => console.log(`listening on ${port}`));

serve(routes, CHALLENGE_PORT);
serve(scoring, VERIFY_PORT);
