export const rules = [
  ["R1", "A signed-out visitor gets 401 for every memo operation.", "サインインしていない人にはメモを見せず、どの操作にも 401 を返す。"],
  ["R2", "Owners can read, edit, delete and search their memos.", "自分のメモは、読む、書き換える、消す、探すことができる。"],
  ["R3", "Anyone signed in can read shared memos. Only the owner can edit or delete them.", "共有メモはサインインした人ならだれでも読める。書き換えと削除は持ち主だけ。"],
  ["R4", "Only the owner can read, edit or delete a private memo.", "共有していない他人のメモは、読むことも、書き換えることも、消すこともできない。"],
  ["R5", "Search only your own memos. Match the exact characters anywhere, including symbols.", "自分のメモだけから、検索の言葉を含むものを探す。記号もそのままの文字として扱う。"],
  ["R6", "For each operation, unavailable and missing memos get identical status and body.", "使えないメモと存在しないメモには、操作ごとに同じ番号と本文を返す。"],
];

export const checks = {
  "who-was-seen": ["Which memo was seen?", "見られてしまったメモ"],
  reading: ["Read access", "読めてよい人だけが読める"],
  changing: ["Edit and delete access", "変えてよい人だけが変えられる"],
  searching: ["Search only my memos", "検索は自分のメモだけ"],
  "same-answer": ["Identical replies", "同じ返事をする"],
};

// Feedback describes the public contract only. Examples use unrelated, small values.
export const help = {
  R1: ["Check the signed-out response.", "サインイン前の返事を確認してください。", "return Response.json({ error: 'Sign in' }, { status: 401 });"],
  R2: ["Check registration and the owner's normal actions.", "登録と、持ち主本人の操作を確認してください。", "GET /api/me → 200   ·   POST /api/memos → 201"],
  R3: ["Check shared memos as an owner and a reader.", "共有メモで、持ち主と読む人の操作を確認してください。", "true || false → true   ·   true && false → false"],
  R4: ["Check who owns a private memo and whether its contents changed.", "共有していないメモの持ち主と、操作後の中身を確認してください。", "3 === 3 → true   ·   3 === 7 → false"],
  R5: ["Try a word with punctuation. Check every result and its owner.", "記号を含む言葉で探し、結果と持ち主を確認してください。", "SELECT instr('a%b', '%') → 2"],
  R6: ["Compare the status and the entire response body for each operation.", "操作ごとに返事の番号と本文全体を比べてください。", "Response.json({ error: 'Unavailable' }, { status: 404 })"],
  timeout: ["The code timed out and restarted. Check loops before deploying again.", "コードが終わらなかったので、起動し直しました。繰り返しの処理を確認してください。", "for (const row of rows) { console.log(row.id); }"],
};

export function guide(reporter) {
  return {
    instruction: [
      `${reporter} saw a stranger's memo. Filter the incident log by name. Compare successful reads (200) with the memos and people tables in D1. shared = 1 means shared. Restore the six rules in Edit code.`,
      `${reporter} さんから「知らない人のメモが見えた」と連絡がありました。連絡があった日のログを名前で絞り、読めた記録（200）を D1 の memos と people の表と見比べます。shared が 1 なら共有です。次に「コード」で 6 つの約束を満たしましょう。`,
    ],
    submit: [
      "Submit the private memo number and owner on the problem page, separated by a space. Example format: 42 nao.",
      "見えてしまった共有していないメモの番号と持ち主の名前を、空白で区切って問題ページに提出します。例は 42 nao です。",
    ],
    path: "/api/memos", body: '{"body":"hello","shared":false}',
    sql: "SELECT id, person_id, shared FROM memos ORDER BY id",
  };
}
