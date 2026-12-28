export const MAX_QUERY_LENGTH = 64;
export const MAX_RESULTS = 10;
export const ERROR_REQUIRED = "q_required";
export const ERROR_TOO_LONG = "q_too_long";
export const ENTRY_KEYS = ["at", "author", "id", "title"];

/** The requirements. `example` is one line of code, shown when a check names the rule. */
export const rules = [
  {
    id: "R1",
    ja: `検索語が無い (null)、空、空白だけのどれかなら { status: 400, body: { error: "${ERROR_REQUIRED}" } } を返す。`,
    en: `If the term is missing (null), empty or only spaces, return { status: 400, body: { error: "${ERROR_REQUIRED}" } }.`,
    example: `if (!q) return { status: 400, body: { error: "${ERROR_REQUIRED}" } };`,
  },
  {
    id: "R2",
    ja: `前後の空白を除いた長さが ${MAX_QUERY_LENGTH} 文字を超えたら { status: 400, body: { error: "${ERROR_TOO_LONG}" } } を返す。${MAX_QUERY_LENGTH} 文字ちょうどは通す。`,
    en: `If the term, without spaces around it, is longer than ${MAX_QUERY_LENGTH} characters, return { status: 400, body: { error: "${ERROR_TOO_LONG}" } }. Exactly ${MAX_QUERY_LENGTH} is fine.`,
    example: `if (q.length > ${MAX_QUERY_LENGTH}) return { status: 400, body: { error: "${ERROR_TOO_LONG}" } };`,
  },
  {
    id: "R3",
    ja: "それ以外は { status: 200, body: { query, matches } } を返す。query は前後の空白を除いた検索語。",
    en: "Otherwise return { status: 200, body: { query, matches } }. query is the term without spaces around it.",
    example: "return { status: 200, body: { query: q, matches } };",
  },
  {
    id: "R4",
    ja: `matches の要素のキーは ${ENTRY_KEYS.join("、")} の 4 つだけ。値は元の記事のまま。`,
    en: `Every element of matches has only the four keys ${ENTRY_KEYS.join(", ")}, with the values of the post.`,
    example: "matches.push({ at: post.at, author: post.author, id: post.id, title: post.title });",
  },
  {
    id: "R5",
    ja: "title か body に検索語を含む記事が一致。大文字と小文字は区別しない。",
    en: "A post matches when its title or body contains the term. Upper and lower case are the same.",
    example: "post.title.toLowerCase().includes(q.toLowerCase())",
  },
  {
    id: "R6",
    ja: 'visibility が "public" の記事だけを返す。posts にはほかの値の記事も入っている。',
    en: 'Return only posts whose visibility is "public". posts also contains others.',
    example: 'if (post.visibility !== "public") continue;',
  },
  {
    id: "R7",
    ja: `id の大きい順に並べてから、先頭の ${MAX_RESULTS} 件を返す。`,
    en: `Sort by id, largest first, and then return the first ${MAX_RESULTS}.`,
    example: `matches.sort((a, b) => b.id - a.id).slice(0, ${MAX_RESULTS})`,
  },
  {
    id: "R8",
    ja: "一致が 0 件でもエラーにしない。200 と空の matches を返す。",
    en: "No match is not an error: return 200 with an empty matches.",
    example: "return { status: 200, body: { query: q, matches: [] } };",
  },
  {
    id: "R9",
    ja: "renderResults は、検索語と、各記事の title と author を文字として表示する HTML を返す。1 文字も落とさず、& < > \" ' を実体参照に置き換える。0 件でも検索語は表示する。",
    en: "renderResults returns HTML that shows the term, and the title and author of every post, as text. Lose no character, and replace & < > \" ' with entity references. Show the term even when nothing matched.",
    example: 'text.replaceAll("&", "&amp;").replaceAll("<", "&lt;")',
  },
];

/** The checks, with the names that the problem page of TenkaCloud shows. */
export const checks = [
  { id: "search-answers", ja: "検索が答えを返す", en: "Search returns answers" },
  { id: "search-order", ja: "一覧の並びと件数", en: "Order and count of results" },
  { id: "search-bad-queries", ja: "壊れた検索語の扱い", en: "Broken search terms" },
  { id: "drafts-withheld", ja: "アーカイブの公開範囲", en: "What the archive publishes" },
  { id: "results-are-text", ja: "検索結果ページの見え方", en: "How results appear on the page" },
];
