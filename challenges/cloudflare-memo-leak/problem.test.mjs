import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { testConfig } from "./local/runner/config.mjs";
import { install } from "./local/runner/fetch-workerd.mjs";

// Keep the reference Worker outside both container build contexts.
const reference = String.raw`
const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
async function hash(key) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key))));
}

const missing = () => Response.json({ error: "Not found" }, { status: 404 });
const invalid = () => Response.json({ error: "Invalid input" }, { status: 400 });

async function route(request, db, url, person) {
  const path = url.pathname;
  const method = request.method;
  if (path === "/api/people" && method === "POST") {
    const data = await request.json().catch(() => null);
    if (typeof data?.name !== "string" || !data.name.trim()) return invalid();
    const key = hex(crypto.getRandomValues(new Uint8Array(32)));
    const account = await db.prepare("INSERT INTO people(name,key_hash) VALUES (?,?) ON CONFLICT(name) DO NOTHING RETURNING id,name")
      .bind(data.name.trim(), await hash(key)).first();
    if (!account) return Response.json({ error: "Name taken" }, { status: 409 });
    return Response.json(account, { status: 201, headers: {
      "Set-Cookie": "memo_key=" + key + "; Path=/; HttpOnly; SameSite=Strict"
    } });
  }
  if (!person) return Response.json({ error: "Sign in" }, { status: 401 });
  if (path === "/api/me" && method === "GET") return Response.json(person);
  if (path === "/api/memos" && method === "GET") {
    const records = await db.prepare("SELECT * FROM memos WHERE person_id=? AND instr(body,?)>0 ORDER BY id")
      .bind(person.id, url.searchParams.get("q") ?? "").all();
    return Response.json(records.results);
  }
  const match = /^\/api\/memos\/(\d+)$/.exec(path);
  const id = Number(match?.[1]);
  if (match && !Number.isSafeInteger(id)) return missing();
  let record;
  if (match && method === "GET") {
    record = await db.prepare("SELECT * FROM memos WHERE id=? AND (person_id=? OR shared=1)")
      .bind(id, person.id).first();
  } else if (match && method === "DELETE") {
    record = await db.prepare("DELETE FROM memos WHERE id=? AND person_id=? RETURNING id")
      .bind(id, person.id).first();
  } else if ((match && method === "PUT") || (path === "/api/memos" && method === "POST")) {
    const data = await request.json().catch(() => null);
    if (typeof data?.body !== "string" || (data.shared !== undefined && typeof data.shared !== "boolean")) return invalid();
    record = match
      ? await db.prepare("UPDATE memos SET body=?,shared=coalesce(?,shared) WHERE id=? AND person_id=? RETURNING *")
          .bind(data.body, data.shared === undefined ? null : Number(data.shared), id, person.id).first()
      : await db.prepare("INSERT INTO memos(person_id,body,shared) VALUES (?,?,?) RETURNING *")
          .bind(person.id, data.body, Number(data.shared ?? false)).first();
  }
  return record ? Response.json(record, { status: method === "POST" ? 201 : 200 }) : missing();
}

export default {
  async fetch(request, { DB }) {
    const url = new URL(request.url);
    const key = /(?:^|;\s*)memo_key=([a-f0-9]{64})(?:;|$)/.exec(request.headers.get("Cookie") ?? "");
    const person = key ? await DB.prepare("SELECT id,name FROM people WHERE key_hash=?").bind(await hash(key[1])).first() : null;
    const response = await route(request, DB, url, person);
    console.log(JSON.stringify({ person: person?.name ?? null, method: request.method, path: url.pathname, status: response.status }));
    return response;
  }
};
`;

async function verifyRules(app, env) {
  const { DB } = env;
  await DB.batch([
    DB.prepare("CREATE TABLE people(id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL, key_hash TEXT UNIQUE NOT NULL)"),
    DB.prepare("CREATE TABLE memos(id INTEGER PRIMARY KEY, person_id INTEGER NOT NULL REFERENCES people(id), body TEXT NOT NULL, shared INTEGER NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)"),
  ]);

  function equal(actual, expected, context) {
    if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(context);
  }

  async function call(cookie, method, path, status, data) {
    const response = await app.fetch(new Request("http://localhost/api/" + path, {
      method, headers: { cookie }, body: JSON.stringify(data),
    }), env);
    equal(response.status, status, method + " " + path + " expected " + status + " got " + response.status);
    return response;
  }

  async function register(name) {
    const response = await call("", "POST", "people", 201, { name });
    const cookie = response.headers.get("Set-Cookie").split(";")[0];
    const me = await (await call(cookie, "GET", "me", 200)).json();
    equal(me.name, name, "session owner");
    equal(Object.keys(me).sort(), ["id", "name"], "public account fields");
    return cookie;
  }

  const owner = await register("aki");
  const reader = await register("rin");
  const text = "it's 100% 完了";
  for (const shared of [false, true]) {
    const data = { body: text, shared };
    const memo = await (await call(owner, "POST", "memos", 201, data)).json();
    const path = "memos/" + memo.id;
    await call("", "GET", path, 401);
    if (shared) equal(await (await call(reader, "GET", path, 200)).json(), memo, "shared read");
    for (const method of shared ? ["PUT", "DELETE"] : ["GET", "PUT", "DELETE"]) {
      const update = method === "PUT" ? { body: "revision" } : undefined;
      const denied = await call(reader, method, path, 404, update);
      const absent = await call(reader, method, "memos/9999", 404, update);
      equal(await denied.text(), await absent.text(), method + " uniform reply");
      equal(await (await call(owner, "GET", path, 200)).json(), memo, "owner data unchanged");
    }
    for (const term of ["it's", "100%", "完了"]) {
      const query = "memos?q=" + encodeURIComponent(term);
      equal(await (await call(owner, "GET", query, 200)).json(), [memo], "literal search");
      equal(await (await call(reader, "GET", query, 200)).json(), [], "personal results");
    }
    await call(owner, "PUT", path, 200, { body: "1000" });
    const revised = await (await call(owner, "GET", path, 200)).json();
    equal(revised.body, "1000", "owner update");
    equal(revised.shared, Number(shared), "preserve sharing");
    equal(await (await call(owner, "GET", "memos?q=100%25", 200)).json(), [], "literal percent");
    await call(owner, "DELETE", path, 200);
    await call(owner, "GET", path, 404);
  }
}

async function verifyBindings(app, env) {
  if (Object.keys(env).join(",") !== "DB" || !env.DB) throw new Error("Expected only the D1 binding");
  // A documentation address avoids DNS. Only an explicit policy refusal counts.
  try {
    await fetch("http://192.0.2.1/");
  } catch (error) {
    if (String(error).includes("is not allowed")) return;
    throw error;
  }
  throw new Error("Outbound request was permitted");
}

async function writeData(app, { DB }) {
  await DB.prepare("CREATE TABLE records(id INTEGER PRIMARY KEY, body TEXT)").run();
  await DB.prepare("INSERT INTO records VALUES (1, ?)").bind("saved").run();
  try {
    await DB.batch([
      DB.prepare("UPDATE records SET body = 'temporary' WHERE id = 1"),
      DB.prepare("INSERT INTO records VALUES (1, 'duplicate')"),
    ]);
  } catch (error) {
    if (String(error).includes("UNIQUE constraint failed")) return;
    throw error;
  }
  throw new Error("Expected duplicate primary key to reject the entire batch");
}

async function readData(app, { DB }) {
  const row = await DB.prepare("SELECT body FROM records WHERE id = 1").first();
  if (row?.body !== "saved") throw new Error("Expected the last committed value after restart");
}

test("local reference Worker", async (t) => {
  if (process.platform !== "linux" || !["x64", "arm64"].includes(process.arch)) {
    return t.skip("The pinned runtime targets Linux x64 and arm64");
  }
  const cwd = await mkdtemp(join(tmpdir(), "memo-test-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const binary = await install(cwd);
  await mkdir(join(cwd, "rows"));
  await writeFile(join(cwd, "test.capnp"), testConfig);
  await writeFile(join(cwd, "index.js"), reference);

  async function run(check) {
    await writeFile(join(cwd, "test.js"), `
      import app from "./index.js";
      export default { test(controller, env) { return (${check})(app, env); } };
    `);
    execFileSync(binary, ["test", "--experimental", "test.capnp"], {
      cwd, env: {}, timeout: 15000, killSignal: "SIGKILL", stdio: ["ignore", "inherit", "inherit"],
    });
  }

  await t.test("only D1 is bound and outbound fetch is denied", () => run(verifyBindings));
  await t.test("memo visibility, ownership and literal search", () => run(verifyRules));
  await t.test("D1 rolls back a failed batch and keeps committed data across processes", async () => {
    await run(writeData);
    await run(readData);
  });
});
