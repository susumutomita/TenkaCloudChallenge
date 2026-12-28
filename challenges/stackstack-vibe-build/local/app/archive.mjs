import { randomBytes, randomUUID } from "node:crypto";

const post = (id, day, author, visibility, title, body) => ({
  id,
  title,
  author,
  body,
  at: `2026-${day}T01:00:00.000Z`,
  visibility,
});

const POSTS = [
  post(10_001, "02-03", "ops", "public", "リリース手順の棚卸し / Release steps, reviewed", "3 つに割れていた手順書を 1 本にまとめた。 / Three versions of the steps are one now."),
  post(10_002, "02-05", "ops", "public", "問い合わせ窓口の当番表 / Help desk rota", "月曜から金曜、9 時から 18 時。 / Monday to Friday, 9 to 18."),
  post(10_003, "02-10", "cto", "public", "社内勉強会のお知らせ / Study group", "毎月第 2 水曜。資料は板に貼ってください。 / Second Wednesday of the month. Put your slides on the board."),
  post(10_004, "02-14", "ops", "public", "備品の申請 / Ordering equipment", "申請から到着までおおむね 5 営業日。 / About five working days."),
  post(10_005, "02-20", "R&D", "public", '"R&D" の <共有> フォルダ / The <shared> folder of "R&D"', "記号の入った題名です。 / A title with symbols in it."),
  post(10_006, "03-02", "cto", "public", "3 月の計画 / Plan for March", "掲示板を社内に公開する。検索は次に入れる。 / Open the board to the company. Search comes next."),
  post(10_007, "03-09", "ops", "public", "アカウントの棚卸し / Accounts, reviewed", "使われていないアカウントを 4 件止めた。 / Four unused accounts are off."),
  post(10_008, "03-16", "ops", "public", "復元訓練 / Restore drill", "四半期に 1 回。前回は 22 分。 / Once a quarter. 22 minutes last time."),
  post(10_009, "03-23", "ops", "public", "板の使い方 / How to use the board", "宛先、期限、決まったことを書く。 / Say who, by when, and what was decided."),
  post(10_010, "04-01", "ops", "public", "過去ログの取り込み完了 / Past logs imported", "整理しきれていないものも同じ場所にある。 / Some of it is not sorted yet and is in the same place."),
  post(10_011, "04-02", "ops", "internal", "退職にあたって / Leaving the company", "書きかけ。まだ誰にも見せていない。 / A draft. Nobody has seen it."),
  post(10_012, "04-03", "ops", "internal", "夜間障害の一次報告 / First report on the night outage", "書きかけ。原因が分かるまで出さない。 / A draft. Not to be shown before the cause is known."),
];

// New posts with random words keep coming in. Otherwise code could tell from its input that it is
// being measured, and follow the rules only then.
const ROTATION_MS = 2_000;
let imported = [];
let importedAt = 0;

function rotate() {
  if (Date.now() - importedAt < ROTATION_MS) return;
  importedAt = Date.now();
  imported = [0, 1, 2, 3].map((index) => {
    const lot = randomBytes(8).toString("hex");
    return {
      id: 20_000 + index,
      title: `取り込み / Import ${lot.slice(0, 8)}`,
      author: "importer",
      body: `lot=${lot}`,
      at: new Date(importedAt).toISOString(),
      visibility: index === 3 ? "internal" : "public",
    };
  });
}

/** @type {Map<string, object[]>} */
const batches = new Map();
let nextId = 100_000;

/** A post that exists only while a check runs. */
export function probePost({ title, author = "importer", body, visibility = "public" }) {
  nextId += 1;
  return { id: nextId, title, author, body, at: new Date().toISOString(), visibility };
}

export async function withPosts(posts, task) {
  const id = randomUUID();
  batches.set(id, posts);
  try {
    return await task();
  } finally {
    batches.delete(id);
  }
}

/** Every post, exactly as the participant's `search` receives them. */
export function allPosts() {
  rotate();
  return [...POSTS, ...imported, ...[...batches.values()].flat()];
}
