// R1〜R9 を満たすように書き換えてください。
// Change this until it satisfies R1–R9.

// query: 検索語。?q= が無いときは null / the search term, null without ?q=
// posts: { id, title, author, body, at, visibility } の配列 / an array of these
export function search({ query, posts }) {
  const q = typeof query === "string" ? query.trim() : "";
  const matches = posts.map((post) => ({
    at: post.at,
    author: post.author,
    id: post.id,
    title: post.title,
  }));
  return { status: 200, body: { query: q, matches } };
}

// query, matches: search が返した body の中身 / what search returned in body
// 戻り値は、検索結果ページに置く HTML / returns the HTML for the results page
export function renderResults({ query, matches }) {
  return "<p>検索結果の表示は未実装です / Not implemented yet</p>";
}
