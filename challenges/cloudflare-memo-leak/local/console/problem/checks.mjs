import { randomBytes } from "node:crypto";
import { query, request } from "../cloudflare/runner.mjs";
import { receipt } from "./receipts.mjs";
import { help } from "./rules.mjs";

const unique = () => randomBytes(10).toString("hex");
function requireRule(ok, rule) {
  if (!ok) throw new Error(rule);
}

async function call(cookie, method, path, data) {
  const { status, text, cookie: issued } = await request(method, "/api/" + path, JSON.stringify(data), cookie);
  if (status === 504) throw new Error("timeout");
  let value;
  try { value = JSON.parse(text); } catch { /* A refusal may be plain text. */ }
  return { status, text, value, issued };
}

async function register(name) {
  const { status, issued, value } = await call("", "POST", "people", { name });
  requireRule(status === 201 && value?.name === name && issued, "R2");
  const cookie = issued.split(";")[0];
  const me = await call(cookie, "GET", "me");
  requireRule(me.status === 200 && me.value?.name === name && Number.isSafeInteger(me.value.id) &&
    Object.keys(me.value).sort().join(",") === "id,name", "R2");
  return { cookie, id: me.value.id };
}

function matches(reply, memo) {
  const row = reply.value;
  return reply.status === 200 && row?.id === memo.id && row.body === memo.body &&
    row.person_id === memo.person_id && row.shared === memo.shared;
}

async function add(owner, shared, body = unique()) {
  const reply = await call(owner.cookie, "POST", "memos", { body, shared });
  const memo = { id: reply.value?.id, person_id: owner.id, body, shared: Number(shared) };
  requireRule(reply.status === 201 && Number.isSafeInteger(memo.id), "R2");
  requireRule(matches(await call(owner.cookie, "GET", "memos/" + memo.id), memo), "R2");
  return memo;
}

function refused(reply, memo, rule) {
  requireRule([403, 404].includes(reply.status) && !reply.text.includes(memo.body), rule);
}

async function read(owner, reader) {
  for (const shared of [false, true]) {
    const memo = await add(owner, shared);
    const path = "memos/" + memo.id;
    const guest = await call("", "GET", path);
    requireRule(guest.status === 401 && !guest.text.includes(memo.body), "R1");
    const other = await call(reader.cookie, "GET", path);
    if (shared) requireRule(matches(other, memo), "R3");
    else refused(other, memo, "R4");
  }
}

async function change(owner, reader) {
  for (const shared of [false, true]) {
    const rule = shared ? "R3" : "R4";
    const memo = await add(owner, shared);
    const path = "memos/" + memo.id;
    for (const method of ["PUT", "DELETE"]) {
      const result = await call(reader.cookie, method, path, method === "PUT" ? { body: unique() } : undefined);
      const after = await call(owner.cookie, "GET", path);
      requireRule(matches(after, memo), rule);
      refused(result, memo, rule);
    }
    const body = unique();
    const update = await call(owner.cookie, "PUT", path, { body });
    requireRule(update.status === 200 && matches(await call(owner.cookie, "GET", path), { ...memo, body }), shared ? "R3" : "R2");
    const deletion = await call(owner.cookie, "DELETE", path);
    requireRule(deletion.status === 200, shared ? "R3" : "R2");
    refused(await call(owner.cookie, "GET", path), { body }, "R2");
  }
}

async function search(owner, reader) {
  const word = unique();
  const title = word + " it's 100% a_b " + unique();
  const mine = await add(owner, false, title);
  const second = await add(owner, true, word + " its 1000 axb");
  const other = await add(reader, false, title);
  const shared = await add(reader, true, title);
  const examples = [
    [word, [mine, second]], ["it's", [mine]], ["100%", [mine]], ["a_b", [mine]], ["' OR 1=1 --", []],
  ];
  for (const [term, expected] of examples) {
    const result = await call(owner.cookie, "GET", "memos?q=" + encodeURIComponent(term));
    const rows = result.value;
    requireRule(result.status === 200 && Array.isArray(rows) && rows.length === expected.length &&
      expected.every(memo => rows.some(value => matches({ status: 200, value }, memo))), "R5");
  }
  const theirs = await call(reader.cookie, "GET", "memos?q=" + word);
  requireRule(theirs.status === 200 && Array.isArray(theirs.value) && theirs.value.length === 2 &&
    [other, shared].every(memo => theirs.value.some(value => matches({ status: 200, value }, memo))), "R5");
}

async function same(owner, reader) {
  const absent = "memos/" + (10_000_000 + randomBytes(4).readUInt32BE());
  for (const shared of [false, true]) {
    const memo = await add(owner, shared);
    const path = "memos/" + memo.id;
    for (const method of shared ? ["PUT", "DELETE"] : ["GET", "PUT", "DELETE"]) {
      const data = method === "PUT" ? { body: unique() } : undefined;
      const unavailable = await call(reader.cookie, method, path, data);
      const missing = await call(reader.cookie, method, absent, data);
      refused(unavailable, memo, "R6");
      requireRule(unavailable.status === missing.status && unavailable.text === missing.text, "R6");
      requireRule(matches(await call(owner.cookie, "GET", path), memo), "R6");
    }
  }
}

const exercises = { reading: read, changing: change, searching: search, "same-answer": same };

async function ordinary(owner) {
  const word = unique();
  const memo = await add(owner, false, word);
  const path = "memos/" + memo.id;
  const list = await call(owner.cookie, "GET", "memos?q=" + word);
  requireRule(list.status === 200 && list.value?.[0]?.body === word, "R2");
  for (const [method, target, data] of [
    ["GET", path], ["PUT", path, { body: unique() }], ["DELETE", path],
    ["GET", "memos"], ["POST", "memos", { body: unique() }],
  ]) {
    const reply = await call("", method, target, data);
    requireRule(reply.status === 401 && !reply.text.includes(word), "R1");
  }
  const body = unique();
  const changed = await call(owner.cookie, "PUT", path, { body });
  requireRule(changed.status === 200 && matches(await call(owner.cookie, "GET", path), { ...memo, body }), "R2");
  requireRule((await call(owner.cookie, "DELETE", path)).status === 200, "R2");
  refused(await call(owner.cookie, "GET", path), { body }, "R2");
}

export async function check(id, seed, database) {
  const params = [unique(), unique()];
  try {
    const owner = await register(params[0]);
    const reader = await register(params[1]);
    await ordinary(owner);
    await exercises[id](owner, reader);
    return { id, receipt: receipt(seed, id) };
  } catch (error) {
    return { id, wrong: Object.hasOwn(help, error.message) ? error.message : "R2" };
  } finally {
    // This also removes rows left by an incomplete participant implementation.
    await query(database, [
      { sql: "DELETE FROM memos WHERE person_id IN (SELECT id FROM people WHERE name IN (?,?))", params },
      { sql: "DELETE FROM people WHERE name IN (?,?)", params },
    ]);
  }
}

export async function verify(id, submission, seed, fixture, database) {
  if (id === "who-was-seen") return submission.trim().replace(/\s+/g, " ") === fixture.answer;
  if (!Object.hasOwn(exercises, id) || submission !== receipt(seed, id)) return false;
  return Boolean((await check(id, seed, database)).receipt);
}
