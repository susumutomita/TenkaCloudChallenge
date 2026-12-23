// What a colleague would say about the screen in front of them. Built only from what that
// colleague can see, so it is a description of the present state, not a verdict.
export const FIELD = {
  name: "氏名",
  team: "部署",
  today: "今日の働き方",
  skill: "得意なこと",
  owner: "本人",
  memo: "配慮メモ",
};
const OPEN_FIELDS = [FIELD.name, FIELD.team, FIELD.today, FIELD.skill, FIELD.owner];
const TOTAL = 6;

/** @returns {{ mood: "good" | "uneasy" | "stuck", key: string, count?: number, field?: string }} */
export function reaction(screen) {
  if (!screen.opened || screen.people.length === 0) return { mood: "stuck", key: "closed" };
  if (screen.people.length < TOTAL)
    return { mood: "stuck", key: "missing", count: TOTAL - screen.people.length };
  const hidden = OPEN_FIELDS.find((field) =>
    screen.people.some((person) => !person.fields[field].visible),
  );
  if (hidden) return { mood: "stuck", key: "hidden", field: hidden };
  const memoSeen = (person) => person.fields[FIELD.memo].visible;
  if (screen.id === "misaki") {
    const unread = screen.people.filter((person) => !memoSeen(person)).length;
    if (unread > 0) return { mood: "stuck", key: "hrBlind", count: unread };
    const memoOpen = (person) => person.fields[FIELD.memo].editable;
    if (!memoOpen(screen.people.find((person) => person.own)))
      return { mood: "uneasy", key: "hrLocked" };
    const tooMany = screen.people.filter((person) => !person.own && memoOpen(person)).length;
    return tooMany > 0
      ? { mood: "uneasy", key: "hrOverreach", count: tooMany }
      : { mood: "good", key: "hrFine" };
  }
  const others = screen.people.filter((person) => !person.own && memoSeen(person)).length;
  if (others > 0) return { mood: "uneasy", key: "leak", count: others };
  const own = screen.people.find((person) => person.own)?.fields[FIELD.memo];
  if (!own?.visible) return { mood: "uneasy", key: "ownHidden" };
  if (!own.editable) return { mood: "uneasy", key: "ownLocked" };
  return { mood: "good", key: "fine" };
}
