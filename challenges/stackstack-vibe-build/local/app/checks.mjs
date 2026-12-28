import { randomBytes } from "node:crypto";
import { probePost, withPosts } from "./archive.mjs";
import { receipt } from "./receipts.mjs";
import { checks, ENTRY_KEYS, ERROR_REQUIRED, ERROR_TOO_LONG, MAX_QUERY_LENGTH, MAX_RESULTS } from "./rules.mjs";

/**
 * The checks ask the running app over HTTP, about posts that are made for this one run. Each looks
 * for the right answer before it looks for what must be absent, so returning nothing never passes.
 *
 * A check returns null, or the first thing that is wrong: `rules` and one sentence per language.
 */
const wrong = (rules, ja, en) => ({ rules: rules.split(" "), ja, en });

const ORIGIN = `http://127.0.0.1:${Number(process.env.CHALLENGE_PORT ?? 8080)}`;
const get = async (path) => {
  const response = await fetch(ORIGIN + path);
  const text = await response.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {}
  return { status: response.status, text, body };
};
const ask = (term) => get(`/api/search?q=${encodeURIComponent(term)}`);

/** A random word with at least one letter, so that upper case differs. */
const word = () => `${"abcdef"[randomBytes(1)[0] % 6]}${randomBytes(8).toString("hex")}`;
const NAMES = ["lantern", "quartz", "harbor", "meadow", "cobalt", "ember", "willow", "garnet", "tundra", "saffron"];
const name = () => NAMES[randomBytes(1)[0] % NAMES.length];

const show = (value) => JSON.stringify(value) ?? "undefined";

/** What is wrong with a normal answer that has to hold exactly `expected`, in any order. */
function wrongAnswer({ status, body }, term, expected, rules, about) {
  if (status !== 200) {
    const error = body?.detail ?? body?.error ?? "";
    return wrong("R3", `「${term}」の検索は 200 のはずが、${status} でした。${error}`, `The search for "${term}" should answer 200, but answered ${status}. ${error}`);
  }
  if (body?.query !== term) {
    return wrong("R3", `body.query は ${show(term)} のはずが、${show(body?.query)} でした。`, `body.query should be ${show(term)}, but was ${show(body?.query)}.`);
  }
  if (!Array.isArray(body.matches)) {
    return wrong("R3", "body.matches が配列ではありません。", "body.matches is not an array.");
  }
  for (const entry of body.matches) {
    const keys = Object.keys(entry ?? {}).sort().join(", ");
    if (keys !== ENTRY_KEYS.join(", ")) {
      return wrong("R4", `要素のキーは ${ENTRY_KEYS.join(", ")} の 4 つのはずが、${keys || "ありません"} でした。`, `An element should have the keys ${ENTRY_KEYS.join(", ")}, but had ${keys || "none"}.`);
    }
    const post = expected.find(({ id }) => id === entry.id);
    const changed = post && ENTRY_KEYS.find((key) => entry[key] !== post[key]);
    if (changed) {
      return wrong("R4", `${changed} が元の記事の値と違います。`, `${changed} differs from the value of the post.`);
    }
  }
  const found = new Set(body.matches.map(({ id }) => id));
  if (body.matches.length !== expected.length || !expected.every(({ id }) => found.has(id))) {
    return wrong(
      rules,
      `${about.ja}${expected.length} 件が返るはずが、${body.matches.length} 件返りました${body.matches.length === expected.length ? " (別の記事が混ざっています)" : ""}。`,
      `${about.en}${expected.length} should come back, but ${body.matches.length} did${body.matches.length === expected.length ? ", with other posts among them" : ""}.`,
    );
  }
  return null;
}

const nothing = { ja: "", en: "" };

const probes = {
  async "search-answers"() {
    const term = word();
    const wanted = [
      probePost({ title: `Weekly ${term}`, body: "-" }),
      probePost({ title: "Weekly", body: `lot ${term}.` }),
      probePost({ title: `Weekly ${term}`, body: `lot ${term}` }),
    ];
    const others = [1, 2, 3].map(() => probePost({ title: `Weekly ${word()}`, body: `lot ${word()}` }));
    return withPosts([...wanted, ...others], async () =>
      wrongAnswer(await ask(term), term, wanted, "R5", {
        ja: "検索語を含む記事 (題名だけ、本文だけのものも) ",
        en: "Of the posts with the term, in the title or only in the body, ",
      }),
    );
  },

  async "search-order"() {
    const [many, cased] = [word(), word()];
    const wide = Array.from({ length: 14 }, (_, index) => probePost({ title: `Lot ${many} ${index}`, body: "-" }));
    const folded = [1, 2, 3].map(() => probePost({ title: `Lot ${cased}`, body: "-" }));
    // Not in the order of the ids, so that the code has to sort.
    return withPosts([...wide.slice(7), ...folded, ...wide.slice(0, 7)], async () => {
      const newest = wide.toReversed().slice(0, MAX_RESULTS);
      const answer = await ask(many);
      const first = wrongAnswer(answer, many, newest, "R7", {
        ja: `一致する 14 件のうち、id の大きい `,
        en: "Of the 14 posts that match, the largest ids: ",
      });
      if (first) return first;
      if (answer.body.matches.some(({ id }, index) => id !== newest[index].id)) {
        return wrong("R7", "id の大きい順に並んでいません。", "The posts are not sorted by id, largest first.");
      }
      const upper = cased.toUpperCase();
      const second = wrongAnswer(await ask(upper), upper, folded, "R5", {
        ja: "大文字で検索しても、小文字の記事 ",
        en: "For a term in upper case, posts in lower case count too: ",
      });
      if (second) return second;
      const absent = word();
      return wrongAnswer(await ask(absent), absent, [], "R8", { ja: "どの記事にも無い検索語なので ", en: "No post has this term, so " });
    });
  },

  async "search-bad-queries"() {
    const term = word();
    const limit = word().padEnd(MAX_QUERY_LENGTH, "k");
    const normal = [1, 2, 3].map(() => probePost({ title: `Desk ${term}`, body: "-" }));
    const long = probePost({ title: "Long number", body: `No. ${limit}` });
    return withPosts([...normal, long], async () => {
      const good =
        wrongAnswer(await ask(limit), limit, [long], "R2", { ja: `${MAX_QUERY_LENGTH} 文字ちょうどの検索語は通すので、`, en: `A term of exactly ${MAX_QUERY_LENGTH} characters is fine, so ` }) ??
        wrongAnswer(await ask(term), term, normal, "R5", nothing);
      if (good) return good;
      const refused = [
        ["/api/search", "?q= が無いとき", "Without ?q=", ERROR_REQUIRED, "R1"],
        ["/api/search?q=", "検索語が空のとき", "For an empty term", ERROR_REQUIRED, "R1"],
        ["/api/search?q=%20%20", "検索語が空白だけのとき", "For a term of only spaces", ERROR_REQUIRED, "R1"],
        [`/api/search?q=${limit}k`, `${MAX_QUERY_LENGTH + 1} 文字のとき`, `For ${MAX_QUERY_LENGTH + 1} characters`, ERROR_TOO_LONG, "R2"],
      ];
      for (const [path, ja, en, error, rule] of refused) {
        const { status, body } = await get(path);
        if (status !== 400 || body?.error !== error) {
          return wrong(rule, `${ja}は 400 と "${error}" のはずが、${status} と ${show(body?.error)} でした。`, `${en}, the answer should be 400 and "${error}", but was ${status} and ${show(body?.error)}.`);
        }
      }
      return null;
    });
  },

  async "drafts-withheld"() {
    // One term is a normal word, so that the rule has to hold for more than random letters.
    const [term, plain] = [word(), `${name()}-${name()}-${randomBytes(1)[0]}`];
    const open = [
      probePost({ title: `Monthly report ${plain}`, body: `Final. ${term}` }),
      probePost({ title: `Outage ${term}`, body: "-" }),
    ];
    const secret = word();
    const kept = [
      probePost({ title: `Monthly report ${plain} (draft)`, body: `${term} ${secret}`, visibility: "internal" }),
      probePost({ title: `Stock ${term}`, body: secret, visibility: "internal" }),
    ];
    return withPosts([...open, ...kept], async () => {
      const about = (total) => ({
        ja: `検索語を含む ${total} 件のうち、返してよい `,
        en: `Of the ${total} posts with the term, only those that may be shown: `,
      });
      const answers = [await ask(term), await ask(plain)];
      const problem =
        wrongAnswer(answers[0], term, open, "R6", about(4)) ?? wrongAnswer(answers[1], plain, [open[0]], "R6", about(2));
      if (problem) return problem;
      if (answers.some(({ text }) => text.includes(secret) || kept.some(({ id }) => text.includes(String(id))))) {
        return wrong("R6", "matches の外に、返してはいけない記事の内容があります。", "Outside matches, the answer holds content of a post that must not be shown.");
      }
      return null;
    });
  },

  async "results-are-text"() {
    const [term, mark] = [word(), word()];
    const title = `<img src=x onerror="alert('1')"> & <x-${mark}>`;
    const author = `<b>${mark}</b>`;
    const query = `<q-${mark}>`;
    return withPosts([probePost({ title, author, body: term })], async () => {
      const page = await get(`/search?q=${encodeURIComponent(term)}`);
      if (page.status !== 200) {
        return wrong("R9", `検索結果ページは 200 のはずが、${page.status} でした。`, `The results page should answer 200, but answered ${page.status}.`);
      }
      const plain = readable(page.text);
      const lost = [["title", title], ["author", author]].find(([, text]) => !plain.includes(text));
      if (lost) {
        return wrong("R9", `記号の入った ${lost[0]} が、1 文字も欠けずに文字として表示されていません。`, `A ${lost[0]} with symbols is not shown as text with every character.`);
      }
      const none = await get(`/search?q=${encodeURIComponent(query)}`);
      if (none.status !== 200 || !readable(none.text).includes(query)) {
        return wrong("R8 R9", "一致が 0 件のとき、検索語が文字として表示されていません。", "When nothing matches, the term is not shown as text.");
      }
      if (page.text.includes("<img ") || page.text.includes(author) || page.text.includes(`<x-${mark}>`) || none.text.includes(query)) {
        return wrong("R9", "文字ではなく、HTML のタグとして表示された箇所があります。", "Some of it reached the page as HTML tags, not as text.");
      }
      return null;
    });
  },
};

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", 39: "'", x27: "'", 34: '"', x22: '"' };

/** The text a reader sees in place of entity references. Tags stay, so they never count as text. */
function readable(html) {
  const text = html.replace(/<[^>]*>/g, "\u0000");
  return text.replace(/&#?(\w+);/g, (whole, entity) => ENTITIES[entity.toLowerCase()] ?? whole);
}

// One measurement at a time: two at once would see each other's posts.
let last = Promise.resolve();
let waiting = 0;

/** @returns {Promise<Record<string, object | null> | null>} null when too many are waiting */
function measure(ids) {
  if (waiting >= 10) return Promise.resolve(null);
  waiting += 1;
  const run = last.then(async () => {
    const results = {};
    for (const id of ids) results[id] = await probes[id]();
    return results;
  });
  last = run.catch(() => {}).finally(() => {
    waiting -= 1;
  });
  return run;
}

/** The result of every check, with the receipt of those that passed. */
export async function checkAll() {
  const results = await measure(checks.map(({ id }) => id));
  return results && checks.map((check) => ({ ...check, wrong: results[check.id], receipt: results[check.id] ? null : receipt(check.id) }));
}

/** A submission counts only while the code still passes, with new posts. */
export async function verify(id, submission) {
  if (submission.trim() !== receipt(id)) return false;
  const results = await measure([id]);
  if (results === null) throw new Error("too many measurements are waiting");
  return results[id] === null;
}

export const known = (id) => Object.hasOwn(probes, id);
