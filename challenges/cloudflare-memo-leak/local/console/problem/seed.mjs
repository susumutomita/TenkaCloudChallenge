import { createHash, createHmac } from "node:crypto";

const names = ["aki", "rin", "haru", "sora", "umi", "ren", "mio", "nagi", "yui", "kota", "mika", "jun"];
const notes = ["Train / 電車", "Lunch / 昼ご飯", "Book / 本", "Piano / ピアノ"];

export function incident(seed) {
  const derive = tag => createHmac("sha256", seed).update(tag).digest("hex");
  const number = tag => parseInt(derive(tag).slice(0, 8), 16);
  const reporter = number("reporter") % names.length;
  const owner = (reporter + 1 + number("owner") % (names.length - 1)) % names.length;
  const key = name => derive("practice/" + name);
  const memo = (i, shared) => 1000 + number("memo/" + i) % 300 * 24 + i * 2 + Number(shared);
  const setup = [
    { sql: "CREATE TABLE people(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, key_hash TEXT NOT NULL UNIQUE)" },
    { sql: "CREATE TABLE memos(id INTEGER PRIMARY KEY AUTOINCREMENT, person_id INTEGER NOT NULL REFERENCES people(id), body TEXT NOT NULL, shared INTEGER NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)" },
  ];
  const archive = [];
  const log = (i, id, status) => archive.push({
    person: names[i], method: "GET", path: "/api/memos/" + id, status,
  });
  for (const [i, name] of names.entries()) {
    setup.push({
      sql: "INSERT INTO people VALUES(?,?,?)",
      params: [i + 1, name, createHash("sha256").update(key(name)).digest("hex")],
    });
    for (const shared of [0, 1]) {
      setup.push({
        sql: "INSERT INTO memos(id,person_id,body,shared) VALUES(?,?,?,?)",
        params: [memo(i, shared), i + 1, notes[(i + shared) % notes.length], shared],
      });
    }
    log(i, memo(i, false), 200);
    log(i, memo((i + 2) % names.length, true), 200);
    log(i, memo((i + 1) % names.length, false), 404);
  }
  log(reporter, memo(owner, false), 200);
  archive.sort((a, b) => number(JSON.stringify(a)) - number(JSON.stringify(b)));
  const logs = archive.map((entry, id) => ({
    id: id - archive.length, at: new Date(Date.UTC(2026, 11, 1, 8, id)).toISOString(), text: JSON.stringify(entry),
  }));
  return {
    reporter: names[reporter], setup, logs,
    answer: memo(owner, false) + " " + names[owner],
    people: names.slice(0, 2).map(name => ({ name, cookie: "memo_key=" + key(name) })),
  };
}
