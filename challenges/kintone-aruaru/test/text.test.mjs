// The page speaks two languages, and has a line for everything the function can send.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const read = (name) => readFileSync(new URL(`../app/${name}`, import.meta.url), "utf8");
const TEXT = runInNewContext(`${read("text.js")};TEXT`);

test("both languages say the same things, for every step and every feeling", () => {
  const shape = (value) =>
    value && typeof value === "object"
      ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, shape(inner)]))
      : typeof value;
  assert.deepEqual(shape(TEXT.en), shape(TEXT.ja));
  const steps = /^STEPS = \((.*)\)$/mu.exec(read("index.py"))[1].replaceAll('"', "").split(", ");
  assert.deepEqual([...Object.keys(TEXT.ja.steps)], steps);
  assert.deepEqual(
    Object.fromEntries(Object.entries(TEXT.ja.say).map(([who, lines]) => [who, Object.keys(lines).join()])),
    {
      sakura: "leak,gone,fine",
      kenta: "risk,fine",
      nagi: "listed,missing,fine",
      hinata: "closed,missing,nameless,readonly,fine",
    },
  );
});

test("practice notices, tabs, rights and compact faces are available at both widths", () => {
  for (const t of Object.values(TEXT)) {
    assert.ok(t.notice && t.practice);
    assert.equal(t.settings.tabs.length, 4);
    assert.equal(t.settings.app.length, 7);
    assert.equal(t.settings.record.length, 3);
    for (const lines of Object.values(t.say)) {
      for (const mood of Object.keys(lines)) assert.ok(t.brief[mood], mood);
    }
  }
  assert.equal(TEXT.ja.notice, "サイボウズ株式会社とは関係のない、非公式の教材です");
  assert.equal(TEXT.ja.practice, "練習モード（kintoneではありません）");
  assert.equal(TEXT.ja.settings.pending, "反映前の変更があります");
});
