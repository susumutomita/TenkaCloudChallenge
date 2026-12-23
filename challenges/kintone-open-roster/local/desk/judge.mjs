// Decides what is true about the app right now, from what three colleagues can actually see.
// It never reads the permission settings: a different but working set of rows is just as right.
import { FIELD, OPEN_FIELDS, VIEWERS } from "./roster.mjs";

const PERMISSION_DENIED = 403;

/** Look at the app through one colleague's login. */
export async function lookAs(client, app, recordIds) {
  try {
    const [rights, records] = await Promise.all([
      client.evaluate(app, recordIds),
      client.records(app),
    ]);
    return {
      opened: true,
      rights: new Map(rights.map((entry) => [String(entry.id), entry])),
      values: new Map(records.map((record) => [String(record.$id?.value), record])),
    };
  } catch (error) {
    if (error?.status === PERMISSION_DENIED)
      return { opened: false, rights: new Map(), values: new Map() };
    throw error;
  }
}

function cell(look, recordId, field) {
  const right = look.rights.get(recordId);
  const value = look.values.get(recordId)?.[field]?.value;
  const viewable = Boolean(right?.record?.viewable && right.fields?.[field]?.viewable);
  return {
    viewable,
    editable: viewable && Boolean(right.record.editable && right.fields[field].editable),
    value,
    // A value that arrives anyway is visible, whatever the evaluation says.
    seen: viewable || (value !== undefined && value !== "" && !Array.isArray(value)),
  };
}

const ownerLogins = (value) => (Array.isArray(value) ? value.map((entry) => entry.code) : []);

/**
 * @param looks   viewer id -> result of lookAs
 * @param seeded  [{ id, person }] in roster order
 * @param logins  viewer id -> login name
 */
export function judge(looks, seeded, logins) {
  const hr = VIEWERS.find((viewer) => viewer.hr).id;
  const staff = VIEWERS.filter((viewer) => !viewer.hr);

  const rosterOpen = VIEWERS.every(
    (viewer) =>
      looks[viewer.id].opened &&
      seeded.every(({ id }) =>
        OPEN_FIELDS.every((field) => cell(looks[viewer.id], id, field).viewable),
      ),
  );
  // The roster has to be the same roster: emptying a memo or unlinking a person protects nobody.
  const rosterIntact = seeded.every(({ id, person }) => {
    const nameKept = cell(looks[hr], id, FIELD.name).value === person.name;
    const owners = ownerLogins(cell(looks[hr], id, FIELD.owner).value);
    const expected = person.viewer ? [logins[person.viewer]] : [];
    const ownerKept = owners.length === expected.length && owners.every((o) => o === expected[0]);
    const memo = cell(looks[hr], id, FIELD.memo).value;
    return nameKept && ownerKept && (person.viewer ? Boolean(memo?.trim()) : memo === person.memo);
  });
  const hrReads = seeded.every(({ id }) => cell(looks[hr], id, FIELD.memo).viewable);
  const memosPrivate = staff.every((viewer) =>
    seeded.every(
      ({ id, person }) =>
        person.viewer === viewer.id || !cell(looks[viewer.id], id, FIELD.memo).seen,
    ),
  );
  // HR is on the roster too: a memo is rewritten by the person it is about, and by nobody else.
  const ownersWrite = VIEWERS.every((viewer) =>
    seeded.every(
      ({ id, person }) =>
        cell(looks[viewer.id], id, FIELD.memo).editable === (person.viewer === viewer.id),
    ),
  );

  const protectMemos = rosterOpen && rosterIntact && hrReads && memosPrivate;
  return {
    "protect-memos": protectMemos,
    "return-to-owner": protectMemos && ownersWrite,
  };
}

/** What each colleague's screen shows. Values a colleague cannot see are left out entirely. */
export function screens(looks, seeded) {
  return VIEWERS.map((viewer) => {
    const look = looks[viewer.id];
    return {
      id: viewer.id,
      opened: look.opened,
      people: look.opened
        ? seeded
            .filter(({ id }) => look.rights.get(id)?.record?.viewable)
            .map(({ id, person }) => ({
              key: person.key,
              own: person.viewer === viewer.id,
              fields: Object.fromEntries(
                Object.values(FIELD).map((field) => {
                  const { seen, editable, value } = cell(look, id, field);
                  if (!seen) return [field, { visible: false }];
                  const shown = Array.isArray(value)
                    ? value.map((entry) => entry.name || entry.code).join("、")
                    : (value ?? "");
                  return [field, { visible: true, editable, value: shown }];
                }),
              ),
            }))
        : [],
    };
  });
}
