// The event reception app: its fields, its guests, the three slips in its permissions, and how the
// three people feel about them. Feelings come from what the reception staff's own login gets from
// kintone, never from reading the settings: any settings that work are right.
import { createHmac, timingSafeEqual } from "node:crypto";

export const FIELD = { name: "お名前", company: "会社", phone: "電話番号", came: "来場" };
export const EVERYONE = "everyone";
const CAME = "来場しました";

/** Fictional guests. */
export const GUESTS = [
  ["さくら", "みどり文具", "090-0000-0001"],
  ["いつき", "かもめ運輸", "090-0000-0002"],
  ["そら", "ひだまり保育園", "090-0000-0003"],
  ["なぎ", "あおば農園", "090-0000-0004"],
  ["めい", "つきみ書店", "090-0000-0005"],
  ["りく", "こだま工務店", "090-0000-0006"],
].map(([name, company, phone]) => ({ name, company, phone }));

export function formFields() {
  const text = (code) => ({ type: "SINGLE_LINE_TEXT", code, label: code });
  return {
    [FIELD.name]: text(FIELD.name),
    [FIELD.company]: text(FIELD.company),
    [FIELD.phone]: text(FIELD.phone),
    [FIELD.came]: {
      type: "CHECK_BOX",
      code: FIELD.came,
      label: FIELD.came,
      options: { [CAME]: { label: CAME, index: "0" } },
    },
  };
}
export const guestRecords = () =>
  GUESTS.map(({ name, company, phone }) => ({
    [FIELD.name]: { value: name },
    [FIELD.company]: { value: company },
    [FIELD.phone]: { value: phone },
    [FIELD.came]: { value: [] },
  }));

/** Slip 1: everybody may delete. `managers` are the logins that look after the app. */
export function appRights(managers) {
  const row = (entity, manages) => ({
    entity,
    appEditable: manages,
    recordViewable: true,
    recordAddable: true,
    recordEditable: true,
    recordDeletable: true,
    recordImportable: manages,
    recordExportable: manages,
  });
  return [
    ...managers.map((code) => row({ type: "USER", code }, true)),
    row({ type: "GROUP", code: EVERYONE }, false),
  ];
}
const onlyManagers = (code, managers) => ({
  code,
  entities: [
    ...managers.map((login) => ({ accessibility: "WRITE", entity: { type: "USER", code: login } })),
    { accessibility: "NONE", entity: { type: "GROUP", code: EVERYONE } },
  ],
});
/** Slip 2: the names are hidden as well. This is what is published. */
export const publishedFieldRights = (managers) => [onlyManagers(FIELD.name, managers)];
/** Slip 3: the phone numbers were hidden too, but nobody published that. */
export const forgottenFieldRights = (managers) => [
  onlyManagers(FIELD.name, managers),
  onlyManagers(FIELD.phone, managers),
];

/**
 * @param staff    client with the reception staff's login
 * @param manager  client that sees everything
 * @param ids      record ids of GUESTS, in the same order
 */
export async function look({ staff, manager, app, ids }) {
  let records = [];
  let rights = [];
  let opened = true;
  try {
    records = await staff.records(app);
    const present = records.map((record) => String(record.$id.value)).filter((id) => ids.includes(id));
    if (present.length > 0) rights = await staff.evaluate(app, present);
  } catch (error) {
    if (error?.status !== 403) throw error;
    opened = false;
  }
  const byId = new Map(records.map((record) => [String(record.$id.value), record]));
  const rightOf = new Map(rights.map((right) => [String(right.id), right]));
  const guests = ids.flatMap((id) => {
    const record = byId.get(id);
    const right = rightOf.get(id);
    if (!record || !right?.record.viewable) return [];
    // A value that arrives is visible, whatever the evaluation says.
    const value = (field) =>
      right.fields[field]?.viewable || record[field]?.value ? (record[field]?.value ?? "") : null;
    return [
      {
        name: value(FIELD.name),
        company: value(FIELD.company),
        phone: value(FIELD.phone),
        checkable: Boolean(right.record.editable && right.fields[FIELD.came]?.editable),
        deletable: Boolean(right.record.deletable),
      },
    ];
  });

  const people = {
    sakura: guests.some(({ phone }) => phone !== null) ? "leak" : "fine",
    kenta: guests.some(({ deletable }) => deletable) ? "risk" : "fine",
    hinata: work({ opened, guests }),
  };
  // Emptying or removing the numbers hides them too, and leaves nobody to call. Asked last, because
  // a real tenant counts requests.
  if (Object.values(people).every((feeling) => feeling === "fine")) {
    const kept = new Map((await manager.records(app)).map((r) => [String(r.$id.value), r]));
    const intact = GUESTS.every(({ phone }, i) => kept.get(ids[i])?.[FIELD.phone]?.value === phone);
    if (!intact) people.sakura = "gone";
  }
  return { people, screen: { opened, guests } };
}
function work({ opened, guests }) {
  if (!opened) return "closed";
  if (guests.length < GUESTS.length) return "missing";
  if (guests.some(({ name }) => name === null)) return "nameless";
  if (guests.some(({ name }, index) => name !== GUESTS[index].name)) return "missing";
  return guests.every(({ checkable }) => checkable) ? "fine" : "readonly";
}

// ---- what the per-run seed gives -----------------------------------------------------------------

const derive = (seed, purpose, size) =>
  createHmac("sha256", seed).update(`kintone-aruaru\0${purpose}`).digest("hex").slice(0, size);
export const smileCode = (seed) => `TC{smile_${derive(seed, "smile", 12)}}`;
/** The practice server's staff password. It never leaves the desk container. */
export const staffPassword = (seed) => derive(seed, "staff", 32);
export function sameText(left, right) {
  const [a, b] = [Buffer.from(String(left)), Buffer.from(String(right))];
  return a.length === b.length && timingSafeEqual(a, b);
}
