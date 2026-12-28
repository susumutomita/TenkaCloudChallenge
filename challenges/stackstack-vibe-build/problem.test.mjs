import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { checks, name } from "./local/board/app/problem.mjs";

const metadata = JSON.parse(readFileSync(new URL("metadata.json", import.meta.url), "utf8"));

test("the API console has the name of the problem in both languages", () => {
  assert.deepEqual(name, { ja: metadata.name, en: metadata.i18n.en.name });
});

test("the app answers for every checkpoint of the problem", () => {
  assert.deepEqual(Object.keys(checks), metadata.scoring.checks.map(({ id }) => id));
});
