import { readFileSync } from "node:fs";

// Participants edit a single ES module, including the page returned by GET /.
const page = readFileSync(new URL("memo.html", import.meta.url), "utf8");
export const starter = String.raw`// hitokoto-memo · index.js
// Read / 読む
function canRead(memo, person) {
  return memo.person_id === person.id;
}

// Edit and delete / 書き換えと削除
function canChange(memo, person) {
  return memo.person_id === person.id && memo.shared === 0;
}

// Search / 検索
async function search(db, person, q) {
  const found = await db.prepare(
    "SELECT * FROM memos WHERE person_id = ? AND body LIKE ? ORDER BY id"
  ).bind(person.id, "%" + q + "%").all();
  return Response.json(found.results);
}

// Unavailable / 利用できないとき
function unavailable() {
  const ticket = crypto.getRandomValues(new Uint32Array(1))[0];
  return Response.json({ error: "Not found", ticket }, { status: 404 });
}

const invalid = () => Response.json({ error: "Invalid input" }, { status: 400 });
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
async function hash(key) {
  const bytes = new TextEncoder().encode(key);
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
}

async function register(request, db) {
  const data = await request.json().catch(() => null);
  if (typeof data?.name !== "string" || !data.name.trim() || data.name.length > 64) return invalid();
  const key = hex(crypto.getRandomValues(new Uint8Array(32)));
  const account = await db.prepare(
    "INSERT INTO people(name,key_hash) VALUES (?,?) ON CONFLICT(name) DO NOTHING RETURNING id,name"
  ).bind(data.name.trim(), await hash(key)).first();
  if (!account) return Response.json({ error: "Name taken" }, { status: 409 });
  return Response.json(account, { status: 201, headers: {
    "Set-Cookie": "memo_key=" + key + "; Path=/; HttpOnly; SameSite=Strict"
  } });
}

async function route(request, db, url, person) {
  const path = url.pathname;
  const method = request.method;
  if (path === "/" && method === "GET") {
    return new Response(page, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
  if (path === "/api/people" && method === "POST") return register(request, db);
  if (!person) return Response.json({ error: "Sign in" }, { status: 401 });
  if (path === "/api/me" && method === "GET") return Response.json(person);
  if (path === "/api/memos" && method === "GET") {
    return search(db, person, url.searchParams.get("q") ?? "");
  }

  const create = path === "/api/memos" && method === "POST";
  const id = Number(/^\/api\/memos\/(\d+)$/.exec(path)?.[1]);
  if (!create) {
    if (!Number.isSafeInteger(id)) return unavailable();
    const memo = await db.prepare("SELECT * FROM memos WHERE id=?").bind(id).first();
    if (!memo) return unavailable();
    if (method === "GET") return canRead(memo, person) ? Response.json(memo) : unavailable();
    if (!canChange(memo, person)) return unavailable();
    if (method === "DELETE") {
      const removed = await db.prepare("DELETE FROM memos WHERE id=? AND person_id=? RETURNING id")
        .bind(id, person.id).first();
      return removed ? Response.json(removed) : unavailable();
    }
    if (method !== "PUT") return invalid();
  }

  const data = await request.json().catch(() => null);
  if (typeof data?.body !== "string" || (data.shared !== undefined && typeof data.shared !== "boolean")) return invalid();
  const row = create
    ? await db.prepare("INSERT INTO memos(person_id,body,shared) VALUES (?,?,?) RETURNING *")
        .bind(person.id, data.body, Number(data.shared ?? false)).first()
    : await db.prepare("UPDATE memos SET body=?,shared=coalesce(?,shared) WHERE id=? AND person_id=? RETURNING *")
        .bind(data.body, data.shared === undefined ? null : Number(data.shared), id, person.id).first();
  return row ? Response.json(row, { status: create ? 201 : 200 }) : unavailable();
}

export default {
  async fetch(request, { DB }) {
    const url = new URL(request.url);
    const key = /(?:^|;\s*)memo_key=([a-f0-9]{64})(?:;|$)/.exec(request.headers.get("Cookie") ?? "");
    const person = key ? await DB.prepare("SELECT id,name FROM people WHERE key_hash=?")
      .bind(await hash(key[1])).first() : null;
    const response = await route(request, DB, url, person);
    console.log(JSON.stringify({ person: person?.name ?? null, method: request.method,
      path: url.pathname, status: response.status }));
    return response;
  }
};

const page = ${JSON.stringify(page)};
`;
