// Written by `make build`. Do not edit.
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod9) => __copyProps(__defProp({}, "__esModule", { value: true }), mod9);

// battles/crypto-battle/coordination/crypto-battle.ts
var crypto_battle_exports = {};
__export(crypto_battle_exports, {
  default: () => crypto_battle_default
});
module.exports = __toCommonJS(crypto_battle_exports);

// battles/crypto-battle/game/src/integer-slots.ts
var ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
function unpackUnsignedSlots(text, width) {
  if (!Number.isSafeInteger(width) || width < 1 || width > 9 || text.length % width)
    throw new Error("Invalid unsigned slot width");
  const values2 = [];
  for (let at = 0; at < text.length; at += width) {
    let value = 0;
    for (let digit = 0; digit < width; digit++) {
      const n = ALPHABET.indexOf(text[at + digit]);
      if (n < 0) throw new Error("Invalid unsigned slot digit");
      value = value * 64 + n;
    }
    if (!Number.isSafeInteger(value)) throw new Error("Invalid unsigned slot");
    values2.push(value);
  }
  return values2;
}
function packUnsignedSlots(values2) {
  if (values2.some((value) => !Number.isSafeInteger(value) || value < 0))
    throw new Error("Invalid unsigned slot value");
  const max = Math.max(1, ...values2);
  let width = 1;
  while (64 ** width <= max) width++;
  const text = values2.map((value) => {
    let rest = value, result = "";
    for (let digit = 0; digit < width; digit++) {
      result = ALPHABET[rest % 64] + result;
      rest = Math.floor(rest / 64);
    }
    return result;
  }).join("");
  return { width, text };
}

// battles/crypto-battle/game/src/hunt-success.ts
var METHODS = ["share", "sudoku", "caesar", "vigenere", "rsa"];
function logical(state, id) {
  const ids = rosterOf(state.teams).ids, a = ids[id.attacker], t = ids[id.target];
  if (id.method === "share") return huntKey(a, t, id.generation);
  if (id.method === "rsa") return rsaHuntKey(state, a, t, id.generation);
  return JSON.stringify(
    id.method === "sudoku" ? ["sudoku", a, t, id.generation] : ["cipher", a, t, id.generation, id.method]
  );
}
function identity(state, key) {
  const roster = rosterOf(state.teams);
  let method, attacker, target, generation;
  if (key.startsWith("r")) {
    const match = /^r([0-9a-z]+):([1-9]\d*)$/.exec(key);
    if (!match) throw new Error("Invalid RSA HUNT guard");
    const pair2 = Number.parseInt(match[1], 36);
    if (!Number.isSafeInteger(pair2) || pair2.toString(36) !== match[1])
      throw new Error("Invalid RSA HUNT pair");
    method = "rsa";
    attacker = Math.floor(pair2 / roster.ids.length);
    target = pair2 % roster.ids.length;
    generation = Number(match[2]);
  } else {
    const parts = JSON.parse(key);
    if (!Array.isArray(parts)) throw new Error("Invalid HUNT guard");
    const offset = parts.length === 3 ? 0 : 1;
    method = offset === 0 ? "share" : parts[0] === "sudoku" && parts.length === 4 ? "sudoku" : parts[0] === "cipher" && parts.length === 5 && (parts[4] === "caesar" || parts[4] === "vigenere") ? parts[4] : void 0;
    if (!method || parts.length !== (method === "share" ? 3 : method === "sudoku" ? 4 : 5))
      throw new Error("Invalid HUNT guard method");
    attacker = typeof parts[offset] === "string" ? roster.positions.get(parts[offset]) : void 0;
    target = typeof parts[offset + 1] === "string" ? roster.positions.get(parts[offset + 1]) : void 0;
    generation = parts[offset + 2];
  }
  if (attacker === void 0 || target === void 0 || roster.ids[attacker] === void 0 || roster.ids[target] === void 0 || !Number.isSafeInteger(generation) || generation < 1)
    throw new Error("Invalid HUNT guard identity");
  const result = { method, attacker, target, generation };
  if (logical(state, result) !== key)
    throw new Error("Non-canonical HUNT guard");
  return result;
}
function prefix(id) {
  return `g:${METHODS.indexOf(id.method)}:${id.target}:${id.generation}:`;
}
function row(state, key) {
  const match = /^g:([0-4]):(0|[1-9]\d*):([1-9]\d*):([A-Za-z0-9_-]+)$/.exec(
    key
  );
  if (!match) throw new Error("Invalid packed HUNT guard");
  const target = Number(match[2]), generation = Number(match[3]), count = rosterOf(state.teams).ids.length;
  const values2 = unpackUnsignedSlots(match[4], 1);
  if (!Number.isSafeInteger(target) || target >= count || !Number.isSafeInteger(generation) || values2.length !== Math.ceil(count / 6) || count % 6 && values2.at(-1) >= 2 ** (count % 6))
    throw new Error("Invalid packed HUNT guard identity");
  return { method: METHODS[Number(match[1])], target, generation, values: values2 };
}
var guardIndexes = /* @__PURE__ */ new WeakMap();
function indexGuards(guards) {
  const cached = guardIndexes.get(guards);
  if (cached) return cached;
  const rows = /* @__PURE__ */ new Map(), legacy = /* @__PURE__ */ new Set();
  for (const [i, key] of guards.entries()) {
    if (key.startsWith("g:")) {
      const prefix2 = key.slice(0, key.lastIndexOf(":") + 1);
      if (rows.has(prefix2)) throw new Error("Duplicate HUNT guards");
      rows.set(prefix2, i);
    } else legacy.add(key);
  }
  const result = { rows, legacy };
  guardIndexes.set(guards, result);
  return result;
}
function hasSuccessfulHunt(state, key) {
  const id = identity(state, key), index = indexGuards(state.successfulHunts);
  if (index.legacy.has(key)) return true;
  const at = index.rows.get(prefix(id));
  if (at === void 0) return false;
  const r = row(state, state.successfulHunts[at]);
  return (r.values[Math.floor(id.attacker / 6)] & 1 << id.attacker % 6) !== 0;
}
function recordSuccessfulHunt(state, key) {
  const id = identity(state, key), wanted = prefix(id);
  if (hasSuccessfulHunt(state, key)) return state.successfulHunts;
  const previous = indexGuards(state.successfulHunts), index = previous.rows.get(wanted) ?? -1;
  const values2 = index < 0 ? Array(Math.ceil(rosterOf(state.teams).ids.length / 6)).fill(0) : row(state, state.successfulHunts[index]).values;
  values2[Math.floor(id.attacker / 6)] |= 1 << id.attacker % 6;
  const packed = wanted + packUnsignedSlots(values2).text;
  const result = index < 0 ? [...state.successfulHunts, packed] : state.successfulHunts.map((entry, i) => i === index ? packed : entry);
  guardIndexes.set(
    result,
    index < 0 ? {
      rows: new Map([
        ...previous.rows,
        [wanted, state.successfulHunts.length]
      ]),
      legacy: previous.legacy
    } : previous
  );
  return result;
}
function expandSuccessfulHunts(state) {
  const result = [];
  for (const entry of state.successfulHunts) {
    if (!entry.startsWith("g:")) {
      identity(state, entry);
      result.push(entry);
      continue;
    }
    const r = row(state, entry);
    for (let attacker = 0; attacker < rosterOf(state.teams).ids.length; attacker++)
      if ((r.values[Math.floor(attacker / 6)] & 1 << attacker % 6) !== 0)
        result.push(logical(state, { ...r, attacker }));
  }
  if (new Set(result).size !== result.length)
    throw new Error("Duplicate HUNT guards");
  return result;
}
function compactSuccessfulHunts(state) {
  let successfulHunts = [];
  for (const key of expandSuccessfulHunts(state))
    successfulHunts = recordSuccessfulHunt({ ...state, successfulHunts }, key);
  return successfulHunts;
}
function retainCurrentRsaGuards(state) {
  return state.successfulHunts.filter((key) => {
    if (!key.startsWith("r") && !key.startsWith("g:4:")) return true;
    const id = key.startsWith("g:") ? row(state, key) : identity(state, key);
    return id.method !== "rsa" || state.teams[rosterOf(state.teams).ids[id.target]].generation === id.generation;
  });
}

// battles/crypto-battle/game/src/hunt-budget.ts
var decoded = /* @__PURE__ */ new WeakMap();
function identity2(state, key) {
  const parts = JSON.parse(key);
  if (!Array.isArray(parts)) throw new Error("Invalid HUNT budget key");
  const sudoku = parts[0] === "sudoku", offset = sudoku ? 1 : 0;
  if (parts.length !== offset + 3 || parts.slice(offset).some((n) => !Number.isSafeInteger(n)))
    throw new Error("Invalid HUNT budget identity");
  const [attacker, target, generation] = parts.slice(offset);
  const width = rosterOf(state.teams).ids.length;
  if (attacker < 0 || attacker >= width || target < 0 || target >= width || generation < 1)
    throw new Error("Invalid HUNT budget roster or generation");
  if (JSON.stringify([
    ...sudoku ? ["sudoku"] : [],
    attacker,
    target,
    generation
  ]) !== key)
    throw new Error("Noncanonical HUNT budget key");
  return {
    row: `b:${target}:${generation}`,
    position: attacker * 2 + (sudoku ? 1 : 0),
    width
  };
}
function values(row2, width) {
  if (!Array.isArray(row2) || row2.length !== 2 || typeof row2[1] !== "string")
    throw new Error("Invalid packed HUNT budget row");
  let result = decoded.get(row2);
  if (!result) {
    result = unpackUnsignedSlots(row2[1], row2[0]);
    decoded.set(row2, result);
  }
  if (result.length !== width * 2)
    throw new Error("HUNT budget roster length changed");
  return result;
}
function huntCount(state, key) {
  const id = identity2(state, key), legacy = state.huntAttempts[key];
  if (legacy !== void 0) {
    if (typeof legacy !== "number" || !Number.isSafeInteger(legacy) || legacy < 0)
      throw new Error("Invalid legacy HUNT count");
    if (state.huntAttempts[id.row] !== void 0)
      throw new Error("Duplicate legacy and packed HUNT counters");
    return legacy;
  }
  const row2 = state.huntAttempts[id.row];
  if (row2 === void 0) return void 0;
  if (typeof row2 === "number") throw new Error("Invalid packed HUNT budget");
  return values(row2, id.width)[id.position] || void 0;
}
function expandHuntAttempts(state) {
  const result = {}, width = rosterOf(state.teams).ids.length;
  for (const [key, value] of Object.entries(state.huntAttempts)) {
    if (typeof value === "number") {
      const id = identity2(state, key);
      if (state.huntAttempts[id.row] !== void 0)
        throw new Error("Duplicate legacy and packed HUNT counters");
      if (!Number.isSafeInteger(value) || value < 0 || Object.hasOwn(result, key))
        throw new Error("Invalid or duplicate HUNT count");
      result[key] = value;
      continue;
    }
    const m = /^b:(0|[1-9]\d*):([1-9]\d*)$/.exec(key);
    if (!m) throw new Error("Invalid packed HUNT key");
    const target = Number(m[1]), generation = Number(m[2]);
    if (target >= width || !Number.isSafeInteger(target) || !Number.isSafeInteger(generation))
      throw new Error("Invalid packed HUNT identity");
    const counts = values(value, width);
    for (let position = 0; position < counts.length; position++) {
      const count = counts[position];
      if (count === 0) continue;
      const logical2 = JSON.stringify([
        ...position % 2 ? ["sudoku"] : [],
        Math.floor(position / 2),
        target,
        generation
      ]);
      if (Object.hasOwn(result, logical2) || Object.hasOwn(state.huntAttempts, logical2))
        throw new Error("Duplicate HUNT counters");
      result[logical2] = count;
    }
  }
  return result;
}
function packHuntAttempts(state) {
  const rows = /* @__PURE__ */ new Map();
  for (const [key, count] of Object.entries(expandHuntAttempts(state))) {
    const id = identity2(state, key);
    if (!count) continue;
    const row2 = rows.get(id.row) ?? Array(id.width * 2).fill(0);
    row2[id.position] = count;
    rows.set(id.row, row2);
  }
  return Object.fromEntries(
    [...rows].map(([key, counts]) => {
      const packed = packUnsignedSlots(counts);
      return [key, [packed.width, packed.text]];
    })
  );
}
function changeHuntCount(state, key, delta) {
  const source = Object.values(state.huntAttempts).some(
    (v) => typeof v === "number"
  ) ? packHuntAttempts(state) : state.huntAttempts;
  const id = identity2(state, key), stored = source[id.row];
  if (typeof stored === "number") throw new Error("Invalid packed HUNT row");
  const row2 = stored ? [...values(stored, id.width)] : Array(id.width * 2).fill(0);
  const next = row2[id.position] + delta;
  if (!Number.isSafeInteger(next) || next < 0)
    throw new Error("HUNT refund has no reservation or count overflows");
  row2[id.position] = next;
  const result = { ...source };
  if (row2.every((v) => v === 0)) delete result[id.row];
  else {
    const packed = packUnsignedSlots(row2);
    result[id.row] = [packed.width, packed.text];
  }
  return result;
}

// battles/crypto-battle/game/src/hunt-key.ts
var rosterCache = /* @__PURE__ */ new WeakMap();
var lastRoster;
function rosterOf(teams) {
  let roster = rosterCache.get(teams);
  if (!roster) {
    const keys = Object.keys(teams);
    if (lastRoster?.ids.length === keys.length && keys.every((id) => lastRoster.positions.has(id)))
      roster = lastRoster;
    else {
      const ids = keys.sort();
      roster = { ids, positions: new Map(ids.map((id, index) => [id, index])) };
      lastRoster = roster;
    }
    rosterCache.set(teams, roster);
  }
  return roster;
}
function huntKey(attackerTeamId, targetTeamId, generation) {
  return JSON.stringify([attackerTeamId, targetTeamId, generation]);
}
function storedHuntKey(state, logicalKey) {
  const parts = JSON.parse(logicalKey);
  const offset = parts.length === 4 && parts[0] === "sudoku" ? 1 : 0;
  if (parts.length !== offset + 3 || typeof parts[offset] !== "string" || typeof parts[offset + 1] !== "string" || !Number.isSafeInteger(parts[offset + 2]))
    throw new Error("Invalid logical HUNT budget key");
  const roster = rosterOf(state.teams);
  const attacker = roster.positions.get(parts[offset]), target = roster.positions.get(parts[offset + 1]);
  if (attacker === void 0 || target === void 0)
    throw new Error("HUNT budget references an unknown team");
  return JSON.stringify([
    ...offset ? ["sudoku"] : [],
    attacker,
    target,
    parts[offset + 2]
  ]);
}
function compactHuntAttempts(state) {
  const attempts = {};
  for (const [key, count] of Object.entries(state.huntAttempts)) {
    if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0)
      throw new Error("Invalid HUNT budget count");
    attempts[storedHuntKey(state, key)] = count;
  }
  return attempts;
}
function validateStoredHuntAttempts(state) {
  const roster = rosterOf(state.teams).ids;
  for (const [key, count] of Object.entries(state.huntAttempts)) {
    if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0)
      throw new Error("Invalid HUNT budget count");
    const parts = JSON.parse(key);
    if (!Array.isArray(parts))
      throw new Error("Invalid stored HUNT budget key");
    const offset = parts[0] === "sudoku" ? 1 : 0;
    if (parts.length !== offset + 3 || parts.slice(offset).some((n) => !Number.isSafeInteger(n)))
      throw new Error("Invalid stored HUNT budget key");
    const attacker = roster[parts[offset]], target = roster[parts[offset + 1]], generation = parts[offset + 2];
    if (attacker === void 0 || target === void 0 || generation < 1)
      throw new Error("Invalid stored HUNT budget identity");
    const logical2 = JSON.stringify([
      ...offset ? ["sudoku"] : [],
      attacker,
      target,
      generation
    ]);
    if (storedHuntKey(state, logical2) !== key)
      throw new Error("Non-canonical stored HUNT budget key");
  }
  return state.huntAttempts;
}
function pruneRetiredHuntAttempts(state) {
  const roster = rosterOf(state.teams).ids;
  const reserved = /* @__PURE__ */ new Set();
  for (const c of state.contracts)
    for (const [attacker, [, generation]] of Object.entries(
      c.rps?.predictions ?? {}
    ))
      reserved.add(
        storedHuntKey(
          state,
          huntKey(predictionTeam(state, attacker), c.teamId, generation)
        )
      );
  const expanded = expandHuntAttempts(state);
  const entries = Object.entries(expanded).filter(([key]) => {
    const parts = JSON.parse(key);
    const offset = parts[0] === "sudoku" ? 1 : 0;
    const target = roster[Number(parts[offset + 1])];
    return target !== void 0 && state.teams[target]?.generation === parts[offset + 2] || reserved.has(key);
  });
  return entries.length === Object.keys(expanded).length ? state : {
    ...state,
    huntAttempts: packHuntAttempts({
      ...state,
      huntAttempts: Object.fromEntries(entries)
    })
  };
}
function predictionKey(state, teamId) {
  const index = rosterOf(state.teams).positions.get(teamId);
  if (index === void 0)
    throw new Error("Prediction references an unknown team");
  return String(index);
}
function predictionTeam(state, key) {
  const index = Number(key), teamId = rosterOf(state.teams).ids[index];
  if (!Number.isSafeInteger(index) || String(index) !== key || teamId === void 0)
    throw new Error("Invalid prediction roster position");
  return teamId;
}
function rsaHuntKey(state, attacker, target, generation) {
  const width = rosterOf(state.teams).ids.length;
  const pair2 = Number(predictionKey(state, attacker)) * width + Number(predictionKey(state, target));
  return `r${pair2.toString(36)}:${generation}`;
}
function pruneRetiredRsaHunts(state) {
  const successfulHunts = retainCurrentRsaGuards(state);
  return successfulHunts.length === state.successfulHunts.length ? state : { ...state, successfulHunts };
}

// battles/crypto-battle/game/src/ledger-codec.ts
var TUPLE_FIELDS = {
  share: ["i", "v"],
  "cipher-pair": ["r", "kp", "p", "x"],
  "rotor-pair": ["p", "x"],
  "rsa-pair": ["n", "e", "p", "x"],
  proof: ["o", "e", "z"],
  ciphertext: ["r", "y"],
  partial: ["v", "pp", "s"],
  "sudoku-reveal": ["gr", "cl", "tg"],
  "rps-commit": ["du", "v"],
  "rps-open": ["du", "v", "h", "r"],
  "schnorr-proof": ["o", "e", "z", "y"]
};
var TUPLE_KINDS = Object.keys(TUPLE_FIELDS);
var TUPLE_METHODS = [
  "leak",
  "prove",
  "cipher",
  "fhe",
  "mpc",
  "duel"
];
var tupleCache = /* @__PURE__ */ new WeakMap();
function artifactFields(entry) {
  if (!Array.isArray(entry)) return entry;
  const tuple = entry;
  const cached = tupleCache.get(tuple);
  if (cached) return cached;
  const [kind, tm, c, g, method, t] = tuple;
  const rawKind = Number.isInteger(kind) ? TUPLE_KINDS[kind] : void 0;
  const schnorr = rawKind === "schnorr-proof";
  const k = rawKind === "schnorr-proof" ? "proof" : rawKind;
  const fieldsForKind = schnorr ? ["o", "e", "z", "y"] : k ? TUPLE_FIELDS[k] : [];
  const m = Number.isInteger(method) ? TUPLE_METHODS[method] : void 0;
  if (!k || !m || tuple.length < 6 + fieldsForKind.length || tuple.length > 7 + fieldsForKind.length)
    throw new Error("Invalid ledger tuple shape");
  const result = { k, tm, c, g, m, t };
  for (const [i, field] of fieldsForKind.entries()) {
    const value = tuple[6 + i];
    if (value === null) {
      if (!(k === "proof" && field === "e") && !(k === "cipher-pair" && field === "kp"))
        throw new Error("Missing required ledger tuple value");
    } else result[field] = value;
  }
  if (tuple.length === 7 + fieldsForKind.length) {
    const d = tuple.at(-1);
    if (typeof d !== "string") throw new Error("Invalid escaped ledger ID");
    result.d = d;
  }
  const fields = result;
  tupleCache.set(tuple, fields);
  return fields;
}
function tupleArtifact(fields) {
  const schnorr = fields.k === "proof" && fields.y !== void 0;
  const kind = schnorr ? TUPLE_KINDS.indexOf("schnorr-proof") : TUPLE_KINDS.indexOf(fields.k), method = TUPLE_METHODS.indexOf(fields.m);
  if (kind < 0 || method < 0)
    throw new Error("Unknown ledger tuple discriminant");
  const values2 = (schnorr ? ["o", "e", "z", "y"] : TUPLE_FIELDS[fields.k]).map(
    (key) => fields[key] ?? null
  );
  return [
    kind,
    fields.tm,
    fields.c,
    fields.g,
    method,
    fields.t,
    ...values2,
    ...fields.d === void 0 ? [] : [fields.d]
  ];
}
function storedTeamId(entry, teams) {
  const stored = Array.isArray(entry) ? artifactFields(entry) : entry;
  if (typeof stored.tm === "string") return stored.tm;
  if (!teams || !Number.isSafeInteger(stored.tm) || stored.tm < 0)
    throw new Error("Invalid or missing ledger team roster");
  const id = rosterOf(teams).ids[stored.tm];
  if (id === void 0)
    throw new Error("Ledger team is outside the fixed roster");
  return id;
}
function contractId(entry, teams) {
  const stored = Array.isArray(entry) ? artifactFields(entry) : entry;
  return typeof stored.c === "number" ? `${storedTeamId(stored, teams)}-c${stored.c}` : stored.c;
}
function compactContractId(teamId, id) {
  if (typeof id === "number") return id;
  const prefix2 = `${teamId}-c`;
  const n = id.startsWith(prefix2) ? Number(id.slice(prefix2.length)) : NaN;
  return Number.isSafeInteger(n) && n >= 0 && `${prefix2}${n}` === id ? n : id;
}
var completedIdCache = /* @__PURE__ */ new WeakMap();
function compactCompletedContractIds(teamId, ids) {
  const cached = completedIdCache.get(ids);
  if (cached?.teamId === teamId) return cached.ids;
  const compact = ids.map((id) => compactContractId(teamId, id));
  const result = compact.every((id, at) => id === ids[at]) ? ids : compact;
  completedIdCache.set(ids, { teamId, ids: result });
  completedIdCache.set(result, { teamId, ids: result });
  return result;
}
function deriveArtifactId(stored, teams) {
  switch (stored.k) {
    case "rps-commit":
      return `${contractId(stored, teams)}-rps-commit`;
    case "rps-open":
      return `${contractId(stored, teams)}-rps-open`;
    case "share":
      return `${contractId(stored, teams)}-share${stored.i}`;
    case "rotor-pair":
    case "rsa-pair":
    case "cipher-pair":
      return `${contractId(stored, teams)}-pair`;
    case "proof":
      return `${contractId(stored, teams)}-proof`;
    case "ciphertext":
      return `${contractId(stored, teams)}-ciphertext`;
    case "partial":
      return `${contractId(stored, teams)}-partial`;
    case "sudoku-reveal":
      return `${contractId(stored, teams)}-sudoku`;
    default: {
      const exhaustive = stored;
      throw new Error(
        `deriveArtifactId: unknown stored artifact ${JSON.stringify(exhaustive)}`
      );
    }
  }
}
function encodeArtifact(artifact, teams) {
  const tm = teams ? rosterOf(teams).positions.get(artifact.teamId) : artifact.teamId;
  if (tm === void 0)
    throw new Error("Artifact references a team outside the match");
  const base = {
    tm,
    c: compactContractId(artifact.teamId, artifact.contractId),
    g: artifact.generation,
    m: artifact.method,
    t: artifact.postedAtMs
  };
  let withoutId;
  switch (artifact.kind) {
    case "rotor-pair":
      withoutId = {
        ...base,
        k: "rotor-pair",
        p: artifact.plaintext,
        x: artifact.ciphertext
      };
      break;
    case "rsa-pair":
      withoutId = {
        ...base,
        k: "rsa-pair",
        n: artifact.n,
        e: artifact.e,
        p: artifact.plaintext,
        x: artifact.ciphertext
      };
      break;
    case "rps-commit":
      withoutId = {
        ...base,
        k: artifact.kind,
        du: artifact.duelId,
        v: artifact.commitment
      };
      break;
    case "rps-open":
      withoutId = {
        ...base,
        k: artifact.kind,
        du: artifact.duelId,
        v: artifact.commitment,
        h: artifact.hand,
        r: artifact.randomness
      };
      break;
    case "share":
      withoutId = {
        ...base,
        k: "share",
        i: artifact.shareIndex,
        v: artifact.value
      };
      break;
    case "cipher-pair":
      withoutId = {
        ...base,
        k: "cipher-pair",
        r: artifact.rung,
        ...artifact.keyPosition === void 0 ? {} : { kp: artifact.keyPosition },
        p: artifact.plaintext,
        x: artifact.ciphertext
      };
      break;
    case "proof":
      withoutId = {
        ...base,
        k: "proof",
        o: artifact.commitment,
        ...artifact.publicKey === void 0 ? {} : { y: artifact.publicKey },
        ...artifact.challenge === void 0 ? {} : { e: artifact.challenge },
        z: artifact.response
      };
      break;
    case "ciphertext":
      withoutId = { ...base, k: "ciphertext", r: artifact.r, y: artifact.y };
      break;
    case "partial":
      withoutId = {
        ...base,
        k: "partial",
        v: artifact.partial,
        pp: artifact.peerPartials,
        s: artifact.total
      };
      break;
    case "sudoku-reveal":
      withoutId = {
        ...base,
        k: "sudoku-reveal",
        gr: artifact.group,
        cl: artifact.cells,
        tg: artifact.tag
      };
      break;
    default: {
      const exhaustive = artifact;
      throw new Error(
        `encodeArtifact: unknown artifact ${JSON.stringify(exhaustive)}`
      );
    }
  }
  const derivedId = deriveArtifactId(withoutId, teams);
  const fields = derivedId === artifact.id ? withoutId : { ...withoutId, d: artifact.id };
  return teams ? tupleArtifact(fields) : fields;
}
function encodeLedger(entries, teams) {
  return entries.map(
    (entry) => teams ? encodeArtifact(entry, teams) : encodeArtifact(entry)
  );
}
function decodeArtifact(entry, teams) {
  const stored = artifactFields(entry);
  const id = stored.d ?? deriveArtifactId(stored, teams);
  const { g: generation, m: method, t: postedAtMs } = stored;
  const teamId = storedTeamId(stored, teams);
  const decodedContractId = contractId(stored, teams);
  switch (stored.k) {
    case "rotor-pair":
      return {
        id,
        kind: "rotor-pair",
        teamId,
        contractId: decodedContractId,
        generation,
        method,
        postedAtMs,
        plaintext: stored.p,
        ciphertext: stored.x
      };
    case "rsa-pair":
      return {
        id,
        kind: "rsa-pair",
        teamId,
        contractId: decodedContractId,
        generation,
        method,
        postedAtMs,
        n: stored.n,
        e: stored.e,
        plaintext: stored.p,
        ciphertext: stored.x
      };
    case "rps-commit":
      return {
        id,
        teamId,
        contractId: decodedContractId,
        generation,
        method,
        postedAtMs,
        kind: stored.k,
        duelId: stored.du,
        commitment: stored.v
      };
    case "rps-open":
      return {
        id,
        teamId,
        contractId: decodedContractId,
        generation,
        method,
        postedAtMs,
        kind: stored.k,
        duelId: stored.du,
        commitment: stored.v,
        hand: stored.h,
        randomness: stored.r
      };
    case "share":
      return {
        id,
        kind: "share",
        teamId,
        contractId: decodedContractId,
        generation,
        method,
        postedAtMs,
        shareIndex: stored.i,
        value: stored.v
      };
    case "cipher-pair":
      return {
        id,
        kind: "cipher-pair",
        teamId,
        contractId: decodedContractId,
        generation,
        method,
        postedAtMs,
        rung: stored.r,
        ...stored.kp === void 0 ? {} : { keyPosition: stored.kp },
        plaintext: stored.p,
        ciphertext: stored.x
      };
    case "proof":
      return {
        id,
        kind: "proof",
        teamId,
        contractId: decodedContractId,
        generation,
        method,
        postedAtMs,
        commitment: stored.o,
        ...stored.y === void 0 ? {} : { publicKey: stored.y },
        ...stored.e === void 0 ? {} : { challenge: stored.e },
        response: stored.z
      };
    case "ciphertext":
      return {
        id,
        kind: "ciphertext",
        teamId,
        contractId: decodedContractId,
        generation,
        method,
        postedAtMs,
        r: stored.r,
        y: stored.y
      };
    case "partial":
      return {
        id,
        kind: "partial",
        teamId,
        contractId: decodedContractId,
        generation,
        method,
        postedAtMs,
        partial: stored.v,
        peerPartials: stored.pp,
        total: stored.s
      };
    case "sudoku-reveal":
      return {
        id,
        kind: "sudoku-reveal",
        teamId,
        contractId: decodedContractId,
        generation,
        method,
        postedAtMs,
        group: stored.gr,
        cells: stored.cl,
        tag: stored.tg
      };
    default: {
      const exhaustive = stored;
      throw new Error(
        `decodeArtifact: unknown stored artifact ${JSON.stringify(exhaustive)}`
      );
    }
  }
}
function decodeLedger(stored, teams) {
  return stored.map((entry) => decodeArtifact(entry, teams));
}
function normalizePreMethodArtifact(artifact) {
  if (artifact.method !== void 0)
    return artifact;
  if (artifact.kind === "share") return { ...artifact, method: "leak" };
  if (artifact.kind === "proof") return { ...artifact, method: "prove" };
  return artifact;
}
function migrateStateV1(state, fromVersion) {
  if (fromVersion !== 1) {
    throw new Error(
      `ledger-codec: migrateStateV1 cannot migrate from schema version ${fromVersion} (only v1 -> v2 is defined)`
    );
  }
  if (typeof state !== "object" || state === null) {
    throw new Error(
      "ledger-codec: migrateStateV1 received a non-object v1 state"
    );
  }
  const v1 = state;
  if (!Array.isArray(v1.publicLedger)) {
    throw new Error(
      "ledger-codec: migrateStateV1: v1 state is missing a publicLedger array"
    );
  }
  return {
    ...v1,
    publicLedger: encodeLedger(
      v1.publicLedger.map(
        normalizePreMethodArtifact
      )
    )
  };
}

// battles/crypto-battle/game/src/score-reasons.ts
function scoreReasons(before, after, cause) {
  const reasons = {};
  for (const [teamId, team] of Object.entries(after.teams)) {
    if (team.score === before.teams[teamId]?.score) continue;
    const duelPoints = newDuelPoints(before, after, teamId);
    const lastHunt = team.lastRpsHunt;
    const delta = team.score - (before.teams[teamId]?.score ?? 0);
    const huntSettled = lastHunt && delta !== duelPoints && JSON.stringify(lastHunt) !== JSON.stringify(before.teams[teamId]?.lastRpsHunt);
    if (cause.kind === "op" && cause.op.kind === "rps-open" && huntSettled) {
      reasons[teamId] = duelPoints > 0 ? "duel-hunt" : "hunt";
    } else if (cause.kind === "tick" && duelPoints > 0) {
      reasons[teamId] = delta === duelPoints ? "duel" : "duel-deadline";
    } else {
      reasons[teamId] = cause.kind === "tick" ? "deadline" : operationReason(cause.op.kind, teamId !== cause.teamId);
    }
  }
  return reasons;
}
function operationReason(kind, otherTeam) {
  switch (kind) {
    case "claim-steal":
      return "item-answer";
    case "use-steal":
      return otherTeam ? "item-stolen" : "item-steal";
    case "schnorr-commit":
    case "schnorr-response":
    case "prove-sudoku":
      return "prove";
    case "anamorphic":
      return "anamorphic";
    case "stark":
      return "stark";
    case "io":
      return "io";
    case "ec":
      return "ec";
    case "evolution":
      return "evolution";
    case "snark":
      return "snark";
    case "cipher":
      return "cipher";
    case "leak":
      return "leak";
    case "fhe":
      return "fhe";
    case "mpc":
      return "mpc";
    case "rps-commit":
    case "rps-open":
      return "duel";
    case "hunt":
    case "hunt-rotor":
    case "hunt-rsa":
    case "hunt-cipher":
    case "hunt-sudoku":
    case "hunt-rps":
      return otherTeam ? "hunted" : "hunt";
    case "rotate":
      return "rotate";
    case "reveal-hint":
      return "hint";
    case "declare-lightning":
    case "ready":
    case "start":
      return "coordination";
  }
}
function newDuelPoints(before, after, teamId) {
  let points = 0;
  const completed = new Set(after.teams[teamId]?.completedContractIds.map((c) => contractId({ tm: teamId, c })));
  const previous = new Set(before.teams[teamId]?.completedContractIds.map((c) => contractId({ tm: teamId, c })));
  const retained = new Map(after.contracts.map((order) => [order.id, order]));
  for (const order of before.contracts) {
    if (order.teamId !== teamId || order.task.kind !== "rps-duel" || order.status !== "open") continue;
    if (!completed.has(order.id) || previous.has(order.id)) continue;
    const settled = retained.get(order.id);
    if (settled?.rps?.outcome === "draw") points += after.config.scores.duelDraw;
    if (!settled || settled.rps?.outcome === "win" || settled.rps?.outcome === "forfeit-win") points += after.config.scores.duelWin;
  }
  return points;
}

// runtimes/battle/coordination-plugin-sdk.js
var defineCoordinationPlugin = (plugin) => plugin;

// battles/crypto-battle/game/src/score-steal.ts
var import_node_crypto = require("node:crypto");
function initialSteal(ctx) {
  const inputs = ctx.deploymentInputs ?? {};
  if (!ctx.teamIds.some((id) => inputs[id]?.CoordinationItemEnabled === "true")) return void 0;
  const players = {};
  for (const id of ctx.teamIds) {
    const input = inputs[id];
    if (input?.CoordinationItemEnabled !== "true")
      throw new Error("Score item settings must match across completed team deployments");
    let value;
    try {
      value = JSON.parse(input.CoordinationPrivateItem ?? "");
    } catch {
      throw new Error("Score item deployment material is missing");
    }
    const material = value;
    if (!material || !Number.isInteger(material.key) || Number(material.key) < 1 || Number(material.key) > 9 || typeof material.receipt !== "string" || !/^[A-Za-z0-9]{32}$/.test(material.receipt))
      throw new Error("Invalid score item deployment material");
    const parameterName = input.CoordinationParameterName;
    const consoleUrl = input.CoordinationParameterConsoleUrl;
    if (!parameterName?.startsWith("/tc-") || parameterName.length > 92 || !consoleUrl || consoleUrl.length > 300 || !/^https:\/\/[a-z0-9-]+\.console\.aws\.amazon\.com\/systems-manager\/parameters\//.test(
      consoleUrl ?? ""
    ))
      throw new Error("Invalid score item resource location");
    players[id] = {
      key: Number(material.key),
      receipt: material.receipt,
      parameterName,
      consoleUrl,
      status: "waiting"
    };
  }
  return { players, transfers: [] };
}
function stealTask(state, teamId, contractId2) {
  const material = state.scoreSteal.players[teamId];
  const digest = (0, import_node_crypto.createHmac)("sha256", state.seed).update(`score-item:${teamId}:${contractId2}`).digest();
  return {
    kind: "ssm-decrypt",
    ciphertext: (digest[0] % 10 + material.key) % 10,
    nonce: digest.subarray(1, 17).toString("hex"),
    parameterName: material.parameterName,
    consoleUrl: material.consoleUrl
  };
}
function validateSteal(state, teamId, op) {
  const item = state.scoreSteal;
  const me = item?.players[teamId];
  const reject = (error) => ({ ok: false, error });
  if (!item || !me) return reject("Score item is disabled");
  if (op.kind === "use-steal") {
    if (op.nonce !== itemNonce(state, teamId)) return reject("Score item belongs to another match");
    if (me.status !== "held") return reject("No unused score item");
    if (typeof op.targetTeamId !== "string" || op.targetTeamId === teamId || !Object.hasOwn(state.teams, op.targetTeamId) || state.teams[op.targetTeamId].score <= 0)
      return reject("Choose another team with points");
    if (item.transfers.some((t) => t.from === op.targetTeamId))
      return reject("This team has already lost points to an item");
    return { ok: true };
  }
  const order = state.contracts.find((c) => c.id === op.contractId && c.teamId === teamId);
  if (me.status !== "offered" || !order || order.status !== "open" || order.expiresAtMs <= (state.nowMs ?? 0) || order.task.kind !== "ssm-decrypt" || op.nonce !== order.task.nonce)
    return reject("Score item Order is unavailable");
  if (typeof op.material !== "string" || op.material.length > 512 || !Number.isInteger(op.answer) || op.answer < 0 || op.answer > 9)
    return reject("Paste the AWS value and enter one digit (0–9)");
  return { ok: true };
}
function correct(state, teamId, op) {
  const me = state.scoreSteal.players[teamId];
  const order = state.contracts.find((c) => c.id === op.contractId);
  if (order.task.kind !== "ssm-decrypt") return false;
  try {
    const value = JSON.parse(op.material);
    return value?.key === me.key && typeof value.receipt === "string" && (0, import_node_crypto.createHash)("sha256").update(value.receipt).digest("hex") === (0, import_node_crypto.createHash)("sha256").update(me.receipt).digest("hex") && op.answer === (order.task.ciphertext - me.key + 10) % 10;
  } catch {
    return false;
  }
}
function applySteal(state, teamId, op) {
  if (!validateSteal(state, teamId, op).ok || state.phase === "waiting" || state.phase === "ended")
    return state;
  const item = state.scoreSteal;
  const me = item.players[teamId];
  if (op.kind === "claim-steal") {
    if (!correct(state, teamId, op)) {
      const team = state.teams[teamId];
      return {
        ...state,
        teams: {
          ...state.teams,
          [teamId]: { ...team, score: Math.max(0, team.score - state.config.scores.wrongProve) }
        }
      };
    }
    return {
      ...state,
      scoreSteal: { ...item, players: { ...item.players, [teamId]: { ...me, status: "held" } } },
      contracts: state.contracts.map(
        (c) => c.id === op.contractId ? { ...c, status: "completed", resolution: "item", lastSubmissionPoints: 0 } : c
      ),
      teams: {
        ...state.teams,
        [teamId]: {
          ...state.teams[teamId],
          completedContractIds: [...state.teams[teamId].completedContractIds, op.contractId]
        }
      }
    };
  }
  const target = state.teams[op.targetTeamId];
  const points = Math.min(10, target.score);
  return {
    ...state,
    scoreSteal: {
      players: { ...item.players, [teamId]: { ...me, status: "spent" } },
      transfers: [
        ...item.transfers,
        { from: op.targetTeamId, to: teamId, points, atMs: state.nowMs ?? 0 }
      ]
    },
    teams: {
      ...state.teams,
      [teamId]: { ...state.teams[teamId], score: state.teams[teamId].score + points },
      [op.targetTeamId]: { ...target, score: target.score - points }
    }
  };
}
function projectSteal(state, teamId) {
  const item = state.scoreSteal;
  if (!item) return void 0;
  return {
    nonce: itemNonce(state, teamId),
    held: item.players[teamId]?.status === "held",
    targets: Object.values(state.teams).filter((t) => t.teamId !== teamId).map((t) => ({
      teamId: t.teamId,
      name: t.teamName ?? t.teamId,
      score: t.score,
      points: Math.min(10, t.score),
      protected: item.transfers.some((x) => x.from === t.teamId)
    })),
    notices: item.transfers.filter((t) => t.from === teamId || t.to === teamId)
  };
}
function itemNonce(state, teamId) {
  return (0, import_node_crypto.createHmac)("sha256", state.seed).update(`use-score-item:${teamId}`).digest("hex").slice(0, 32);
}

// battles/crypto-battle/game/src/prng.ts
var import_node_crypto2 = require("node:crypto");

// battles/crypto-battle/game/src/field.ts
var P = 2n ** 61n - 1n;
var HAND_PRIME = 97n;
function mod(a, p = P) {
  const r = a % p;
  return r < 0n ? r + p : r;
}
function add(a, b, p = P) {
  return mod(a + b, p);
}
function sub(a, b, p = P) {
  return mod(a - b, p);
}
function mul(a, b, p = P) {
  return mod(a * b, p);
}
function pow(base, exp, p = P) {
  if (exp < 0n) {
    throw new RangeError(`field.pow: negative exponent ${exp} (use inv() first)`);
  }
  let result = 1n;
  let b = mod(base, p);
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = mul(result, b, p);
    b = mul(b, b, p);
    e >>= 1n;
  }
  return result;
}
function inv(a, p = P) {
  const x = mod(a, p);
  if (x === 0n) {
    throw new RangeError("field.inv: 0 has no multiplicative inverse");
  }
  let [oldR, r] = [x, p];
  let [oldS, s] = [1n, 0n];
  while (r !== 0n) {
    const q = oldR / r;
    [oldR, r] = [r, oldR - q * r];
    [oldS, s] = [s, oldS - q * s];
  }
  if (oldR !== 1n) {
    throw new RangeError(`field.inv: ${a} is not invertible mod ${p} (gcd = ${oldR})`);
  }
  return mod(oldS, p);
}

// battles/crypto-battle/game/src/prng.ts
function deriveBytes(seed, label, counter) {
  return (0, import_node_crypto2.createHash)("sha256").update(`${seed}|${label}|${counter}`, "utf8").digest();
}
function deriveBigInt(seed, label, counter, p = P) {
  const bytes = deriveBytes(seed, label, counter);
  let value = 0n;
  for (const byte of bytes) {
    value = value << 8n | BigInt(byte);
  }
  return mod(value, p);
}
function deriveStream(seed, label, count, p = P) {
  if (count < 0) {
    throw new RangeError(`prng.deriveStream: negative count ${count}`);
  }
  return Array.from({ length: count }, (_unused, i) => deriveBigInt(seed, label, i, p));
}

// battles/crypto-battle/game/src/curriculum.ts
var SHORT = ["caesar", "vigenere", "homomorphic-sum", "masked-total", "reveal-share", "rsa-encrypt", "rsa-decrypt"];
var CHAINED = ["rotor-encrypt", "enigma-encrypt", "zk-sudoku"];
var ADVANCED = ["ecdsa-sign", "ec-add", "snark-constraints", "stark-trace", "io-equivalence", "anamorphic-rejection"];
var TOPICS = [...SHORT, ...CHAINED, ...ADVANCED];
var WARM_UP = [SHORT.filter((topic) => topic !== "caesar"), [...SHORT, ...CHAINED]];
var OPENING = 2;
function curriculumPlan(seed, index, base, shareCount = 5) {
  if (index === 0) return { ...base, taskKind: "caesar-shift", rung: "caesar", privacyConstraint: "none", requestedShareIndices: [] };
  if (index === 1) {
    const share2 = 1 + Number(deriveBigInt(seed, "curriculum:opening-share", 0, BigInt(shareCount)));
    return { ...base, taskKind: "reveal-share", rung: void 0, privacyConstraint: "none", requestedShareIndices: [share2] };
  }
  let offset = index - OPENING, round = 0;
  while (offset >= (WARM_UP[round] ?? TOPICS).length) offset -= (WARM_UP[round++] ?? TOPICS).length;
  const bag = [...WARM_UP[round] ?? TOPICS];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Number(deriveBigInt(seed, `curriculum:${round}`, i, BigInt(i + 1)));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  const topic = bag[offset];
  if (topic === "caesar" || topic === "vigenere")
    return { ...base, taskKind: "caesar-shift", rung: topic, keyPosition: topic === "vigenere" ? round % 3 : void 0, privacyConstraint: "none", requestedShareIndices: [] };
  return {
    ...base,
    rung: void 0,
    taskKind: topic,
    privacyConstraint: topic === "reveal-share" ? "must-disclose" : topic === "rotor-encrypt" || topic === "rsa-encrypt" ? "none" : "no-raw-disclosure",
    requestedShareIndices: topic === "reveal-share" ? [round % shareCount + 1] : []
  };
}

// battles/crypto-battle/game/src/evolution-model.ts
var ENIGMA_WHEEL = [1, 3, 0, 2];
var ENIGMA_REFLECTOR = [1, 0, 3, 2];
var ECDSA_MULTIPLES = [null, [0, 1], [1, 3], [3, 3], [3, 2], [1, 2], [0, 4]];

// battles/crypto-battle/game/src/evolution.ts
var mod2 = (x, n) => (x % n + n) % n;
function enigmaEncrypt(input, initial) {
  return input.map((m, i) => {
    const pos = mod2(initial + i + 1, 4);
    const forward = mod2(ENIGMA_WHEEL[mod2(m + pos, 4)] - pos, 4);
    const reflected = ENIGMA_REFLECTOR[forward];
    return mod2(ENIGMA_WHEEL.indexOf(mod2(reflected + pos, 4)) - pos, 4);
  });
}
function inverse7(x) {
  for (let i = 1; i < 7; i++) if (mod2(x * i, 7) === 1) return i;
  throw new Error("No inverse modulo7");
}
function evolutionAnswer(task) {
  if (task.kind === "rsa-decrypt") return [Number(BigInt(task.ciphertext) ** BigInt(task.d) % BigInt(task.n))];
  if (task.kind === "enigma-encrypt") return enigmaEncrypt(task.plaintext, task.initial);
  const r = ECDSA_MULTIPLES[task.k][0];
  return [r, mod2(inverse7(task.k) * (task.hash + task.d * r), 7)];
}
function evolutionTask(kind, bytes) {
  if (kind === "rsa-decrypt") {
    const m = bytes[0] % 9 + 1;
    return { kind, ciphertext: m ** 3 % 15, d: 3, n: 15 };
  }
  if (kind === "enigma-encrypt") return { kind, initial: bytes[0] % 4, plaintext: bytes.slice(1, 2).map((x) => x % 4) };
  const d = bytes[0] % 6 + 1, k = bytes[1] % 4 + 2;
  let hash = bytes[2] % 7;
  const r = ECDSA_MULTIPLES[k][0];
  if (mod2(hash + d * r, 7) === 0) hash = mod2(hash + 1, 7);
  return { kind, d, k, hash };
}
function parseEvolutionAnswer(answer) {
  return typeof answer === "string" && /^[0-9]( [0-9])?$/.test(answer) ? answer.split(" ").map(Number) : void 0;
}

// battles/crypto-battle/game/src/pacing.ts
var MATCH_PACING = {
  answerSeconds: 180,
  arrivalSeconds: 30,
  arrivalJitterSeconds: 10
};
function pacingConfig(settings) {
  const { answerSeconds, arrivalSeconds, arrivalJitterSeconds } = settings;
  if (!Number.isInteger(answerSeconds) || answerSeconds < 30 || answerSeconds > 900)
    throw new Error("answerSeconds must be an integer from 30 to 900");
  if (!Number.isInteger(arrivalSeconds) || arrivalSeconds < 10 || arrivalSeconds > 300)
    throw new Error("arrivalSeconds must be an integer from 10 to 300");
  if (!Number.isInteger(arrivalJitterSeconds) || arrivalJitterSeconds < 0 || arrivalJitterSeconds >= arrivalSeconds)
    throw new Error("arrivalJitterSeconds must be an integer from 0 up to arrivalSeconds-1");
  return {
    contractTtlMs: answerSeconds * 1e3,
    rushContractTtlMs: answerSeconds * 1e3,
    contractIntervalMs: arrivalSeconds * 1e3,
    onboardingFollowUpMs: arrivalSeconds * 1e3,
    orderArrivalJitterMs: arrivalJitterSeconds * 1e3
  };
}

// battles/crypto-battle/game/src/match-length.ts
var MAX_MATCH_DURATION_MS = 240 * 6e4;
function readMatchDuration(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return { ok: false, rejection: "not-a-number" };
  if (value <= 0 || value > MAX_MATCH_DURATION_MS) return { ok: false, rejection: "out-of-range" };
  return { ok: true, durationMs: value };
}
function thirds(lengthMs) {
  return { matchDurationMs: lengthMs, phaseBoundaries: { buildToPressureMs: Math.floor(lengthMs / 3), pressureToEndgameMs: Math.floor(2 * lengthMs / 3) } };
}
function rescheduled(state, config) {
  const start = state.startedAtMs;
  if (start === void 0) return {};
  const oldEnd = start + state.config.matchDurationMs;
  const newEnd = start + config.matchDurationMs;
  const deadline = (order) => Math.min(newEnd, order.expiresAtMs === oldEnd ? order.issuedAtMs + (order.kind === "rush" ? config.rushContractTtlMs : config.contractTtlMs) : order.expiresAtMs);
  const moved = /* @__PURE__ */ new Map();
  const contracts = state.contracts.map((order) => {
    const expiresAtMs = order.status === "open" ? deadline(order) : order.expiresAtMs;
    if (expiresAtMs === order.expiresAtMs) return order;
    moved.set(order.id, expiresAtMs);
    return { ...order, expiresAtMs };
  });
  if (moved.size === 0) return {};
  const lightning = state.endgameLightning;
  if (lightning?.status !== "awarded") return { contracts };
  const cards = Object.fromEntries(Object.entries(lightning.cards).map(([teamId, card]) => {
    const expiresAtMs = card.status === "armed" ? moved.get(card.contractId) : void 0;
    return [teamId, expiresAtMs === void 0 ? card : { ...card, expiresAtMs }];
  }));
  return { contracts, endgameLightning: { ...lightning, cards } };
}
function withMatchDuration(state, reported) {
  if (reported === void 0 || state.phase === "ended") return state;
  const read = readMatchDuration(reported);
  if (!read.ok) {
    return state.matchDurationRejection === read.rejection ? state : { ...state, matchDurationRejection: read.rejection };
  }
  const { matchDurationRejection: _accepted, ...rest } = state;
  const accepted = state.platformMatchDurationMs === read.durationMs && state.matchDurationRejection === void 0 ? state : { ...rest, platformMatchDurationMs: read.durationMs };
  const start = accepted.startedAtMs;
  if (start === void 0) {
    const provisional = thirds(read.durationMs);
    return provisional.matchDurationMs === accepted.config.matchDurationMs && provisional.phaseBoundaries.buildToPressureMs === accepted.config.phaseBoundaries.buildToPressureMs && provisional.phaseBoundaries.pressureToEndgameMs === accepted.config.phaseBoundaries.pressureToEndgameMs ? accepted : { ...accepted, config: { ...accepted.config, ...provisional } };
  }
  const matchDurationMs = Math.max(0, read.durationMs - start);
  if (matchDurationMs === accepted.config.matchDurationMs) return accepted;
  const config = { ...accepted.config, matchDurationMs };
  return { ...accepted, ...rescheduled(accepted, config), config };
}
function startedTiming(state) {
  const reported = state.platformMatchDurationMs;
  return reported === void 0 || state.startedAtMs === void 0 ? state : { ...state, config: { ...state.config, ...thirds(Math.max(0, reported - state.startedAtMs)) } };
}
function waitingRemainingMs(state) {
  return state.platformMatchDurationMs === void 0 ? state.config.matchDurationMs : Math.max(0, state.platformMatchDurationMs - (state.nowMs ?? 0));
}

// battles/crypto-battle/game/src/anamorphic.ts
var mod3 = (n) => (n % 7 + 7) % 7;
function anamorphicPower(base, exponent) {
  let result = 1;
  for (let i = 0; i < exponent; i++) result = mod3(result * base);
  return result;
}
function anamorphicEncrypt(message, key, randomness) {
  return [anamorphicPower(3, randomness), mod3(message * anamorphicPower(anamorphicPower(3, key), randomness))];
}
function anamorphicDecrypt(cipher, key) {
  const mask = anamorphicPower(cipher[0], key);
  const inverse = [1, 2, 3, 4, 5, 6].find((n) => n * mask % 7 === 1);
  if (inverse === void 0) throw new Error("invalid multiplicative ciphertext");
  return mod3(cipher[1] * inverse);
}
var ANAMORPHIC_LOOKUPS = Array.from({ length: 64 }, (_, n) => Array.from({ length: 6 }, (_2, i) => n >> i & 1)).filter((row2) => row2.reduce((a, b) => a + b, 0) === 3);
function anamorphicAnswer(task) {
  if (task.exercise === "encrypt") return [task.secretBits.indexOf(task.targetBit) + 1];
  if (task.exercise === "decrypt") return [anamorphicDecrypt(task.candidates[0], task.ordinaryKey)];
  if (task.exercise === "probability") return [task.tickets.reduce((sum, count, i) => sum + (task.secretBits[i] === task.targetBit ? count : 0), 0)];
  const selected = task.secretBits.indexOf(task.targetBit);
  if (selected < 0) throw new Error("no matching candidate");
  return [selected + 1, anamorphicDecrypt(task.candidates[selected], task.ordinaryKey), task.tickets.reduce((sum, count, i) => sum + (task.secretBits[i] === task.targetBit ? count : 0), 0)];
}
function anamorphicUniformIndex(nextByte, bound) {
  if (!Number.isInteger(bound) || bound < 1 || bound > 256) throw new Error("invalid random bound");
  const limit = 256 - 256 % bound;
  for (; ; ) {
    const byte = nextByte();
    if (!Number.isInteger(byte) || byte < 0 || byte > 255) throw new Error("invalid random byte");
    if (byte < limit) return byte % bound;
  }
}
function anamorphicTask(nextByte) {
  const pick = (bound) => anamorphicUniformIndex(nextByte, bound);
  const ordinaryKey = 1 + pick(5), message = 1 + pick(6);
  const lookup = ANAMORPHIC_LOOKUPS[pick(20)], targetBit = pick(2);
  const trials = [0, 1, 2, 3, 4, 5];
  for (let i = 5; i > 0; i--) {
    const j = pick(i + 1);
    [trials[i], trials[j]] = [trials[j], trials[i]];
  }
  return { kind: "anamorphic-rejection", ordinaryKey, candidates: trials.map((r) => anamorphicEncrypt(message, ordinaryKey, r)), secretBits: trials.map((r) => lookup[r]), targetBit, tickets: trials.map(() => 1 + pick(3)) };
}
function parseAnamorphicAnswer(answer, task) {
  if (task?.exercise) {
    const pattern = task.exercise === "probability" ? /^[3-9]$/ : /^[1-6]$/;
    return typeof answer === "string" && pattern.test(answer) ? [Number(answer)] : void 0;
  }
  return typeof answer === "string" && /^[1-6] [1-6] [3-9]$/.test(answer) ? answer.split(" ").map(Number) : void 0;
}

// battles/crypto-battle/game/src/stark.ts
var mod4 = (n) => (n % 7 + 7) % 7;
function starkPolynomials(task) {
  const [a, b, c] = task.trace;
  const trace = [mod4(5 * a + 5 * b + 5 * c), mod4(5 * a + 6 * b + 3 * c), mod4(5 * a + 3 * b + 6 * c)];
  const constraint = Array(5).fill(0);
  for (let i = 0; i < 3; i++) {
    constraint[i] = mod4(constraint[i] + trace[i] * 2 ** i);
    for (let j = 0; j < 3; j++) constraint[i + j] = mod4(constraint[i + j] - trace[i] * trace[j]);
  }
  const divisor = [2, 4, 1];
  const remainder3 = [...constraint], quotient = Array(3).fill(0);
  for (let degree = 4; degree >= 2; degree--) {
    const coefficient = remainder3[degree];
    quotient[degree - 2] = coefficient;
    for (let j = 0; j < 3; j++) remainder3[degree - 2 + j] = mod4(remainder3[degree - 2 + j] - coefficient * divisor[j]);
  }
  const folded = [mod4(quotient[0] + task.beta * quotient[1]), quotient[2]];
  return { trace, constraint, divisor, quotient, remainder: remainder3.slice(0, 2), folded };
}
function starkAnswer(task) {
  const [a, b, c] = task.trace, p = starkPolynomials(task);
  return [mod4(b - a * a), mod4(c - b * b), p.remainder[0], p.folded[0]];
}
function starkTask(bytes) {
  if (bytes.length < 4) throw new Error("starkTask requires four bytes");
  const a = bytes[0] % 7;
  const b = mod4(a * a + (bytes[3] % 4 === 0 ? 0 : bytes[1] % 7));
  const c = mod4(b * b + (bytes[3] % 4 === 0 ? 0 : bytes[2] % 7));
  return { kind: "stark-trace", trace: [a, b, c], beta: 1 + bytes[3] % 6 };
}
function parseStarkAnswer(answer) {
  return typeof answer === "string" && /^[0-6]( [0-6]){3}$/.test(answer) ? answer.split(" ").map(Number) : void 0;
}

// battles/crypto-battle/game/src/io.ts
var mod5 = (n, p) => (n % p + p) % p;
function ioTables(task) {
  return [
    [0, 1, 2, 3].map((x) => mod5(task.a * x + task.b, 5)),
    [0, 1, 2, 3].map((x) => mod5(task.a * (x + task.d) + task.c, 5))
  ];
}
function ioEncode(table, offset) {
  if (!Number.isInteger(offset) || offset < 0 || offset > 3) throw new Error("offset must be 0..3");
  return { offset, cells: [0, 1, 2, 3].map((i) => table[mod5(i - offset, 4)]) };
}
function ioRotations(mask = 15) {
  if (!Number.isInteger(mask) || mask < 1 || mask > 15) throw new Error("rotation mask must be 1..15");
  return [0, 1, 2, 3].filter((r) => (mask & 1 << r) !== 0);
}
function ioDistribution(table, mask = 15) {
  return ioRotations(mask).map((r) => ioEncode(table, r));
}
function ioOverlap(left, right, leftMask = 15, rightMask = 15) {
  const other = new Set(ioDistribution(right, rightMask).map((e) => JSON.stringify(e)));
  return ioDistribution(left, leftMask).filter((e) => other.has(JSON.stringify(e))).length;
}
function ioAnswer(task) {
  const [left, right] = ioTables(task);
  return [left[task.missing[0]], right[task.missing[1]], Number(left.every((v, i) => v === right[i])), ioOverlap(left, right, task.rotations?.[0], task.rotations?.[1])];
}
function ioTask(bytes) {
  if (bytes.length < 7) throw new Error("ioTask requires seven bytes");
  const a = 1 + bytes[0] % 4, b = bytes[1] % 5, d = 1 + bytes[2] % 4;
  const delta = bytes[3] % 2 === 0 ? 0 : 1 + bytes[4] % 4;
  return { kind: "io-equivalence", a, b, d, c: mod5(b - a * d + delta, 5), missing: [bytes[5] % 4, bytes[6] % 4], rotations: [1 + bytes[5] % 15, 1 + bytes[6] % 15] };
}
function parseIoAnswer(value) {
  return typeof value === "string" && /^[0-4] [0-4] [01] [0-4]$/.test(value) ? value.split(" ").map(Number) : void 0;
}

// battles/crypto-battle/game/src/snark.ts
var mod6 = (n) => (n % 7 + 7) % 7;
function constraintResiduals(task) {
  const [a, b, c] = task.rows;
  return [
    mod6(a[0] + a[1] - a[2]),
    mod6(b[0] * b[1] - b[2]),
    mod6(c[0] + c[1] - c[2]),
    mod6(a[2] - c[0]),
    mod6(b[2] - c[1])
  ];
}
function constraintTask(bytes) {
  const a = bytes[0] % 7, b = bytes[1] % 7, c = bytes[2] % 7, d = bytes[3] % 7;
  const residuals = bytes[4] % 8 === 0 ? [0, 0, 0, 0, 0] : bytes.slice(5, 10).map((n) => n % 7);
  if (residuals.length !== 5) throw new Error("constraintTask requires ten bytes");
  const [r0, r1, r2, r3, r4] = residuals;
  const sum = mod6(a + b - r0), product = mod6(c * d - r1);
  const left = mod6(sum - r3), right = mod6(product - r4);
  return { kind: "snark-constraints", rows: [[a, b, sum], [c, d, product], [left, right, mod6(left + right - r2)]] };
}
function parseResiduals(answer) {
  return typeof answer === "string" && /^[0-6]( [0-6]){4}$/.test(answer) ? answer.split(" ").map(Number) : void 0;
}

// battles/crypto-battle/game/src/ec.ts
var mod7 = (n) => (n % 7 + 7) % 7;
function onCurve(p) {
  return p === null || p.length === 2 && p.every((n) => Number.isInteger(n) && n >= 0 && n < 7) && mod7(p[1] * p[1]) === mod7(p[0] ** 3 + 2 * p[0] + 3);
}
function inverse72(n) {
  const value = mod7(n);
  for (let i = 1; i < 7; i++) if (mod7(value * i) === 1) return i;
  throw new Error("zero has no inverse");
}
function addPoints(p, q) {
  if (!onCurve(p) || !onCurve(q)) throw new Error("point is not on this curve");
  if (p === null) return q;
  if (q === null) return p;
  if (p[0] === q[0] && mod7(p[1] + q[1]) === 0) return null;
  const slope = p[0] === q[0] ? mod7((3 * p[0] ** 2 + 2) * inverse72(2 * p[1])) : mod7((q[1] - p[1]) * inverse72(q[0] - p[0]));
  const x = mod7(slope * slope - p[0] - q[0]);
  return [x, mod7(slope * (p[0] - x) - p[1])];
}
var CURVE_POINTS = [null, ...Array.from({ length: 49 }, (_, i) => [Math.floor(i / 7), i % 7]).filter(onCurve)];
function parsePoint(s) {
  if (s === "O") return null;
  if (typeof s !== "string" || !/^\d \d$/.test(s)) return void 0;
  const p = s.split(" ").map(Number);
  return onCurve(p) ? p : void 0;
}

// battles/crypto-battle/game/src/reducer.ts
var import_node_crypto3 = require("node:crypto");

// battles/crypto-battle/game/src/schnorr.ts
var SCHNORR = { p: 23, q: 11, g: 2 };
function power(base, exponent) {
  let value = 1;
  for (let i = 0; i < exponent; i++) value = value * base % SCHNORR.p;
  return value;
}
function scalar(value) {
  return Number.isInteger(value) && value >= 0 && value < SCHNORR.q;
}
function group(value) {
  return Number.isInteger(value) && value > 0 && value < SCHNORR.p && power(value, SCHNORR.q) === 1;
}
function verifySchnorr(y, a, e, z) {
  return group(y) && group(a) && scalar(e) && scalar(z) && power(SCHNORR.g, z) === a * power(y, e) % SCHNORR.p;
}

// battles/crypto-battle/game/src/hunt-result.ts
function storeLastHunt(state, result) {
  const tuple = [
    Number(predictionKey(state, result.targetTeamId)),
    result.generation,
    result.via === "rotor" ? 2 : result.via === "sudoku" ? 1 : 0,
    result.outcome === "hit" ? 1 : 0
  ];
  return result.points === void 0 ? tuple : [...tuple, result.points];
}
function readLastHunt(state, value) {
  if (!Array.isArray(value)) return value;
  const [target, generation, via, outcome, points] = value;
  if (value.length !== 4 && value.length !== 5 || !Number.isSafeInteger(generation) || generation < 1 || ![0, 1, 2].includes(via) || ![0, 1].includes(outcome) || points !== void 0 && (typeof points !== "number" || !Number.isFinite(points)))
    throw new Error("Invalid stored HUNT verdict");
  return {
    targetTeamId: predictionTeam(state, String(target)),
    generation,
    ...via === 0 ? {} : { via: via === 1 ? "sudoku" : "rotor" },
    outcome: outcome === 1 ? "hit" : "miss",
    ...points === void 0 ? {} : { points }
  };
}

// battles/crypto-battle/game/src/ladder.ts
var DICE = ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
var CIPHER_RUNGS = {
  caesar: {
    rung: "caesar",
    keyLength: 1,
    symbols: DICE,
    pairsToBreak: 1,
    plaintextLength: 3,
    huntBonus: 8
  },
  vigenere: {
    rung: "vigenere",
    keyLength: 3,
    symbols: DICE,
    // Each issued Order is one position of the public three-position cycle.
    // Three DISTINCT positions, not three arbitrary records, reveal the key.
    pairsToBreak: 3,
    plaintextLength: 1,
    huntBonus: 25
  }
};
var ALL_CIPHER_RUNGS = ["caesar", "vigenere"];
function rungSpec(rung) {
  return CIPHER_RUNGS[rung];
}
function encryptWithRung(plaintext, key, rung, keyPosition = 0) {
  const modulus = rungSpec(rung).symbols.length;
  if (!validCipherKey(key, rung)) throw new Error("encryptWithRung: invalid key");
  switch (rung) {
    case "caesar":
      return plaintext.map((value) => (value + cipherKeyAt(key, 0)) % modulus);
    case "vigenere":
      return plaintext.map((value, i) => (value + cipherKeyAt(key, keyPosition + i)) % modulus);
    default: {
      const exhaustive = rung;
      throw new Error(`encryptWithRung: unhandled rung ${String(exhaustive)}`);
    }
  }
}
function parseAnswer(raw, rung) {
  const { symbols } = rungSpec(rung);
  if (!Array.isArray(raw) || raw.some((token) => typeof token !== "string")) return void 0;
  const values2 = [];
  for (const token of raw) {
    const trimmed = token.trim();
    const bySymbol = symbols.indexOf(trimmed);
    if (bySymbol >= 0) {
      values2.push(bySymbol);
      continue;
    }
    if (!/^\d+$/.test(trimmed)) return void 0;
    const numeric = Number(trimmed);
    if (numeric >= symbols.length) return void 0;
    values2.push(numeric);
  }
  return values2;
}
function isCipherRung(value) {
  return typeof value === "string" && Object.hasOwn(CIPHER_RUNGS, value);
}
function validCipherKey(value, rung) {
  const spec = rungSpec(rung);
  const part = (n) => typeof n === "number" && Number.isInteger(n) && n >= 0 && n < spec.symbols.length;
  return rung === "caesar" ? part(value) : Array.isArray(value) && value.length === spec.keyLength && value.every(part);
}
function cipherKeyAt(key, position) {
  if (typeof key === "number") return key;
  const value = key[position % key.length];
  if (value === void 0) throw new Error("cipherKeyAt: missing key position");
  return value;
}
function exposedKeyPositions(pairs, rung) {
  const length = rungSpec(rung).keyLength;
  return [...new Set(pairs.flatMap((pair2) => pair2.plaintext.map((_, i) => ((pair2.keyPosition ?? 0) + i) % length)))].sort();
}

// battles/crypto-battle/game/src/shamir.ts
function share(secret, t, n, coeffs, p = P) {
  if (!Number.isInteger(t) || t < 1) {
    throw new RangeError(`shamir.share: threshold t must be a positive integer, got ${t}`);
  }
  if (!Number.isInteger(n) || n < t) {
    throw new RangeError(`shamir.share: n (${n}) must be >= threshold t (${t})`);
  }
  if (coeffs.length !== t - 1) {
    throw new RangeError(`shamir.share: expected ${t - 1} coefficients for threshold ${t}, got ${coeffs.length}`);
  }
  const evalAt = (x) => {
    let acc = mod(secret, p);
    let xPow = x;
    for (const c of coeffs) {
      acc = add(acc, mul(c, xPow, p), p);
      xPow = mul(xPow, x, p);
    }
    return acc;
  };
  const shares = [];
  for (let i = 1; i <= n; i += 1) {
    shares.push({ index: i, value: evalAt(BigInt(i)) });
  }
  return shares;
}

// battles/crypto-battle/game/src/sudoku.ts
var SUDOKU_SIZE = 4;
var SUDOKU_CELLS = SUDOKU_SIZE * SUDOKU_SIZE;
var SUDOKU_DIGITS = [1, 2, 3, 4];
var SUDOKU_GIVEN_COUNT = 8;
var CONSTRAINT_GROUPS = (() => {
  const groups = [];
  for (let r = 0; r < SUDOKU_SIZE; r += 1) groups.push([0, 1, 2, 3].map((c) => r * SUDOKU_SIZE + c));
  for (let c = 0; c < SUDOKU_SIZE; c += 1) groups.push([0, 1, 2, 3].map((r) => r * SUDOKU_SIZE + c));
  for (const br of [0, 2]) {
    for (const bc of [0, 2]) {
      groups.push([br * SUDOKU_SIZE + bc, br * SUDOKU_SIZE + bc + 1, (br + 1) * SUDOKU_SIZE + bc, (br + 1) * SUDOKU_SIZE + bc + 1]);
    }
  }
  return groups;
})();
var CONSTRAINT_GROUP_COUNT = CONSTRAINT_GROUPS.length;
function isFullGridShape(grid) {
  return Array.isArray(grid) && grid.length === SUDOKU_CELLS && grid.every((v) => Number.isInteger(v) && v >= 1 && v <= SUDOKU_SIZE);
}
function isValidSolution(grid) {
  if (!isFullGridShape(grid)) return false;
  return CONSTRAINT_GROUPS.every((cells) => new Set(cells.map((i) => grid[i])).size === SUDOKU_SIZE);
}
function isPermutation(pi) {
  return Array.isArray(pi) && pi.length === SUDOKU_SIZE && new Set(pi).size === SUDOKU_SIZE && pi.every((v) => Number.isInteger(v) && v >= 1 && v <= SUDOKU_SIZE);
}
var IDENTITY_PERMUTATION = [1, 2, 3, 4];
var ALL_PERMUTATIONS = (() => {
  const out = [];
  const walk = (prefix2, rest) => {
    if (rest.length === 0) {
      out.push(prefix2);
      return;
    }
    rest.forEach((v, i) => walk([...prefix2, v], [...rest.slice(0, i), ...rest.slice(i + 1)]));
  };
  walk([], [...SUDOKU_DIGITS]);
  return out;
})();
function permutationBetween(from, to) {
  if (from.length !== to.length) return void 0;
  const map = new Array(SUDOKU_SIZE).fill(0);
  for (let i = 0; i < from.length; i += 1) {
    const a = from[i] ?? 0;
    const b = to[i] ?? 0;
    if (a === 0 || b === 0) {
      if (a !== b) return void 0;
      continue;
    }
    const seen = map[a - 1];
    if (seen === 0) map[a - 1] = b;
    else if (seen !== b) return void 0;
  }
  if (map.some((v) => v === 0)) return void 0;
  return isPermutation(map) ? map : void 0;
}
function partialPermutationBetween(from, to) {
  if (from.length !== to.length) return void 0;
  const map = new Array(SUDOKU_SIZE).fill(0);
  for (let i = 0; i < from.length; i += 1) {
    const a = from[i] ?? 0;
    const b = to[i] ?? 0;
    if (b === 0) continue;
    if (a === 0) return void 0;
    const seen = map[a - 1];
    if (seen === 0) map[a - 1] = b;
    else if (seen !== b) return void 0;
  }
  const targets = map.filter((v) => v !== 0);
  if (new Set(targets).size !== targets.length) return void 0;
  return map;
}
function samePermutation(a, b) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}
var ALL_SOLUTIONS = (() => {
  const solutions = [];
  const grid = new Array(SUDOKU_CELLS).fill(0);
  const peersOf = CONSTRAINT_GROUPS.reduce((acc, cells) => {
    for (const cell of cells) {
      for (const other of cells) if (other !== cell && !(acc[cell] ??= []).includes(other)) acc[cell]?.push(other);
    }
    return acc;
  }, []);
  const fill = (cell) => {
    if (cell === SUDOKU_CELLS) {
      solutions.push([...grid]);
      return;
    }
    for (const digit of SUDOKU_DIGITS) {
      if ((peersOf[cell] ?? []).some((p) => grid[p] === digit)) continue;
      grid[cell] = digit;
      fill(cell + 1);
      grid[cell] = 0;
    }
  };
  fill(0);
  return solutions;
})();
function solutionsConsistentWith(puzzle) {
  return ALL_SOLUTIONS.filter((s) => puzzle.every((v, i) => v === 0 || v === s[i]));
}
function recoverableSolutions(puzzle, opened) {
  const relabelled = new Array(SUDOKU_CELLS).fill(0);
  for (const reveal of opened) {
    (CONSTRAINT_GROUPS[reveal.group] ?? []).forEach((cell, at) => {
      relabelled[cell] = reveal.cells[at] ?? 0;
    });
  }
  return solutionsConsistentWith(puzzle).filter(
    (candidate) => partialPermutationBetween(candidate, relabelled) !== void 0
  );
}

// battles/crypto-battle/game/src/fixtures.ts
function deriveSecret(seed, teamId, generation, p) {
  return deriveBigInt(seed, `secret:${teamId}:${generation}`, generation, p);
}
var RSA_PARAMETERS = [[3, 11, 3], [5, 11, 3], [5, 13, 5], [7, 11, 7]];
function deriveRsaKey(seed, teamId, generation) {
  const index = Number(deriveBigInt(seed, `rsa-key:${teamId}:${generation}`, 0, BigInt(RSA_PARAMETERS.length)));
  const [p, q, e] = RSA_PARAMETERS[index];
  return { n: p * q, e, p, q, d: Number(inv(BigInt(e), BigInt((p - 1) * (q - 1)))) };
}
function deriveRsaPlaintext(seed, contractId2) {
  return 2 + Number(deriveBigInt(seed, `rsa-plaintext:${contractId2}`, 0, 8n));
}
function deriveRotorPositions(seed, teamId, generation) {
  const [a, b] = deriveStream(seed, `rotor-key:${teamId}:${generation}`, 2, 4n);
  return { a: Number(a), b: Number(b) };
}
function deriveRotorPlaintext(seed, contractId2) {
  return deriveStream(seed, `rotor-plaintext:${contractId2}`, 4, 4n).map(Number);
}
function deriveCoefficients(seed, teamId, generation, threshold, p) {
  return deriveStream(seed, `coeffs:${teamId}:${generation}`, threshold - 1, p);
}
function deriveTeamGeneration(seed, teamId, generation, config) {
  const secret = deriveSecret(seed, teamId, generation, config.prime);
  const coeffs = deriveCoefficients(seed, teamId, generation, config.threshold, config.prime);
  const shares = share(secret, config.threshold, config.shareCount, coeffs, config.prime);
  return { secret, shares };
}
function deriveCipherKey(seed, teamId, generation, rung) {
  const spec = rungSpec(rung);
  if (rung === "vigenere") {
    return Array.from({ length: spec.keyLength }, (_, i) => Number(deriveBigInt(seed, `cipher-key:${rung}:${teamId}:${generation}:${i}`, generation) % BigInt(spec.symbols.length)));
  }
  const roll = deriveBigInt(seed, `cipher-key:${rung}:${teamId}:${generation}`, generation);
  return Number(roll % BigInt(spec.symbols.length));
}
function derivePlaintext(seed, contractId2, rung) {
  const spec = rungSpec(rung);
  const modulus = BigInt(spec.symbols.length);
  const values2 = [];
  for (let position = 0; position < spec.plaintextLength; position += 1) {
    const roll = deriveBigInt(seed, `cipher-plaintext:${rung}:${contractId2}`, position);
    values2.push(Number(roll % modulus));
  }
  return values2;
}
function deriveSudokuSolution(seed, teamId, generation) {
  const index = Number(
    deriveBigInt(seed, `sudoku:${teamId}:${generation}`, 0, BigInt(ALL_SOLUTIONS.length))
  );
  const solution = ALL_SOLUTIONS[index];
  if (!solution) throw new Error(`deriveSudokuSolution: no solution at index ${index}`);
  return solution;
}
function deriveSudokuPuzzle(seed, teamId, generation, solution = deriveSudokuSolution(seed, teamId, generation)) {
  const order = Array.from({ length: SUDOKU_CELLS }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Number(deriveBigInt(seed, `sudoku-givens:${teamId}:${generation}`, i, BigInt(i + 1)));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const shown = new Set(order.slice(0, SUDOKU_GIVEN_COUNT));
  return solution.map((v, i) => shown.has(i) ? v : 0);
}
function deriveRevealGroup(seed, contractId2, avoid = []) {
  const every = Array.from({ length: CONSTRAINT_GROUP_COUNT }, (_, i) => i);
  let pool = every;
  for (const excluded of avoid) {
    const candidates = every.filter((group2) => !excluded.has(group2));
    if (candidates.length > 0) {
      pool = candidates;
      break;
    }
  }
  const index = Number(deriveBigInt(seed, `sudoku-reveal:${contractId2}`, 0, BigInt(pool.length)));
  return pool[index] ?? 0;
}
function derivePermutationTag(seed, teamId, generation, pi) {
  return deriveBytes(seed, `sudoku-tag:${teamId}:${generation}:${pi.join("")}`, 0).subarray(0, 6).toString("hex");
}
function deriveContractPlan(seed, teamId, sequenceIndex, config, progression) {
  const RUSH_MODULUS = 5n;
  const TASK_ROTATION = [
    { taskKind: "reveal-share" },
    { taskKind: "caesar-shift" },
    { taskKind: "homomorphic-sum" },
    { taskKind: "zk-sudoku" },
    { taskKind: "masked-total" }
  ];
  if (sequenceIndex === 0) {
    const firstIndexRoll = deriveBigInt(seed, `contract-index:${teamId}`, 0, config.prime);
    return {
      kind: "standard",
      taskKind: "reveal-share",
      requestedShareIndices: [Number(firstIndexRoll % BigInt(config.shareCount)) + 1],
      privacyConstraint: "none"
    };
  }
  const kindRoll = deriveBigInt(seed, `contract-kind:${teamId}`, sequenceIndex, config.prime);
  const kind = kindRoll % RUSH_MODULUS === 0n ? "rush" : "standard";
  const indexRoll = deriveBigInt(seed, `contract-index:${teamId}`, sequenceIndex, config.prime);
  const slot2 = TASK_ROTATION[sequenceIndex % TASK_ROTATION.length] ?? { taskKind: "reveal-share" };
  const cycle = Math.floor(sequenceIndex / TASK_ROTATION.length);
  const mustDisclose = slot2.taskKind === "reveal-share" && cycle % 2 === 1;
  const shareIndex = mustDisclose ? Math.floor(cycle / 2) % config.shareCount + 1 : Number(indexRoll % BigInt(config.shareCount)) + 1;
  const taskKind = slot2.taskKind === "caesar-shift" && kind === "standard" && progression?.pressureToEndgameMs !== void 0 && progression.elapsedMs >= progression.pressureToEndgameMs ? "rsa-encrypt" : slot2.taskKind === "caesar-shift" && kind === "standard" && progression !== void 0 && progression.elapsedMs >= progression.buildToPressureMs && Math.floor(sequenceIndex / TASK_ROTATION.length) % 2 === 1 ? "rotor-encrypt" : slot2.taskKind;
  const privacyConstraint = mustDisclose ? "must-disclose" : taskKind === "rotor-encrypt" || taskKind === "rsa-encrypt" || taskKind === "caesar-shift" || taskKind === "reveal-share" ? "none" : "no-raw-disclosure";
  return {
    kind,
    taskKind,
    requestedShareIndices: [shareIndex],
    privacyConstraint,
    // #661 adopted time-based progression. Use the scheduled issue time,
    // never the delayed caller's current phase. Existing Orders keep their rung.
    ...taskKind === "caesar-shift" ? progression !== void 0 && progression.elapsedMs >= progression.buildToPressureMs ? { rung: "vigenere", keyPosition: Math.floor(sequenceIndex / TASK_ROTATION.length) % 3 } : { rung: "caesar" } : {}
  };
}

// battles/crypto-battle/game/src/hunt-time-slots.ts
function packHuntTimeSlots(values2) {
  const direct = packUnsignedSlots(values2);
  let previous = 0;
  const deltas = [];
  for (const value of values2) {
    if (value === 0) {
      deltas.push(0);
      continue;
    }
    const delta = value - previous;
    const encoded = delta >= 0 ? 2 * delta + 1 : -2 * delta;
    if (!Number.isSafeInteger(encoded)) return direct;
    deltas.push(encoded);
    previous = value;
  }
  const packed = packUnsignedSlots(deltas);
  const smallest = packed.text.length + 1 < direct.text.length ? { width: -packed.width, text: packed.text } : direct;
  const runs = [];
  for (const delta of deltas) {
    if (runs.length && runs.at(-1) === delta && runs[runs.length - 2] < 63)
      runs[runs.length - 2]++;
    else runs.push(1, delta);
  }
  const packedRuns = packUnsignedSlots(runs);
  const text = `${packedRuns.width}:${packedRuns.text}`;
  return text.length + 1 < smallest.text.length ? { width: 12, text } : smallest;
}
function unpackHuntTimeSlots(text, width) {
  let deltas;
  if (width === 12) {
    const separator = text.indexOf(":");
    if (separator !== 1 || !/^[1-9]$/.test(text[0])) throw new Error("Invalid HUNT time runs");
    const runs = unpackUnsignedSlots(text.slice(separator + 1), Number(text[0]));
    if (runs.length % 2) throw new Error("Incomplete HUNT time run");
    deltas = [];
    for (let i = 0; i < runs.length; i += 2) {
      const count = runs[i];
      if (count < 1 || count > 63) throw new Error("Invalid HUNT time run length");
      for (let n = 0; n < count; n++) deltas.push(runs[i + 1]);
    }
  } else {
    if (width >= 0) return unpackUnsignedSlots(text, width);
    deltas = unpackUnsignedSlots(text, -width);
  }
  let previous = 0;
  return deltas.map((value) => {
    if (value === 0) return 0;
    const delta = value % 2 ? (value - 1) / 2 : -value / 2;
    const result = previous + delta;
    if (!Number.isSafeInteger(result) || result < 1)
      throw new Error("Invalid HUNT time difference");
    previous = result;
    return result;
  });
}

// battles/crypto-battle/game/src/hunt-log.ts
var kindOf = (block) => "rsa" in block ? "rsa" : "rotor" in block ? "rotor" : "share" in block ? "share" : "sudoku";
var valuesOf = (block) => "rsa" in block ? block.rsa : "rotor" in block ? block.rotor : "share" in block ? block.share : block.sudoku;
var logIndexes = /* @__PURE__ */ new WeakMap();
var denseKey = (kind, target, generation) => `${kind}:${target}:${generation}`;
var legacyKey = (kind, attacker, target, generation) => JSON.stringify([kind, attacker, target, generation]);
function indexLog(log) {
  const cached = logIndexes.get(log);
  if (cached) return cached;
  const dense = /* @__PURE__ */ new Map(), legacy = /* @__PURE__ */ new Set();
  for (const [at, entry] of log.entries()) {
    if ("attackerTeamId" in entry)
      legacy.add(
        legacyKey(
          entry.via ?? "share",
          entry.attackerTeamId,
          entry.targetTeamId,
          entry.generation
        )
      );
    else {
      const [target, generation] = valuesOf(entry);
      const key = denseKey(kindOf(entry), target, generation);
      if (dense.has(key)) throw new Error("Duplicate dense HUNT row");
      dense.set(key, at);
    }
  }
  const timing = lastOrder(log);
  const index = { dense, legacy, ...timing };
  logIndexes.set(log, index);
  return index;
}
function lastOrder(log, requested) {
  let latestTime = requested ?? -Infinity, count = 0, maxOrder = 0;
  const visit = (time, rank) => {
    if (requested !== void 0 && time !== requested) return;
    if (time > latestTime) {
      latestTime = time;
      count = 0;
      maxOrder = 0;
    }
    if (time === latestTime) {
      count++;
      maxOrder = Math.max(maxOrder, rank + 1);
    }
  };
  for (const entry of log) {
    if ("attackerTeamId" in entry) visit(entry.atMs, 0);
    else {
      const [, , base, width, text, orderWidth, orderText] = valuesOf(entry);
      const times = unpackHuntTimeSlots(text, width);
      const ranks = readOrders(orderWidth, orderText, times);
      times.forEach((offset, i) => {
        if (offset) visit(base + offset - 1, ranks[i]);
      });
    }
  }
  return { latestTime, nextOrder: Math.max(count, maxOrder) };
}
function readOrders(width, text, times) {
  if (width === void 0 && text === void 0) return times.map(() => 0);
  if (width === void 0 || text === void 0) throw new Error("Incomplete HUNT order slots");
  let ranks;
  if (width === 11) {
    const parts = text.split(":");
    if (parts.length !== 3 || !/^[1-9]$/.test(parts[0])) throw new Error("Invalid HUNT rank dictionary");
    const dictionary = unpackUnsignedSlots(parts[1], Number(parts[0]));
    if (dictionary.length < 2 || dictionary.length > times.length || new Set(dictionary).size !== dictionary.length)
      throw new Error("Invalid HUNT rank dictionary");
    const bits = Math.ceil(Math.log2(dictionary.length));
    if (parts[2].length !== Math.ceil(times.length * bits / 6)) throw new Error("Invalid HUNT rank indices");
    ranks = [];
    let buffer = 0, remaining = 0;
    for (const digit of unpackUnsignedSlots(parts[2], 1)) {
      buffer = buffer * 64 + digit;
      remaining += 6;
      while (remaining >= bits && ranks.length < times.length) {
        remaining -= bits;
        const index = Math.floor(buffer / 2 ** remaining);
        buffer %= 2 ** remaining;
        if (index >= dictionary.length) throw new Error("Invalid HUNT rank index");
        ranks.push(dictionary[index]);
      }
    }
    if (ranks.length !== times.length || buffer !== 0) throw new Error("Invalid HUNT rank padding");
  } else if (width === 10) {
    const separator = text.indexOf(":");
    const motifWidth = Number(text.slice(0, separator));
    if (separator < 1 || !/^(?:-?[1-9]|12)$/.test(text.slice(0, separator)))
      throw new Error("Invalid HUNT order motif");
    const motif = unpackHuntTimeSlots(text.slice(separator + 1), motifWidth);
    if (!motif.length || motif.length > times.length) throw new Error("Invalid HUNT order motif");
    ranks = times.map((_, i) => motif[i % motif.length]);
  } else if (width === 0) {
    if (!/^-?\d+,-?\d+$/.test(text)) throw new Error("Invalid HUNT order progression");
    const [start, step] = text.split(",").map(Number);
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(step)) throw new Error("Invalid HUNT order progression");
    ranks = times.map((time, i) => time ? start + step * i : 0);
    if (ranks.some((rank) => !Number.isSafeInteger(rank) || rank < 0)) throw new Error("Invalid HUNT order progression");
  } else ranks = unpackHuntTimeSlots(text, width);
  if (ranks.length !== times.length || ranks.some((rank, i) => rank !== 0 && times[i] === 0))
    throw new Error("Invalid HUNT order slots");
  return ranks;
}
function packOrders(ranks, times) {
  let packed = packHuntTimeSlots(ranks);
  const prefix2 = ranks.map(() => 0);
  for (let i = 1; i < ranks.length; i++) {
    let length = prefix2[i - 1];
    while (length > 0 && ranks[i] !== ranks[length]) length = prefix2[length - 1];
    if (ranks[i] === ranks[length]) length++;
    prefix2[i] = length;
  }
  const period = ranks.length - (prefix2.at(-1) ?? 0);
  if (period < ranks.length) {
    const motif = packHuntTimeSlots(ranks.slice(0, period));
    const text2 = `${motif.width}:${motif.text}`;
    if (text2.length + 1 < packed.text.length) packed = { width: 10, text: text2 };
  }
  const dictionary = [...new Set(ranks)].sort((a, b) => a - b);
  if (dictionary.length > 1) {
    const bits = Math.ceil(Math.log2(dictionary.length));
    const indexOf = new Map(dictionary.map((rank, i) => [rank, i]));
    const digits = [];
    let buffer = 0, remaining = 0;
    for (const rank of ranks) {
      buffer = buffer * 2 ** bits + indexOf.get(rank);
      remaining += bits;
      while (remaining >= 6) {
        remaining -= 6;
        digits.push(Math.floor(buffer / 2 ** remaining));
        buffer %= 2 ** remaining;
      }
    }
    if (remaining) digits.push(buffer * 2 ** (6 - remaining));
    const values2 = packUnsignedSlots(dictionary);
    const text2 = `${values2.width}:${values2.text}:${packUnsignedSlots(digits).text}`;
    if (text2.length + 1 < packed.text.length) packed = { width: 11, text: text2 };
  }
  const positions = ranks.map((_, i) => i).filter((i) => times[i] !== 0);
  const first = positions[0];
  const second = positions[1];
  const step = second === void 0 ? 0 : (ranks[second] - ranks[first]) / (second - first);
  const start = ranks[first] - step * first;
  const text = `${start},${step}`;
  if (Number.isSafeInteger(start) && Number.isSafeInteger(step) && positions.every((i) => start + step * i === ranks[i]) && text.length < packed.text.length) return { width: 0, text };
  return packed;
}
function slot(attacker, target) {
  if (attacker === target)
    throw new Error("Dense hunt cannot target its attacker");
  return attacker < target ? attacker : attacker - 1;
}
var decodedBlocks = /* @__PURE__ */ new WeakMap();
function readBlock(state, block) {
  const [target, generation, baseAtMs, width, text, orderWidth, orderText] = valuesOf(block);
  const targetTeamId = predictionTeam(state, String(target));
  if (!Number.isSafeInteger(generation) || generation < 1 || !Number.isSafeInteger(baseAtMs))
    throw new Error("Invalid Dense hunt identity or time");
  let values2 = decodedBlocks.get(block);
  if (!values2) {
    values2 = unpackHuntTimeSlots(text, width);
    decodedBlocks.set(block, values2);
  }
  if (values2.length !== Object.keys(state.teams).length - 1)
    throw new Error("Dense hunt roster length changed");
  return { target, targetTeamId, generation, baseAtMs, values: values2, ranks: readOrders(orderWidth, orderText, values2) };
}
function appendDenseHunt(state, attackerTeamId, targetTeamId, generation, kind) {
  const atMs = state.nowMs;
  if (typeof atMs !== "number" || !Number.isSafeInteger(atMs))
    throw new Error("Dense hunt requires an exact match timestamp");
  const target = Number(predictionKey(state, targetTeamId));
  const attacker = Number(predictionKey(state, attackerTeamId));
  const previousIndex = indexLog(state.huntLog), key = denseKey(kind, target, generation);
  const index = previousIndex.dense.get(key) ?? -1;
  const old = index < 0 ? void 0 : state.huntLog[index];
  const decoded2 = old ? readBlock(state, old) : void 0;
  const baseAtMs = Math.min(decoded2?.baseAtMs ?? atMs, atMs);
  const values2 = decoded2 ? decoded2.values.map(
    (value) => value === 0 ? 0 : value + decoded2.baseAtMs - baseAtMs
  ) : Array(Object.keys(state.teams).length - 1).fill(0);
  const position = slot(attacker, target);
  if (values2[position] !== 0)
    throw new Error("Dense success is already recorded");
  values2[position] = atMs - baseAtMs + 1;
  if (values2.some((value) => !Number.isSafeInteger(value) || value < 0))
    throw new Error("Dense hunt time is outside the exact integer range");
  const rank = atMs === previousIndex.latestTime ? previousIndex.nextOrder : atMs > previousIndex.latestTime ? 0 : lastOrder(state.huntLog, atMs).nextOrder;
  const ranks = decoded2 ? [...decoded2.ranks] : values2.map(() => 0);
  ranks[position] = rank;
  const packedOrder = ranks.some(Boolean) ? packOrders(ranks, values2) : void 0;
  const encoded = packHuntTimeSlots(values2);
  const timeTuple = [
    target,
    generation,
    baseAtMs,
    encoded.width,
    encoded.text
  ];
  const tuple = packedOrder ? [...timeTuple, packedOrder.width, packedOrder.text] : timeTuple;
  const row2 = kind === "rsa" ? { rsa: tuple } : kind === "rotor" ? { rotor: tuple } : kind === "share" ? { share: tuple } : { sudoku: tuple };
  const result = index < 0 ? [...state.huntLog, row2] : state.huntLog.map((entry, at) => at === index ? row2 : entry);
  const nextIndex = {
    dense: index < 0 ? new Map([...previousIndex.dense, [key, state.huntLog.length]]) : previousIndex.dense,
    legacy: previousIndex.legacy,
    latestTime: Math.max(previousIndex.latestTime, atMs),
    nextOrder: atMs >= previousIndex.latestTime ? rank + 1 : previousIndex.nextOrder
  };
  logIndexes.set(result, nextIndex);
  return result;
}
function decodeHuntLog(state) {
  const result = [];
  for (const entry of state.huntLog) {
    if ("attackerTeamId" in entry) {
      result.push({ entry, rank: 0 });
      continue;
    }
    const { target, targetTeamId, generation, baseAtMs, values: values2, ranks } = readBlock(
      state,
      entry
    );
    for (let position = 0; position < values2.length; position++) {
      const value = values2[position];
      if (value === 0) continue;
      const atMs = baseAtMs + value - 1;
      if (typeof atMs !== "number" || !Number.isSafeInteger(atMs))
        throw new Error("Dense hunt timestamp exceeds the exact integer range");
      const attacker = position < target ? position : position + 1;
      result.push({ rank: ranks[position], entry: {
        attackerTeamId: predictionTeam(state, String(attacker)),
        targetTeamId,
        generation,
        atMs,
        ...kindOf(entry) === "share" ? {} : { via: kindOf(entry) }
      } });
    }
  }
  return result.sort((a, b) => a.entry.atMs - b.entry.atMs || a.rank - b.rank).map((row2) => row2.entry);
}
function appendRsaHunt(state, attacker, target, generation) {
  return appendDenseHunt(state, attacker, target, generation, "rsa");
}
function appendRotorHunt(state, attacker, target, generation) {
  return appendDenseHunt(state, attacker, target, generation, "rotor");
}
function hasRecordedHunt(state, attackerId, targetId, generation, kind) {
  const target = Number(predictionKey(state, targetId)), attacker = Number(predictionKey(state, attackerId));
  if (attacker === target) return false;
  const index = indexLog(state.huntLog);
  if (index.legacy.has(legacyKey(kind, attackerId, targetId, generation)))
    return true;
  const at = index.dense.get(denseKey(kind, target, generation));
  return at !== void 0 && readBlock(state, state.huntLog[at]).values[slot(attacker, target)] !== 0;
}
function hasRotorHunt(state, attacker, target, generation) {
  return hasRecordedHunt(state, attacker, target, generation, "rotor");
}
function appendShareHunt(state, attacker, target, generation) {
  return appendDenseHunt(state, attacker, target, generation, "share");
}
function appendSudokuHunt(state, attacker, target, generation) {
  return appendDenseHunt(state, attacker, target, generation, "sudoku");
}
function compactRecordedHunts(state) {
  const recorded = /* @__PURE__ */ new Set();
  const before = decodeHuntLog(state);
  let huntLog = state.huntLog.filter(
    (entry) => !("attackerTeamId" in entry)
  );
  for (const entry of before) {
    if (entry.via === void 0)
      recorded.add(
        huntKey(entry.attackerTeamId, entry.targetTeamId, entry.generation)
      );
    if (entry.via === "rsa")
      recorded.add(
        rsaHuntKey(
          state,
          entry.attackerTeamId,
          entry.targetTeamId,
          entry.generation
        )
      );
    if (entry.via === "sudoku")
      recorded.add(
        JSON.stringify([
          "sudoku",
          entry.attackerTeamId,
          entry.targetTeamId,
          entry.generation
        ])
      );
  }
  for (const entry of state.huntLog)
    if ("attackerTeamId" in entry) {
      const source = { teams: state.teams, huntLog, nowMs: entry.atMs };
      huntLog = appendDenseHunt(
        source,
        entry.attackerTeamId,
        entry.targetTeamId,
        entry.generation,
        entry.via ?? "share"
      );
    }
  const after = decodeHuntLog({ ...state, huntLog });
  if (before.some((entry, i) => {
    const next = after[i];
    return !next || entry.attackerTeamId !== next.attackerTeamId || entry.targetTeamId !== next.targetTeamId || entry.generation !== next.generation || entry.atMs !== next.atMs || entry.via !== next.via;
  }))
    huntLog = state.huntLog;
  return {
    huntLog,
    successfulHunts: compactSuccessfulHunts({
      ...state,
      successfulHunts: expandSuccessfulHunts(state).filter(
        (key) => !recorded.has(key)
      )
    })
  };
}

// battles/crypto-battle/game/src/rotor.ts
var ROTOR_P = [1, 3, 0, 2];
var ROTOR_Q = [3, 0, 2, 1];
var rotorValue = (v) => typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 4;
var rotorRow = (v) => Array.isArray(v) && v.length === 4 && v.every(rotorValue);
function rotorPositions(v) {
  if (!v || typeof v !== "object") return false;
  const p = v;
  return rotorValue(p.a) && rotorValue(p.b);
}
var remainder = (v) => (v % 4 + 4) % 4;
function rotorWheel(value, position, wheel) {
  if (!rotorValue(value) || !rotorValue(position))
    throw new Error("Rotor values and positions must be integers 0..3");
  return remainder(wheel[remainder(value + position)] - position);
}
function rotorStep({ a, b }) {
  if (!rotorValue(a) || !rotorValue(b))
    throw new Error("Invalid Rotor positions");
  return { a: (a + 1) % 4, b: (b + (a === 3 ? 1 : 0)) % 4 };
}
function rotorEncrypt(plaintext, initial) {
  if (!rotorRow(plaintext) || !rotorPositions(initial))
    throw new Error("Invalid Rotor message or initial positions");
  let state = initial;
  return plaintext.map((value) => {
    const output = rotorWheel(
      rotorWheel(value, state.a, ROTOR_P),
      state.b,
      ROTOR_Q
    );
    state = rotorStep(state);
    return output;
  });
}
function parseRotorAnswer(value) {
  if (!Array.isArray(value) || value.length !== 4 || !value.every((v) => typeof v === "string" && /^[0-3]$/.test(v)))
    return void 0;
  return value.map(Number);
}

// battles/crypto-battle/game/src/rsa.ts
function isRsaPublicKey(value) {
  if (!value || typeof value !== "object") return false;
  const key = value;
  return Number.isInteger(key.n) && key.n >= 6 && key.n <= 77 && [3, 5, 7].includes(key.e);
}
function parseRsaNumber(value, upperExclusive) {
  if (typeof value !== "string" || !/^(0|[1-9]\d?)$/.test(value)) return void 0;
  const number = Number(value);
  return number < upperExclusive ? number : void 0;
}
function parseRsaAnswer(value, n) {
  if (!Array.isArray(value) || value.length !== 1) return void 0;
  const answer = parseRsaNumber(value[0], n);
  return answer === void 0 ? void 0 : [answer];
}
function rsaEncrypt(plaintext, key) {
  if (!isRsaPublicKey(key) || !Number.isInteger(plaintext) || plaintext < 0 || plaintext >= key.n) throw new Error("RSA: invalid public input");
  return Number(pow(BigInt(plaintext), BigInt(key.e), BigInt(key.n)));
}
function isSmallPrime(n) {
  if (!Number.isInteger(n) || n < 2 || n > 77) return false;
  for (let divisor = 2; divisor * divisor <= n; divisor++) if (n % divisor === 0) return false;
  return true;
}
function rsaFactorsFit(n, p, q) {
  const a = parseRsaNumber(p, n), b = parseRsaNumber(q, n);
  return a !== void 0 && b !== void 0 && a !== b && isSmallPrime(a) && isSmallPrime(b) && a * b === n;
}

// battles/crypto-battle/game/src/commitment.ts
var RPS_GROUP = {
  p: 23,
  q: 11,
  g: 4,
  h: 9
};
var RPS_RANDOMNESS = Array.from({ length: RPS_GROUP.q }, (_, i) => i);
function isHand(m) {
  return m === 1 || m === 2 || m === 3;
}
function isRandomness(r) {
  return Number.isInteger(r) && r >= 0 && r < RPS_GROUP.q;
}
function mod8(a, p) {
  return (a % p + p) % p;
}
function powMod(base, exp, p) {
  if (!Number.isInteger(exp) || exp < 0) {
    throw new RangeError(`commitment.powMod: exponent ${exp} must be a non-negative integer`);
  }
  let result = 1;
  for (let i = 0; i < exp; i += 1) result = mod8(result * base, p);
  return result;
}
function commit(m, r) {
  if (!isHand(m)) throw new RangeError(`commitment.commit: hand ${m} is not 1, 2 or 3`);
  if (!isRandomness(r)) throw new RangeError(`commitment.commit: blinding ${r} is not in 0..${RPS_GROUP.q - 1}`);
  const { p, g, h } = RPS_GROUP;
  return mod8(powMod(g, m, p) * powMod(h, r, p), p);
}
function verifyOpening(c, m, r) {
  if (!isHand(m) || !isRandomness(r)) return false;
  return commit(m, r) === c;
}
function rpsOutcome(m1, m2) {
  const d = mod8(m1 - m2, 3);
  if (d === 0) return "draw";
  return d === 2 ? "first" : "second";
}
function multiplyStep(term, using, factors) {
  const product = factors[0] * factors[1];
  return { term, using, factors, product, value: mod8(product, RPS_GROUP.p) };
}
function powerSteps(base, exp) {
  const name = (e) => e === 1 ? `${base}` : `${base}^${e}`;
  if (exp === 0) return [{ term: `${base}^0`, product: 1, value: 1 }];
  if (exp === 1) return [{ term: `${base}^1`, product: base, value: base }];
  const steps = [];
  const known = /* @__PURE__ */ new Map([[1, base]]);
  const square = (e) => {
    const half = known.get(e / 2) ?? 0;
    const step = multiplyStep(name(e), [name(e / 2), name(e / 2)], [half, half]);
    known.set(e, step.value);
    steps.push(step);
  };
  for (let e = 2; e <= exp; e *= 2) square(e);
  let accExp = 0;
  for (let bit = 8; bit >= 1; bit /= 2) {
    if ((exp & bit) === 0) continue;
    if (accExp === 0) {
      accExp = bit;
      continue;
    }
    const step = multiplyStep(
      name(accExp + bit),
      [name(accExp), name(bit)],
      [known.get(accExp) ?? 0, known.get(bit) ?? 0]
    );
    accExp += bit;
    known.set(accExp, step.value);
    steps.push(step);
  }
  return steps;
}
function handWork(m, r) {
  if (!isHand(m)) throw new RangeError(`commitment.handWork: hand ${m} is not 1, 2 or 3`);
  if (!isRandomness(r)) throw new RangeError(`commitment.handWork: blinding ${r} is not in 0..${RPS_GROUP.q - 1}`);
  const { g, h } = RPS_GROUP;
  const gSteps = powerSteps(g, m);
  const hSteps = powerSteps(h, r);
  const gLast = gSteps[gSteps.length - 1];
  const hLast = hSteps[hSteps.length - 1];
  if (!gLast || !hLast) throw new Error("commitment.handWork: a power walkthrough was empty");
  return [...gSteps, ...hSteps, multiplyStep("c", [gLast.term, hLast.term], [gLast.value, hLast.value])];
}
function renderStep(step) {
  const { p } = RPS_GROUP;
  if (!step.factors || !step.using) return `${step.term} = ${step.value}`;
  const symbolic = step.using.join(" × ");
  const numeric = step.factors.join(" × ");
  const lead = symbolic === numeric ? `${step.term} = ${numeric}` : `${step.term} = ${symbolic} = ${numeric}`;
  return step.product < p ? `${lead} = ${step.product}` : `${lead} = ${step.product} → mod ${p} = ${step.value}`;
}
function handWorkSteps(m, r) {
  return handWork(m, r).map(renderStep);
}
function isCommitment(value) {
  return Number.isInteger(value) && value >= 1 && value < RPS_GROUP.p && powMod(value, RPS_GROUP.q, RPS_GROUP.p) === 1;
}

// battles/crypto-battle/game/src/rps-hunt.ts
function rpsReuseEvidence(state, teamId) {
  const seen = /* @__PURE__ */ new Map();
  for (let i = state.publicLedger.length - 1; i >= 0; i--) {
    const a = artifactFields(state.publicLedger[i]);
    if (a.k !== "rps-open" || storedTeamId(a, state.teams) !== teamId) continue;
    const previous = seen.get(a.r);
    const record = decodeArtifact(a, state.teams);
    if (previous && previous.duelId !== record.duelId) return [record, previous];
    seen.set(a.r, record);
  }
  return [];
}
function targetOrder(state, target, duelId) {
  return state.contracts.find((c) => c.teamId === target && c.task.kind === "rps-duel" && c.task.duelId === duelId);
}
function canPredict(state, c) {
  if (c.task.kind !== "rps-duel") return false;
  const duelId = c.task.duelId;
  return c.status === "open" && c.expiresAtMs > (state.nowMs ?? 0) && c.rps?.commitment !== void 0 && state.contracts.some((other) => other.task.kind === "rps-duel" && other.task.duelId === duelId && other.teamId !== c.teamId && other.status === "open");
}
function validateRpsHunt(state, attacker, op) {
  if (state.startedAtMs === void 0 || state.nowMs === void 0 || state.phase === "ended") return { ok: false, error: "RPS prediction requires a running match." };
  if (typeof op.targetTeamId !== "string" || typeof op.duelId !== "string") return { ok: false, error: "Choose another team for the prediction." };
  if (!state.teams[attacker] || !state.teams[op.targetTeamId] || op.targetTeamId === attacker) return { ok: false, error: "Choose another team for the prediction." };
  if (!isHand(op.predictedHand)) return { ok: false, error: "The predicted hand must be 1, 2 or 3." };
  const order = targetOrder(state, op.targetTeamId, op.duelId);
  if (!order || !canPredict(state, order)) return { ok: false, error: "Predict after the target seals a number and before both hands become public." };
  if (order.rps?.predictions?.[predictionKey(state, attacker)]) return { ok: false, error: "Your prediction for this duel was already submitted; it cannot be replaced." };
  if (rpsReuseEvidence(state, op.targetTeamId).length < 2) return { ok: false, error: "Two public openings from different duels must show the same hiding number." };
  const key = storedHuntKey(state, huntKey(attacker, op.targetTeamId, state.teams[op.targetTeamId].generation));
  if ((huntCount(state, key) ?? 0) >= state.config.maxHuntAttemptsPerTarget) return { ok: false, error: "No shared HUNT attempts remain for this target generation." };
  return { ok: true };
}
function applyRpsHunt(state, attacker, op) {
  const validation = validateRpsHunt(state, attacker, op);
  if (!validation.ok) throw new Error(validation.error);
  if (!isHand(op.predictedHand)) throw new Error("Invalid prediction reached apply");
  const hand = op.predictedHand;
  const order = targetOrder(state, op.targetTeamId, op.duelId);
  const generation = state.teams[op.targetTeamId].generation;
  const key = storedHuntKey(state, huntKey(attacker, op.targetTeamId, generation));
  return {
    ...state,
    huntAttempts: changeHuntCount(state, key, 1),
    contracts: state.contracts.map((c) => c.id === order.id ? { ...c, rps: { ...c.rps, predictions: { ...c.rps?.predictions, [predictionKey(state, attacker)]: [hand, generation] } } } : c)
  };
}
function settleRpsHunts(state, ids, atMs, cancel) {
  const affected = new Set(ids);
  if (!state.contracts.some((c) => affected.has(c.id) && c.rps?.predictions)) return state;
  const teams = { ...state.teams };
  let huntAttempts = state.huntAttempts;
  let retiredReservation = false;
  const contracts = state.contracts.map((c) => {
    if (!affected.has(c.id) || c.task.kind !== "rps-duel" || !c.rps?.predictions) return c;
    if (!cancel && !c.rps.opening) throw new Error("RPS prediction settled without a published opening");
    for (const [attackerKey, [hand, generation]] of Object.entries(c.rps.predictions)) {
      const attacker = predictionTeam(state, attackerKey);
      const team = teams[attacker];
      if (generation !== state.teams[c.teamId].generation) retiredReservation = true;
      const outcome = cancel ? "cancelled" : hand === c.rps.opening.hand ? "hit" : "miss";
      const points = outcome === "hit" ? state.config.scores.huntBonus : outcome === "miss" ? -state.config.scores.wrongHunt : 0;
      const score = Math.max(0, team.score + points);
      const lastRpsHunt = {
        targetTeamId: c.teamId,
        duelId: c.task.duelId,
        generation,
        predictedHand: hand,
        ...cancel ? {} : { actualHand: c.rps.opening.hand },
        outcome,
        points: score - team.score,
        atMs
      };
      teams[attacker] = { ...team, score, lastRpsHunt };
      if (cancel) {
        const key = storedHuntKey(state, huntKey(attacker, c.teamId, generation));
        const count = huntCount({ ...state, huntAttempts }, key);
        if (!count) throw new Error("RPS cancellation has no reserved attempt");
        huntAttempts = changeHuntCount({ ...state, huntAttempts }, key, -1);
      }
    }
    const { predictions, ...rps } = c.rps;
    return { ...c, rps };
  });
  const settled = { ...state, teams, contracts, huntAttempts };
  return retiredReservation ? pruneRetiredHuntAttempts(settled) : settled;
}
function projectRpsHunt(state, reader) {
  const targets = [], pending = [];
  const readerKey = predictionKey(state, reader);
  const evidenceByTeam = /* @__PURE__ */ new Map();
  for (const c of state.contracts) {
    if (c.task.kind !== "rps-duel" || c.teamId === reader) continue;
    const prediction = c.rps?.predictions?.[readerKey];
    if (prediction) pending.push({ targetTeamId: c.teamId, duelId: c.task.duelId, predictedHand: prediction[0], generation: prediction[1] });
    if (prediction || !canPredict(state, c) || state.phase === "ended") continue;
    let evidence = evidenceByTeam.get(c.teamId);
    if (!evidence) {
      evidence = rpsReuseEvidence(state, c.teamId);
      evidenceByTeam.set(c.teamId, evidence);
    }
    if (evidence.length < 2) continue;
    targets.push({ targetTeamId: c.teamId, duelId: c.task.duelId, generation: state.teams[c.teamId].generation, commitment: c.rps.commitment, openingHeld: c.rps?.opening !== void 0, remainingMs: c.expiresAtMs - state.nowMs, evidence });
  }
  const lastResult = state.teams[reader].lastRpsHunt;
  return { targets, pending, winPoints: state.config.scores.huntBonus, ...lastResult ? { lastResult } : {} };
}

// battles/crypto-battle/game/src/rps.ts
function pairTeams(teamIds, round) {
  const ring = [...teamIds].sort();
  if (ring.length < 2) return [];
  if (ring.length % 2) ring.push(void 0);
  for (let i = 0; i < round % (ring.length - 1); i++) ring.splice(1, 0, ring.pop());
  const pairs = [];
  for (let i = 0; i < ring.length / 2; i++) {
    const first = ring[i], second = ring[ring.length - 1 - i];
    if (first !== void 0 && second !== void 0) pairs.push([first, second]);
  }
  return pairs;
}
function opponentOrder(state, order) {
  const task = order.task;
  if (task.kind !== "rps-duel") return void 0;
  return state.contracts.find((c) => c.teamId === task.opponentTeamId && c.task.kind === "rps-duel" && c.task.duelId === task.duelId);
}
function validateRps(state, teamId, op) {
  const order = state.contracts.find((c) => c.id === op.contractId);
  if (!order || order.teamId !== teamId || order.task.kind !== "rps-duel" || order.status !== "open") return { ok: false, error: "Choose your open rock-paper-scissors Order." };
  const opponent = opponentOrder(state, order);
  if (!opponent || opponent.status !== "open" || (state.nowMs ?? 0) >= order.expiresAtMs) return { ok: false, error: "This duel has ended." };
  if (op.kind === "rps-commit") {
    if (order.rps?.commitment !== void 0) return { ok: false, error: "Your sealed number was already submitted; it cannot be replaced." };
    return isCommitment(op.commitment) ? { ok: true } : { ok: false, error: "The sealed number must be a power of 4 after division by 23 (1–22). Check your calculation." };
  }
  if (order.rps?.commitment === void 0) return { ok: false, error: "Submit your sealed number before giving the judge your opening." };
  if (order.rps.opening) return { ok: false, error: "Your opening was already accepted; it cannot be replaced." };
  return isHand(op.hand) && isRandomness(op.randomness) && verifyOpening(order.rps.commitment, op.hand, op.randomness) ? { ok: true } : { ok: false, error: "The hand and hiding number do not reproduce your sealed number. Check your notes; no points were deducted." };
}
function applyRps(state, teamId, op) {
  const validation = validateRps(state, teamId, op);
  if (!validation.ok) throw new Error(validation.error);
  const order = state.contracts.find((c) => c.id === op.contractId);
  if (order.task.kind !== "rps-duel") throw new Error("applyRps: expected a duel");
  if (op.kind === "rps-commit") return {
    ...state,
    contracts: state.contracts.map((c) => c.id === order.id ? { ...c, rps: { commitment: op.commitment } } : c),
    publicLedger: [...state.publicLedger, encodeArtifact({
      id: `${order.id}-rps-commit`,
      kind: "rps-commit",
      method: "duel",
      teamId,
      generation: state.teams[teamId].generation,
      contractId: order.id,
      duelId: order.task.duelId,
      postedAtMs: state.nowMs,
      commitment: op.commitment
    }, state.teams)]
  };
  if (!isHand(op.hand)) throw new Error("applyRps: invalid hand");
  const opened = { ...order, rps: { ...order.rps, opening: { hand: op.hand, randomness: op.randomness } } };
  const next = { ...state, contracts: state.contracts.map((c) => c.id === order.id ? opened : c) };
  const opponent = opponentOrder(next, opened);
  if (!opponent.rps?.opening) return next;
  const result = rpsOutcome(op.hand, opponent.rps.opening.hand);
  const outcomes2 = /* @__PURE__ */ new Map([
    [opened.id, result === "draw" ? "draw" : result === "first" ? "win" : "loss"],
    [opponent.id, result === "draw" ? "draw" : result === "second" ? "win" : "loss"]
  ]);
  const teams = { ...next.teams };
  const artifacts = [];
  for (const c of [opened, opponent]) {
    const team = teams[c.teamId];
    const outcome = outcomes2.get(c.id);
    teams[c.teamId] = { ...team, score: team.score + (outcome === "win" ? state.config.scores.duelWin : outcome === "draw" ? state.config.scores.duelDraw : 0), completedContractIds: [...team.completedContractIds, compactContractId(c.teamId, c.id)] };
    artifacts.push({
      id: `${c.id}-rps-open`,
      kind: "rps-open",
      method: "duel",
      teamId: c.teamId,
      generation: team.generation,
      contractId: c.id,
      duelId: order.task.duelId,
      postedAtMs: state.nowMs,
      commitment: c.rps.commitment,
      ...c.rps.opening
    });
  }
  return settleRpsHunts({
    ...next,
    teams,
    contracts: next.contracts.map((c) => outcomes2.has(c.id) ? { ...c, status: "completed", resolution: "duel", rps: { ...c.rps, outcome: outcomes2.get(c.id) } } : c),
    publicLedger: [...state.publicLedger, ...artifacts.map((a) => encodeArtifact(a, state.teams))]
  }, [opened.id, opponent.id], state.nowMs, false);
}
function expireRps(state, atMs) {
  const teams = { ...state.teams };
  const contracts = state.contracts.map((c) => {
    if (c.task.kind !== "rps-duel" || c.status !== "open" || c.expiresAtMs > atMs) return c;
    const opponent = opponentOrder(state, c);
    const ready = c.rps?.opening !== void 0 || c.rps?.commitment !== void 0 && opponent?.rps?.commitment === void 0;
    const team = teams[c.teamId];
    teams[c.teamId] = { ...team, score: Math.max(0, team.score + (ready ? state.config.scores.duelWin : state.config.scores.expiredOrder)), completedContractIds: ready ? [...team.completedContractIds, compactContractId(c.teamId, c.id)] : team.completedContractIds };
    return ready ? { ...c, status: "completed", resolution: "duel", rps: { ...c.rps, outcome: "forfeit-win" } } : { ...c, status: "expired", expiryCause: "deadline" };
  });
  return settleRpsHunts({ ...state, teams, contracts }, state.contracts.filter((c) => c.task.kind === "rps-duel" && c.status === "open" && c.expiresAtMs <= atMs).map((c) => c.id), atMs, true);
}
function projectRps(state, order) {
  if (order.task.kind !== "rps-duel") throw new Error("projectRps: expected a duel");
  const opponent = opponentOrder(state, order);
  return {
    ...order.task,
    drawPoints: state.config.scores.duelDraw,
    expiryPenalty: state.config.scores.expiredOrder,
    ...order.rps?.commitment === void 0 ? {} : { myCommitment: order.rps.commitment },
    ...opponent?.rps?.commitment === void 0 ? {} : { opponentCommitment: opponent.rps.commitment },
    ...order.rps?.opening === void 0 ? {} : { myOpening: order.rps.opening },
    opponentCommitted: opponent?.rps?.commitment !== void 0,
    opponentOpened: opponent?.rps?.opening !== void 0,
    ...order.rps?.outcome === void 0 ? {} : { outcome: order.rps.outcome }
  };
}

// battles/crypto-battle/game/src/decimal.ts
var MAX_DECIMAL_DIGITS = 700;
var CANONICAL_DECIMAL = new RegExp(`^\\d{1,${MAX_DECIMAL_DIGITS}}$`);
function parseCanonicalDecimal(value) {
  if (typeof value !== "string") return void 0;
  if (!CANONICAL_DECIMAL.test(value)) return void 0;
  return BigInt(value);
}

// battles/crypto-battle/game/src/fhe.ts
function deriveFheKey(seed, orderId, index, p) {
  return deriveBigInt(seed, `fhe-key:${orderId}`, index, p);
}
function deriveFhePlaintexts(seed, orderId, p) {
  return [
    deriveBigInt(seed, `fhe-plaintext-a:${orderId}`, 0, p),
    deriveBigInt(seed, `fhe-plaintext-b:${orderId}`, 0, p)
  ];
}
function deriveRandomness(seed, orderId, index, p) {
  const r = deriveBigInt(seed, `fhe-randomness:${orderId}`, index, p);
  return r === 0n ? 1n : r;
}
function encrypt(plaintext, key, randomness, p) {
  return { r: mod(randomness, p), y: add(plaintext, mul(key, randomness, p), p) };
}
function deriveFheOrderInputs(seed, orderId, p) {
  return deriveFhePlaintexts(seed, orderId, p).map(
    (plaintext, index) => encrypt(
      plaintext,
      deriveFheKey(seed, orderId, index, p),
      deriveRandomness(seed, orderId, index, p),
      p
    )
  );
}
function orderMaskSum(seed, orderId, p) {
  return deriveFheOrderInputs(seed, orderId, p).reduce(
    (acc, ciphertext, index) => add(acc, mul(deriveFheKey(seed, orderId, index, p), ciphertext.r, p), p),
    0n
  );
}
function decryptOrderSum(ciphertext, seed, orderId, p) {
  return sub(ciphertext.y, orderMaskSum(seed, orderId, p), p);
}
function expectedFheSum(seed, orderId, p) {
  return deriveFhePlaintexts(seed, orderId, p).reduce((acc, m) => add(acc, m, p), 0n);
}

// battles/crypto-battle/game/src/booster.ts
var HINT_BOOSTER_MS = 10 * 6e4;
function boosterStartAt(state) {
  return state.startedAtMs === void 0 ? void 0 : state.startedAtMs + state.config.phaseBoundaries.pressureToEndgameMs;
}
function endsBeforeEndgame(state) {
  const boundary = boosterStartAt(state);
  return boundary !== void 0 && boundary >= state.startedAtMs + state.config.matchDurationMs;
}
function storedBooster(state) {
  const stored = state.endgameBooster;
  if (stored === void 0) {
    const start = boosterStartAt(state);
    return start !== void 0 && (state.nowMs ?? 0) >= start ? { status: "unavailable" } : { status: "pending" };
  }
  if (!stored || typeof stored !== "object" || !["pending", "awarded", "unavailable"].includes(stored.status)) {
    throw new Error("booster: invalid stored distribution");
  }
  if (stored.status === "awarded" && (!Array.isArray(stored.teamIds) || stored.teamIds.some((id) => typeof id !== "string" || !Object.hasOwn(state.teams, id)) || new Set(stored.teamIds).size !== stored.teamIds.length)) {
    throw new Error("booster: invalid recipient roster");
  }
  return stored;
}
function awardBooster(boundaryState) {
  const teams = Object.values(boundaryState.teams);
  const lowest = Math.min(...teams.map((team) => team.score));
  return { status: "awarded", teamIds: teams.length < 2 ? [] : teams.filter((team) => team.score === lowest).map((team) => team.teamId).sort() };
}
function projectBooster(state, teamId) {
  const startsAt = boosterStartAt(state);
  const now = state.nowMs ?? 0;
  const stored = storedBooster(state);
  const startAfterMs = state.config.phaseBoundaries.pressureToEndgameMs;
  const remainingMs = startsAt === void 0 ? 0 : Math.max(
    0,
    Math.min(startsAt + HINT_BOOSTER_MS, state.startedAtMs + state.config.matchDurationMs) - now
  );
  const startsInMs = startsAt === void 0 ? void 0 : Math.max(0, startsAt - now);
  const status = stored.status === "unavailable" ? "unavailable" : startsAt === void 0 ? "waiting" : stored.status === "pending" ? endsBeforeEndgame(state) ? "unavailable" : "scheduled" : !stored.teamIds.includes(teamId) ? "ineligible" : remainingMs > 0 && now >= startsAt ? "active" : "expired";
  return { status, startAfterMs, startsInMs, remainingMs: status === "active" ? remainingMs : 0 };
}

// battles/crypto-battle/game/src/lightning.ts
var duration = (n) => typeof n === "number" && Number.isFinite(n) && n >= 0;
var outcomes = ["hit", "miss", "leak", "deadline", "rotate", "ended"];
function storedLightning(state) {
  const stored = state.endgameLightning;
  if (stored === void 0) {
    const boundary = boosterStartAt(state);
    return { status: boundary !== void 0 && (state.nowMs ?? 0) >= boundary ? "unavailable" : "pending" };
  }
  if (!stored || typeof stored !== "object" || !["pending", "unavailable", "awarded"].includes(stored.status)) {
    throw new Error("lightning: invalid distribution");
  }
  if (stored.status === "awarded") {
    if (!stored.cards || typeof stored.cards !== "object" || Array.isArray(stored.cards)) throw new Error("lightning: invalid cards");
    for (const [teamId, card] of Object.entries(stored.cards)) {
      if (!Object.hasOwn(state.teams, teamId) || !card || typeof card !== "object" || !["available", "armed", "spent", "unused-expired"].includes(card.status)) throw new Error("lightning: invalid recipient/card");
      if (card.status === "armed" || card.status === "spent") {
        if (typeof card.contractId !== "string" || !card.contractId.startsWith(`${teamId}-c`) || !duration(card.points) || !duration(card.expiresAtMs) || card.status === "spent" && !outcomes.includes(card.outcome)) throw new Error("lightning: invalid target/result");
      }
    }
  }
  return stored;
}
function awardLightning(boundary) {
  const teams = Object.values(boundary.teams).sort((a, b) => a.score - b.score || a.teamId.localeCompare(b.teamId));
  const cutoff = teams.length < 2 ? void 0 : teams[teams.length === 2 ? 0 : 1]?.score;
  return { status: "awarded", cards: Object.fromEntries(teams.filter((t) => cutoff !== void 0 && t.score <= cutoff).map((t) => [t.teamId, { status: "available" }])) };
}
function cardFor(state, teamId) {
  const distribution = storedLightning(state);
  return distribution.status === "awarded" ? distribution.cards[teamId] : void 0;
}
function lightningEligible(state, contract) {
  return state.phase === "endgame" && cardFor(state, contract.teamId)?.status === "available" && contract.status === "open" && contract.expiresAtMs > (state.nowMs ?? 0) && contract.allowedMethods.some((method) => ["prove", "cipher", "fhe", "mpc", "ec", "io", "snark", "stark", "anamorphic", "evolution"].includes(method)) && contract.answerAttempted === false && contract.cipherFailed !== true;
}
function armLightning(state, teamId, contractId2) {
  const distribution = storedLightning(state);
  const contract = state.contracts.find((c) => c.id === contractId2 && c.teamId === teamId);
  if (distribution.status !== "awarded" || !contract || !lightningEligible(state, contract)) {
    throw new Error("lightning: invalid declaration reached apply; validate first");
  }
  return { ...state, endgameLightning: { ...distribution, cards: {
    ...distribution.cards,
    [teamId]: { status: "armed", contractId: contractId2, points: contract.points * 2, expiresAtMs: contract.expiresAtMs }
  } } };
}
function lightningBonus(state, contract) {
  const card = cardFor(state, contract.teamId);
  return contract.cipherFailed !== true && card && (card.status === "armed" || card.status === "spent" && card.outcome === "hit") && card.contractId === contract.id ? card.points / 2 : 0;
}
function settleLightning(state) {
  const distribution = storedLightning(state);
  if (distribution.status !== "awarded") return state;
  let changed = false;
  const cards = { ...distribution.cards };
  for (const [teamId, card] of Object.entries(cards)) {
    if (card.status === "available" && state.phase === "ended") {
      cards[teamId] = { status: "unused-expired" };
      changed = true;
    } else if (card.status === "armed") {
      const contract = state.contracts.find((c) => c.id === card.contractId && c.teamId === teamId);
      const proofMiss = contract?.status === "completed" && contract.resolution === "prove" && contract.schnorr?.outcome === "miss";
      const points = contract?.cipherFailed === true || proofMiss ? 0 : card.points;
      const outcome = contract?.status === "completed" ? proofMiss ? "miss" : contract.resolution === "leak" ? "leak" : "hit" : contract?.status === "expired" ? contract.expiryCause === "rotate" ? "rotate" : "deadline" : (state.nowMs ?? 0) >= card.expiresAtMs ? "deadline" : state.phase === "ended" ? "ended" : void 0;
      if (outcome) {
        cards[teamId] = { ...card, points, status: "spent", outcome };
        changed = true;
      } else if (points !== card.points) {
        cards[teamId] = { ...card, points };
        changed = true;
      }
    }
  }
  return changed ? { ...state, endgameLightning: { ...distribution, cards } } : state;
}
function projectLightning(state, teamId) {
  const distribution = storedLightning(state), card = cardFor(state, teamId);
  const startAfterMs = state.config.phaseBoundaries.pressureToEndgameMs;
  const boundary = boosterStartAt(state), now = state.nowMs ?? 0;
  const common = { startAfterMs, startsInMs: boundary === void 0 ? void 0 : Math.max(0, boundary - now), remainingMs: 0 };
  if (distribution.status === "unavailable") return { ...common, status: "unavailable" };
  if (boundary === void 0) return { ...common, status: "waiting" };
  if (distribution.status === "pending") return { ...common, status: endsBeforeEndgame(state) ? "unavailable" : "scheduled" };
  if (!card) return { ...common, status: "ineligible" };
  if (card.status === "armed" || card.status === "spent") return {
    ...common,
    status: card.status,
    contractId: card.contractId,
    points: card.points,
    ...card.status === "spent" ? { outcome: card.outcome } : {},
    remainingMs: card.status === "armed" ? Math.max(0, Math.min(card.expiresAtMs, state.startedAtMs + state.config.matchDurationMs) - now) : 0
  };
  return { ...common, status: card.status };
}

// battles/crypto-battle/game/src/advanced-hints.ts
var pair = (ja, en) => ({ ja, en });
var remainder2 = (p) => pair(`各計算の後、負なら${p}を足し、${p}以上なら${p}を引き、0〜${p - 1}にします。`, `After each calculation, add ${p} if negative or subtract ${p} if at least ${p}, repeating until 0–${p - 1}.`);
function advancedHints(ctx, level) {
  const t = ctx.task;
  const ladder = (a, b, c) => level === 0 ? a : level === 1 ? b : level === 2 ? c() : void 0;
  switch (t.kind) {
    case "ssm-decrypt":
      return ladder(
        pair("AWSで鍵を取得し、暗号文から鍵を引いて元の数字へ戻します。復号した数字1個と、取得したValue全体を送ります。", "Retrieve the key in AWS and subtract it from the ciphertext. Submit one recovered digit and the complete retrieved Value."),
        pair("式：平文 = 暗号文 − 鍵。負なら10を足します。\n① 暗号文2−鍵5=−3\n② 負なので10を足す：−3+10=7\n③ この例の平文は7。receiptは計算に使いません。", "Rule: plaintext = ciphertext − key; add 10 if negative.\n1. Ciphertext 2 minus key 5 = −3.\n2. Add 10: −3+10=7.\n3. The example plaintext is 7. Do not calculate with receipt."),
        () => pair(`① 「AWSで鍵の値を見る」を開く。
② Value全体を「Valueの全体をコピーして貼る」へ貼る。
③ Valueのkeyの数字をkとして、${t.ciphertext}−k=□。
④ □が負なら10を足す。
⑤ 結果を「復号した数字（0〜9）」へ入れ、「答えを送ってアイテムを獲得」。`, `1. Open Read the key in AWS.
2. Paste its complete Value in Paste the complete Value.
3. Use the key number as k: ${t.ciphertext}−k=□.
4. Add 10 if negative.
5. Enter the result in Decrypted digit (0–9), then Submit to acquire the item.`)
      );
    case "enigma-encrypt":
      return ladder(
        pair("車輪の表を往復して、元の数字を別の数字へ変えます。反射板で折り返します。このお題は暗号化1回で完了します。", "Encrypt one digit by following the wheel lookup out and back, turning at the reflector. One encryption completes this Order."),
        pair("手順：最初に車輪を1進めます。今回の位置 = (初期位置+1)を4で割った余り。画面の今回の表で、元の数→往路→反射板→逆路の順にたどります。逆路は表の右から左へ読みます。\n例：初期位置3なら今回の位置0。車輪が0→1、1→3、2→0、3→2。\n① 元の0を左→右：1\n② 反射板で1→0\n③ 右側が0の行を探す：左側は2\n④ この例の答えは2。", "Rule: advance first; current position is (initial+1) remainder 4. Use the current lookup on screen: original → forward → reflector → reverse. Read right to left on the reverse trip.\nExample: initial position 3 advances to 0; wheel 0→1, 1→3, 2→0, 3→2.\n1. Original 0 goes forward to 1.\n2. Reflect 1 to 0.\n3. Find 0 on the right; its left number is 2.\n4. The example answer is 2."),
        () => {
          const pos = (t.initial + 1) % 4;
          const wiring = [0, 1, 2, 3].map((m) => `${m}→${(ENIGMA_WHEEL[(m + pos) % 4] - pos + 4) % 4}`).join(" / ");
          return pair(`① 初期位置${t.initial}を1進めた今回の位置は${pos}。
② 今回の表：${wiring}
③ 左側の${t.plaintext[0]}を探し、右側の数字をメモ。
④ メモが0なら1、1なら0、2なら3、3なら2へ替える。
⑤ ④の数字を表の右側で探す。左側の数字を「答えの数字1個」へ入れ、「計算した答えを提出」。`, `1. Advance initial position ${t.initial}: use position ${pos}.
2. Current lookup: ${wiring}
3. Find ${t.plaintext[0]} on the left; note the right number.
4. Swap 0→1, 1→0, 2→3 or 3→2.
5. Find that result on the right; enter its left number in One answer digit and Submit calculated answer.`);
        }
      );
    case "rsa-decrypt":
      return ladder(
        pair("秘密鍵の回数だけ暗号文を掛けて、元の数字に戻します。このお題は復号だけ。暗号化の提出はありません。", "Multiply copies of the ciphertext as directed by the private exponent to recover the original. This is a decryption-only Order."),
        pair("式：m = c^d mod n。暗号文cを秘密鍵dの回数掛け、nで割った余りが元の数mです。\n例：暗号文8、割る数15、3乗。\n① 8×8=64 → 15で割った余り4\n② 4×8=32 → 15で割った余り2\n③ この例の平文は2。", "Formula: m = c^d mod n. Multiply d copies of ciphertext c; the remainder after division by n is original m.\nExample: ciphertext 8, divisor 15, exponent 3.\n1. 8×8=64 → remainder 4.\n2. 4×8=32 → remainder 2.\n3. The example plaintext is 2."),
        () => pair(`① ${t.ciphertext}×${t.ciphertext}=□
② ①を${t.n}で割った余りをAとする。
③ A×${t.ciphertext}=□
④ ③を${t.n}で割った余りを「答えの数字1個」へ入れる。
⑤ 「計算した答えを提出」で完了。`, `1. ${t.ciphertext}×${t.ciphertext}=□.
2. Call its remainder after division by ${t.n} A.
3. A×${t.ciphertext}=□.
4. Enter its remainder after division by ${t.n} in One answer digit.
5. Submit calculated answer to finish.`)
      );
    case "ecdsa-sign":
      return ladder(
        pair("署名は、中身を隠す暗号化とは別です。メッセージ値hに対応する2個の数字r・sを作り、公開鍵で確認できるようにします。", "Signing is different from hiding a message. Calculate two signature numbers r and s for message value h, so a public key can check them."),
        pair("式：rは表kGの左の座標。s = k⁻¹ × (h + d × r) を7で割った余り。k⁻¹は下で説明する逆元です。\n例：h=1,d=2,k=2。\n① 表のj=2の列：jG=(1,3)、逆元4。逆元は掛けて7の余りが1になる数（2×4=8 → 1）。左の数r=1。\n② d×r=2×1=2\n③ h+②=1+2=3\n④ 逆元×③=4×3=12\n⑤ 7で割った余りs=5。例の署名はr=1,s=5。", "Formula: r is the left coordinate of kG. s is k⁻¹ × (h + d × r), reduced by 7. k⁻¹ is the inverse explained below.\nExample h=1,d=2,k=2.\n1. Column j=2 has jG=(1,3), inverse 4; r=1. An inverse multiplies its number to leave remainder 1 (2×4=8 → 1).\n2. d×r=2×1=2.\n3. h+2=3.\n4. 4×3=12.\n5. Remainder by 7 gives s=5. Example signature: r=1,s=5."),
        () => {
          const point = ECDSA_MULTIPLES[t.k];
          return pair(`① 表のj=${t.k}の列、jG=(${point[0]},${point[1]})を読む。左の数をr欄へ写す。
② 同じ列の「j⁻¹ mod7」をメモしてIとする。
③ ${t.d}×r=□A
④ ${t.hash}+A=□B
⑤ I×B=□C
⑥ Cを7で割った余りをs欄へ入れ、「計算した答えを提出」。`, `1. In column j=${t.k}, read jG=(${point[0]},${point[1]}). Copy its left coordinate to r.
2. Note j⁻¹ mod7 in the same column as I.
3. ${t.d}×r=□A.
4. ${t.hash}+A=□B.
5. I×B=□C.
6. Enter C's remainder by 7 in s, then Submit calculated answer.`);
        }
      );
    case "ec-add":
      return ladder(
        pair("2点P・Qから新しい点を求めます。座標をそのまま足す操作ではありません。傾きλ、答えのx、答えのyの順に計算します。", "Combine points P and Q using the curve rule, not coordinate-wise addition. Calculate slope λ, then result x, then result y."),
        pair("式：x座標が異なるP=(x1,y1),Q=(x2,y2)では、λ=(y2−y1)×(x2−x1)の逆元、x=λ²−x1−x2、y=λ×(x1−x)−y1。各計算を7で割った余りにします。逆元は下の例で説明します。\n例：P=(2,1),Q=(3,1)。\n① 分母3−2=1。逆元は掛けて7の余りが1になる数。1の逆元は1。\n② 傾きλ=(1−1)×1=0\n③ x=0×0−2−3=−5 → 7を足して2\n④ y=0×(2−2)−1=−1 → 7を足して6\n⑤ 例の入力は「2 6」。\n同一点を足す場合：λ=(3×x1²+2)×(2×y1)の逆元。x,yは上と同じ式です。\n例：P=Q=(2,1)。分母2の逆元は4（2×4=8、余り1）。分子3×2×2+2=14、余り0。λ=0×4=0。x=0−2−2=−4→3。y=0×(2−3)−1=−1→6。入力は「3 6」。\nx座標が同じでyの和が7の倍数なら、打ち消す点O。例：(2,1)+(2,6)=O。Oを足すともう一方の点のままです。", "For P=(x1,y1),Q=(x2,y2) with different x coordinates: λ=(y2−y1) times the inverse of (x2−x1); x=λ²−x1−x2; y=λ×(x1−x)−y1. Reduce each result by 7. The example below explains inverses.\nExample P=(2,1),Q=(3,1).\n1. Denominator 3−2=1. An inverse multiplies its number to leave remainder 1 by 7; inverse of 1 is 1.\n2. λ=(1−1)×1=0.\n3. x=0×0−2−3=−5 → add 7 to get 2.\n4. y=0×(2−2)−1=−1 → add 7 to get 6.\n5. Example input: 2 6.\nFor doubling: λ=(3×x1²+2) times the inverse of (2×y1). Use the same x,y formulas above.\nExample P=Q=(2,1): denominator 2 has inverse 4 (2×4=8, remainder 1). Numerator 3×2×2+2=14, remainder 0. λ=0×4=0. x=0−2−2=−4→3; y=0×(2−3)−1=−1→6. Enter 3 6.\nEqual x and a y sum divisible by 7 cancel to O: (2,1)+(2,6)=O. Adding O leaves the other point unchanged."),
        () => {
          const p = t.left, q = t.right;
          if (!p || !q) {
            const other = p ?? q;
            return pair(other ? `① Oは足しても変わらない点です。
② もう一方の点(${other[0]},${other[1]})を、xとyの間に半角スペースを入れて回答欄へ写す。
③ 「点を提出」。` : "① O+O=O。\n② 回答欄に英大文字のOを入れ、「点を提出」。", other ? `1. Adding O leaves the other point unchanged.
2. Copy (${other[0]},${other[1]}) into the answer as x space y.
3. Submit point.` : "1. O+O=O.\n2. Enter capital O and Submit point.");
          }
          if (p[0] === q[0] && (p[1] + q[1]) % 7 === 0) return pair(`① x座標は両方${p[0]}。
② yの和${p[1]}+${q[1]}は7の倍数。
③ 打ち消し合うので回答欄へOを入れ、「点を提出」。`, `1. Both x coordinates are ${p[0]}.
2. The y sum ${p[1]}+${q[1]} is a multiple of 7.
3. They cancel. Enter O and Submit point.`);
          const denom = p[0] === q[0] ? `2×${p[1]}` : `${q[0]}−${p[0]}`;
          const numerator = p[0] === q[0] ? `3×${p[0]}×${p[0]}+2` : `${q[1]}−${p[1]}`;
          return pair(`① 分母D=${denom}を計算して7で割った余りにする。
② 逆元表の「数」でDを探す。その下の逆元をIとする。
③ 分子N=${numerator}を計算。
④ λ=N×Iの7で割った余り。
⑤ x=λ×λ−${p[0]}−${q[0]}の7で割った余り。
⑥ y=λ×(${p[0]}−x)−${p[1]}の7で割った余り。
⑦ xとyを半角スペースで区切り「点を提出」。
${remainder2(7).ja}`, `1. Calculate denominator D=${denom}; take its remainder by 7.
2. Find D in the Number row; call the Inverse below it I.
3. Numerator N=${numerator}.
4. λ is N×I remainder 7.
5. x is λ×λ−${p[0]}−${q[0]} remainder 7.
6. y is λ×(${p[0]}−x)−${p[1]} remainder 7.
7. Enter x space y and Submit point.
${remainder2(7).en}`);
        }
      );
    case "snark-constraints":
      return ladder(
        pair("提出された計算と配線が一致するかを調べます。各行の計算から提出値を引き、ずれを5個提出します。すべて0に書き替えるお題ではありません。", "Inspect proposed calculations and wires. Subtract the proposed values and submit five mismatches. Do not replace every result with zero."),
        pair("式：足し算のずれ = 左 + 右 − 提出値。掛け算は左 × 右 − 提出値。配線は渡す値 − 受け取る値。各結果を7で割った余りにします。\n① 足し算の例：2+3−5=0（一致）\n② 掛け算の例：3×4−4=8 → 7を引いて1（不一致）\n③ 配線の例：5−6=−1 → 7を足して6（不一致）", "Rules: addition mismatch = left + right − proposed; multiplication = left × right − proposed; wire = outgoing − incoming. Reduce each result by 7.\n1. Addition example: 2+3−5=0, agrees.\n2. Multiplication: 3×4−4=8 → subtract 7: 1, disagrees.\n3. Wire: 5−6=−1 → add 7: 6, disagrees."),
        () => {
          const [a, b, c] = t.rows;
          const eq = [`${a[0]}+${a[1]}−${a[2]}`, `${b[0]}×${b[1]}−${b[2]}`, `${c[0]}+${c[1]}−${c[2]}`, `${a[2]}−${c[0]}`, `${b[2]}−${c[1]}`];
          return pair(eq.map((x, i) => `${i + 1}. ${i < 3 ? `行${i + 1}` : `配線${i - 2}`}：${x}=□ → 7で割った余りをその欄へ。`).join("\n") + `
${remainder2(7).ja}
5欄を埋めて「検査結果を提出」。`, eq.map((x, i) => `${i + 1}. ${i < 3 ? `Row ${i + 1}` : `Wire ${i - 2}`}: ${x}=□ → enter the remainder by 7 in that field.`).join("\n") + `
${remainder2(7).en}
Fill all five fields and Submit check results.`);
        }
      );
    case "stark-trace":
      return ladder(
        pair("前の数を2乗する規則と、実行表がどれだけずれるか調べます。2個のずれから式の値を求め、最後に短い式へまとめる計算をします。提出は4個です。", "Check mismatches between the recorded trace and repeated squaring. Use two mismatches in an equation, then calculate one folded coefficient. Submit four values."),
        pair("式：ずれ = 次の数 − 前の数²。ずれをu,vとするとRの定数は2u−v。Q=q0+q1X+q2X²なら折り畳んだ定数はq0+β×q1。すべて7で割った余りです。\n① 実行表2→5のずれ：5−2×2=1\n② 2個のずれu=1,v=3なら：2×1−3=−1 → 余り6\n③ Q=2+3X+4X²、β=2なら：2+2×3=8 → 余り1\nどれも7で割った余りです。", "Rules: mismatch = next − previous². For mismatches u,v, the constant of R is 2u−v. For Q=q0+q1X+q2X², the folded constant is q0+β×q1. Reduce by 7.\n1. Trace 2→5 mismatch: 5−2×2=1.\n2. For mismatches u=1,v=3: 2×1−3=−1 → remainder 6.\n3. Q=2+3X+4X² and β=2: 2+2×3=8 → remainder 1.\nUse remainders by 7 throughout."),
        () => {
          const [a, b, c] = t.trace;
          const q = starkPolynomials(t).quotient;
          return pair(`① ${a}×${a}=□A。${b}−Aを7で割った余りを1欄目へ（u）。
② ${b}×${b}=□B。${c}−Bを7で割った余りを2欄目へ（v）。
③ 2×u−vを7で割った余りを「Rの定数」へ。
④ 表示済みのQは、定数${q[0]}、Xに掛かる数${q[1]}。
⑤ ${t.beta}×${q[1]}=□C。${q[0]}+Cを7で割った余りをβ=${t.beta}の欄へ。
⑥ 「4個の計算を提出」。
${remainder2(7).ja}`, `1. ${a}×${a}=□A. Enter (${b}−A) remainder 7 in field 1 (u).
2. ${b}×${b}=□B. Enter (${c}−B) remainder 7 in field 2 (v).
3. Enter (2×u−v) remainder 7 in Constant of R.
4. Supplied Q has constant ${q[0]} and X coefficient ${q[1]}.
5. ${t.beta}×${q[1]}=□C. Enter (${q[0]}+C) remainder 7 in the β=${t.beta} field.
6. Submit four calculations.
${remainder2(7).en}`);
        }
      );
    case "io-equivalence":
      return ladder(
        pair("2つの計算A・Bの答えを比べます。空欄2個を計算し、全4入力で同じか答えます。その後、同じ公開データが両方から出る組を数えます。", "Compare programs A and B. Fill two missing answers and decide whether all four inputs agree. Then count complete published outcomes possible on both sides."),
        pair("式：入力をxとすると、A(x)=a×x+b、B(x)=a×(x+d)+c。どちらも5で割った余りを比べます。\n① Aの例：2×3+1=7 → 5で割った余り2\n② Bの例：2×(3+1)+0=8 → 余り3\n③ 同じ入力の答えが2と3なら「同じ？」は0。\n④ 回した表が同じでも、Aの確率が0の行は共通の組に数えません。", "Rules for input x: A(x)=a×x+b; B(x)=a×(x+d)+c. Compare their remainders after division by 5.\n1. Example A: 2×3+1=7 → remainder 2 by 5.\n2. Example B: 2×(3+1)+0=8 → remainder 3.\n3. Outputs 2 and 3 differ, so enter 0 for equivalent.\n4. Even matching rotated tables do not count as shared when either probability is zero."),
        () => pair(`① Aの空欄：${t.a}×${t.missing[0]}=□A、A+${t.b}=□B。Bを5で割った余りを上のA欄へ。
② Bの空欄：${t.missing[1]}+${t.d}=□C、${t.a}×C=□D、D+${t.c}=□E。Eを5で割った余りを上のB欄へ。
③ 上の表を1行ずつ左右で比べる。全4行同じなら「4行すべて同じ答え？」に1、違う行があれば0。
④ 下の表の□に①・②の答えを入れて考える。
⑤ r=0,1,2,3の各行で、回した表の数字が全部一致し、両方の確率が0でない行だけに印を付ける。
⑥ 印の個数を「共通する組の個数（0〜4）」へ入れ、「計算と比較を提出」。`, `1. A's blank: ${t.a}×${t.missing[0]}=□A, A+${t.b}=□B. Enter B remainder 5 in the upper A cell.
2. B's blank: ${t.missing[1]}+${t.d}=□C, ${t.a}×C=□D, D+${t.c}=□E. Enter E remainder 5 in the upper B cell.
3. Compare both answers in every upper row. Enter 1 if all four agree, otherwise 0.
4. Use your two answers in the lower table's blanks.
5. For each r=0,1,2,3, mark the row only if both rotated tables match completely and neither probability is zero.
6. Enter the mark count in Number of shared outcomes (0–4), then Submit calculation and comparison.`)
      );
    case "anamorphic-rejection":
      return anamorphicSteps(t, level);
    default:
      return void 0;
  }
}
function anamorphicSteps(t, level) {
  const comparisons = t.secretBits.map((bit, i) => `F(c${i + 1}) = ${bit} =? ${t.targetBit}`).join("\n");
  const tickets = t.tickets.filter((_, i) => t.secretBits[i] === t.targetBit).join(" + ");
  const select = pair(`① 送りたいビットは${t.targetBit}。
② 秘密の表を1行目から${t.targetBit}と比べる（=? は同じか自分で確かめる印）。
${comparisons}
③ 初めて一致した行で止め、その行番号を「送る候補の番号（1〜6）」へ。`, `1. Target bit: ${t.targetBit}.
2. Compare lookup bits with ${t.targetBit}, starting at row 1 (=? asks you to check equality).
${comparisons}
3. Stop at the first match; enter its Candidate number (1–6).`);
  const probability = pair(`① 秘密の表のビットが${t.targetBit}の行に印を付ける。
② 印の付いた行のくじ枚数だけをメモする。
③ メモした枚数を足す：${tickets} = □。
④ 合計を「受理されるくじの合計（3〜9）」へ。`, `1. Mark lookup rows with bit ${t.targetBit}.
2. Note the ticket count for each marked row.
3. Add those counts: ${tickets} = □.
4. Enter Accepted ticket total (3–9).`);
  const decrypt = (a, b) => pair(`① 暗号文の左a=${a}、右b=${b}、鍵x=${t.ordinaryKey}。
② aを${t.ordinaryKey}個掛け、7で割った余りをSとする。
③ S×1、S×2、…、S×6を順に計算して7で割った余りにする。
④ 余りが${b}と一致したとき、Sに掛けた数が元の数m。mを復号の回答欄へ。`, `1. Ciphertext left a=${a}, right b=${b}, key x=${t.ordinaryKey}.
2. Multiply ${t.ordinaryKey} copies of a and call its remainder by 7 S.
3. Try S×1, S×2, …, S×6, reducing each by 7.
4. When the remainder equals ${b}, the multiplier is original m. Enter m in the decryption field.`);
  const exampleDecrypt = pair("式：S = a^x を7で割った余り。S×mを7で割った余りがbになるmを探します。a,bは暗号文、xは鍵です。\n例：a=2,b=5,x=2。\n① 2×2=4、7で割った余りS=4\n② 4×1=4 → 余り4（違う）\n③ 4×2=8 → 余り1（違う）\n④ 4×3=12 → 余り5（一致）。例の元の数は3。", "Rule: S is a^x reduced by 7. Find m such that S×m has remainder b after division by 7. Ciphertext is (a,b); x is the key.\nExample a=2,b=5,x=2.\n1. 2×2=4 gives S=4.\n2. 4×1 leaves 4: no.\n3. 4×2 leaves 1: no.\n4. 4×3 leaves 5: match. Example original: 3.");
  if (t.exercise === "encrypt") return [pair("ビットは0か1。普通の暗号文の候補から、秘密の表で送りたいビットになる行を選びます。復号の計算はありません。", "A bit is 0 or 1. Choose a ciphertext candidate whose secret lookup matches the intended bit. No decryption is required."), pair("ルール：候補を上から順に見て、秘密の表F(cᵢ)が送りたいビットと一致する最初の番号iを選びます。cᵢは候補iの暗号文、Fは秘密の表です。\n例：送りたいビット1、表は0・1・1。\n① 1行目の0は違うので次へ。\n② 2行目の1が一致。\n③ この例は候補番号2を提出。", "Rule: scan from the top and choose the first index i with F(cᵢ) equal to the target bit. cᵢ is candidate i; F is the secret lookup.\nExample target 1, lookup 0,1,1.\n1. Row 1 differs: continue.\n2. Row 2 matches: stop.\n3. Submit candidate number 2 in this example."), pair(select.ja + "\n④ 候補番号1個を提出して完了。", select.en + "\n4. Submit the single candidate number to finish.")][level];
  if (t.exercise === "decrypt") {
    const [a, b] = t.candidates[0];
    const factors = Array.from({ length: t.ordinaryKey }, () => a).join(" × ") || "1";
    const trials = [1, 2, 3, 4, 5, 6].map((m) => `S × ${m} = □ → □`).join("\n");
    const raw = decrypt(String(a), String(b));
    const d = pair(raw.ja.replace("② aを" + t.ordinaryKey + "個掛け、", `② (${a}, ${b}) の左の数を使う：${factors} = □。この数を`).replace("③ S×1、S×2、…、S×6を順に計算して7で割った余りにする。", `③ Sに②で求めた余りを入れる。矢印の右は7で割った余り。
${trials}`), raw.en.replace(`2. Multiply ${t.ordinaryKey} copies of a and call its remainder by 7 S.`, `2. Use the left number of (${a}, ${b}): ${factors} = □. Divide that result by 7 and call the remainder S.`).replace("3. Try S×1, S×2, …, S×6, reducing each by 7.", `3. Substitute your S. After each arrow, enter the remainder by 7.
${trials}`));
    return [pair("今回は通常鍵で暗号文を元の数へ戻します。候補選択や確率の回答はありません。", "Use the ordinary key to recover one original number. No candidate selection or probability answer is required."), exampleDecrypt, pair(d.ja + "\n⑤ 「元の数 m（1〜6）」を提出して完了。", d.en + "\n5. Submit Original number m (1–6) to finish.")][level];
  }
  if (t.exercise === "probability") return [pair("目的のビットが出る候補だけを残します。その候補のくじ枚数を合計します。今回は合計1個の提出です。", "Keep candidates matching the target bit and sum their ticket counts. Submit only that total."), pair("式：候補が選ばれる確率 = その候補のくじ枚数 ÷ 受理される候補のくじ枚数の合計。受理は秘密の表のビットが目的と一致することです。提出するのは、この分母の合計です。\n例：残る候補のくじが1枚・2枚・3枚。\n① 1+2=3\n② 3+3=6\n③ この例の合計は6。確率の分母になる数です。", "Formula: probability of a candidate = its ticket count divided by the total tickets of accepted candidates. Accepted means its lookup bit matches the target. Submit that denominator total.\nExample accepted counts: 1,2,3.\n1. 1+2=3.\n2. 3+3=6.\n3. Total 6 is the probability denominator."), pair(probability.ja + "\n⑤ 合計1個を提出して完了。", probability.en + "\n5. Submit the one total to finish.")][level];
  const selectionExample = anamorphicSteps({ ...t, exercise: "encrypt" }, 1);
  const probabilityExample = anamorphicSteps({ ...t, exercise: "probability" }, 1);
  return [pair("旧形式のお題です。候補選択・通常復号・くじの合計の3欄があります。新形式では別々のお題です。", "This legacy Order has three fields: selection, ordinary decryption and ticket total. New Orders separate these tasks."), pair(selectionExample.ja + "\n" + exampleDecrypt.ja + "\n" + probabilityExample.ja, selectionExample.en + "\n" + exampleDecrypt.en + "\n" + probabilityExample.en), pair("【送る試行番号（1〜6）】\n" + select.ja.replace("送る候補の番号", "送る試行番号") + "\n【通常のメッセージm】\n" + decrypt("選んだ行の左の数", "選んだ行の右の数").ja + "\n【受理されるくじの合計】\n" + probability.ja + "\n3欄を埋めて「選択・復号・確率を提出」。", "Trial to send\n" + select.en.replace("Candidate number", "Trial to send") + "\nOrdinary message m\n" + decrypt("left number of your selected row", "right number of your selected row").en + "\nTotal accepted tickets\n" + probability.en + "\nFill all three fields and Submit selection, decryption and probability.")][level];
}

// battles/crypto-battle/game/src/vigenere-guide.ts
function vigenereGuide(task, level) {
  if (task !== void 0 && task.rung !== "vigenere") throw new Error("vigenereGuide: wrong rung");
  if (level === 0) return {
    ja: "目的：元の記号（平文）を、鍵でずらした記号（暗号文）へ変えます。Vigenère（ヴィジュネル）暗号は、ずらす数を3個用意し、鍵1→鍵2→鍵3→鍵1…と順に繰り返します。この繰り返す長さを周期と呼び、ここでは3であることを公開しています。\nこのお題は長い列の1位置だけを切り出したものです。CIPHERは計算した答えを審判へ非公開で送り、LEAKは元と答えの組を公開します。同じ世代では同じ3個の鍵を使います。公開された位置の鍵は引き算で分かり、異なる3位置が揃うと全鍵を回収されます。\n長い列を1組公開して3位置すべてを含めれば、それだけで全鍵が分かります。鍵を繰り返すこの方式は現代の安全な暗号ではありません。",
    en: "Goal: turn an original symbol (plaintext) into a shifted symbol (ciphertext). Vigenère encryption uses three secret shifts: key 1 → key 2 → key 3 → key 1, repeating. This repeat length is the period; here the period 3 is public.\nThis Order is one position cut from a longer row. CIPHER sends your calculated answer privately to the judge. LEAK publishes the original and answer. The same generation reuses the same three keys. Subtraction reveals the key at a published position; all three distinct positions reveal the entire key.\nA single long pair covering all three positions would already reveal all the keys. This repeated-key method is not a modern secure cipher."
  };
  if (level === 1) return {
    ja: "式：サイコロの面1〜6を、計算用に0〜5と番号づけます。元の番号を a、暗号の番号を b、使う鍵を k とすると、b = (a + k) を6で割った余り。この『割った余り』を mod と書きます。鍵も0〜5なので、和が6以上なら6を1回引きます。\n一般の列では鍵1・鍵2・鍵3を左から順に繰り返します。一桁例：鍵が1,2,3、平文が4,5,1,0なら、4+1=5、5+2=7→1、1+3=4、0+1=1。答えは5,1,4,1です。\n公開から戻す式は k = (b − a) を6で割った余り。例の鍵2は1−5=−4→6を足して2。鍵1の公開だけを何個集めても、鍵2・鍵3は決まりません。",
    en: "Formula: die faces 1–6 use calculation values 0–5. Let original value be a, encrypted value b, and the shift for that position k. b is (a + k), taking the remainder after dividing by 6, written mod. Both the original value and the key are 0–5, so subtract 6 once if their sum reaches 6.\nFor a general row, repeat keys 1, 2, 3 from left to right. One-digit example: keys 1,2,3 and originals 4,5,1,0 give 4+1=5; 5+2=7→1; 1+3=4; 0+1=1. Answer: 5,1,4,1.\nRecover a published position with k = (b − a), taking the remainder after dividing by 6. Example key 2: 1−5=−4; add 6 to get 2. Repeated records for key 1 alone cannot determine keys 2 and 3."
  };
  if (!task) throw new Error("vigenereGuide: own values require an Order");
  const position = (task.keyPosition ?? 0) + 1;
  const key = cipherKeyAt(task.myKey, position - 1);
  return {
    ja: `自分の値：鍵の列 ${typeof task.myKey === "number" ? task.myKey : task.myKey.join(", ")}。今回使うのは鍵${position}、値は ${key}。元の番号は ${task.plaintext.join(", ")} です。
① ${task.plaintext[0]} + ${key} = ？ を計算します。
② 6以上なら6を1回引きます。
③ できた番号1個を「暗号にした列」へ入力し、CIPHER。正解の表示で完了です。得点は提出ボタンの表示どおりで、以前に誤答したこのお題は0点です。LEAKを選ぶと今回の鍵${position}だけが公開から分かるようになります。次のお題では鍵の位置を読み直します。`,
    en: `Your values: key cycle ${typeof task.myKey === "number" ? task.myKey : task.myKey.join(", ")}. This Order uses key ${position}, value ${key}. Original value: ${task.plaintext.join(", ")}.
(1) Calculate ${task.plaintext[0]} + ${key} = ?.
(2) Subtract 6 once if the sum reaches 6.
(3) Enter the one number in "your encrypted row" and press CIPHER. A correct verdict confirms completion. The button shows the reward; this Order pays 0 if you previously answered it incorrectly. Choosing LEAK makes this position's key ${position} recoverable from the record. Read the key position again on the next Order.`
  };
}

// battles/crypto-battle/game/src/rotor-guide.ts
function rotorGuide(task, rung) {
  if (rung === 0)
    return {
      ja: "目的：元の数字の列（平文）を、車輪の対応表で別の列（暗号文）へ変えます。車輪は数字を一対一に読み替える表です。2つの表P・Qを通し、1文字出すたびに位置を進めます。同じ数字でも位置が違うと別の数字になります。\n初期位置は自分と審判だけが知ります。同じ世代のお題は毎回同じ初期位置から始まります。CIPHERは答えを審判だけへ送り、LEAKは元の列と答えを公開します。公開1組だけで初期位置が分かる場合もあります。",
      en: "Goal: transform an original row (plaintext) into another row (ciphertext) using wheels. Each wheel assigns one output to each input, with no two inputs sharing an output. Pass through public tables P and Q, then advance their positions after each output. A digit can change differently at different positions.\nOnly your team and the judge know the initial positions. Each Order in the same generation starts from those same positions. CIPHER sends the answer only to the judge; LEAK publishes the original and encrypted rows. One public pair can sometimes reveal the initial positions."
    };
  if (rung === 1)
    return {
      ja: "式：4で割った余りを mod 4 と書き、負なら4を足して0〜3へ戻します。表の左から0番、1番、2番、3番です。P=[1,3,0,2]、Q=[3,0,2,1]。\nu=(P[(m+a) mod 4]−a) mod 4、c=(Q[(u+b) mod 4]−b) mod 4。mは元の数字、aは速い車輪、bは遅い車輪の今の位置、uは途中の数字、cは出力です。\n別の一桁例：m=3,a=0,b=1ならP[3]=2なのでu=2。Q[3]=1から1を引いてc=0。出力してからaを1へ進め、bは1のまま。aが3→0に戻るときだけbも1進め、bも3の次は0です。",
      en: "Formula: write the remainder after division by 4 as mod 4; if negative, add 4 to return to 0–3. Table entries are numbered 0,1,2,3 from the left. P=[1,3,0,2], Q=[3,0,2,1].\nu=(P[(m+a) mod 4]−a) mod 4; c=(Q[(u+b) mod 4]−b) mod 4. m is the original digit; a and b are the current fast and slow positions; u is the intermediate digit; c is the output.\nSeparate one-digit example: m=3,a=0,b=1 gives P[3]=2, so u=2. Q[3]=1 minus 1 gives c=0. Output first, then advance a to 1; b stays 1. Only when a wraps 3→0 does b advance too, also wrapping 3→0."
    };
  let { a, b } = task.myInitial;
  const jaRows = [], enRows = [];
  task.plaintext.forEach((m, i) => {
    jaRows.push(`${i + 1}文字目：m=${m}、a=${a}、b=${b}
① ${m}+${a} の4で割った余り → 表Pの位置。
② その位置のPの値 − ${a} → 4で割った余りをuとする。
③ u+${b} の4で割った余り → 表Qの位置。
④ その位置のQの値 − ${b} → 4で割った余りが、この文字の答え。`);
    enRows.push(`Character ${i + 1}: m=${m}, a=${a}, b=${b}
① Remainder of ${m}+${a} divided by 4 → position in P.
② P at that position minus ${a} → remainder by 4 is u.
③ Remainder of u+${b} divided by 4 → position in Q.
④ Q at that position minus ${b} → remainder by 4 is this output.`);
    b = (b + (a === 3 ? 1 : 0)) % 4;
    a = (a + 1) % 4;
  });
  return {
    ja: `表は左から0・1・2・3番。負の数には4を足し、4以上なら4を引いて0〜3にします。
${jaRows.join("\n\n")}
最後：各文字の④の答えだけを順に${task.plaintext.length}個、半角スペースで区切り、暗号文の回答欄へ入力してCIPHERを押します。再挑戦も最初の位置から計算します。先に誤答していた場合は0点で完了します。`,
    en: `Table positions are 0,1,2,3 from the left. Add 4 if negative, subtract 4 if at least 4, until within 0–3.
${enRows.join("\n\n")}
Finally enter only the ${task.plaintext.length} outputs from step ④, in order, separated by spaces, in the ciphertext answer field and press CIPHER. Retries start from the initial positions. Completion after an earlier wrong answer earns 0 points.`
  };
}

// battles/crypto-battle/game/src/rsa-guide.ts
function rsaGuide(task, rung) {
  const { n, e, plaintext: m } = task;
  if (rung === 0) return {
    ja: "目的：元の数（平文）を、別の数（暗号文）へ変えます。RSAは、誰でも知ってよい暗号化用の公開鍵と、元へ戻すための秘密鍵を分ける方式です。今回は公開鍵を使う側です。\n同じ数を繰り返し掛け、途中で割った余りを取ると、大きな数を抱えず計算できます。CIPHERは答えを審判だけへ送り、LEAKは審判が代わりに計算して元の数と答えを公開します。",
    en: "Goal: turn an original number (plaintext) into an encrypted number (ciphertext). RSA separates the public key, which anyone may use to encrypt, from a private key used to recover the original. This Order uses the public key.\nRepeated multiplication with remainders keeps intermediate numbers manageable. CIPHER sends your answer only to the judge. LEAK asks the judge to calculate and publish the original and encrypted numbers."
  };
  if (rung === 1) return {
    ja: "式：暗号文 c = m^e を n で割った余り。mは元の数、nとeは公開鍵です。右上のeは、mをe個掛ける意味です。割った余りをmodとも書きます。\n2乗の余りr2、4乗の余りr4を作ります。e=3ならr2×m、e=5ならr4×m、e=7ならr4×r2×m。掛けるたびにnの余りを取ってかまいません。\n別の一桁例：3³を7で割るなら、3²=9→余り2、2×3=6→余り6。これは余りの練習例で、7がRSAの鍵という意味ではありません。",
    en: "Formula: c is the remainder of m^e divided by n. m is the original; n and e are the public key. The superscript e means multiplying e copies of m. Remainder is also written mod.\nCompute the square remainder r2 and fourth-power remainder r4. For e=3 use r2×m; e=5 uses r4×m; e=7 uses r4×r2×m. You may take the remainder after every multiplication.\nSeparate one-digit example: 3³ divided by 7. 3²=9 leaves 2; 2×3=6 leaves 6. This is a remainder example, not an RSA key with n=7."
  };
  const jaEnd = e === 3 ? `r2×${m}` : e === 5 ? `r4×${m}` : `r4×r2の余りをtとし、t×${m}`;
  const enEnd = e === 3 ? `r2×${m}` : e === 5 ? `r4×${m}` : `r4×r2, save its remainder as t, then calculate t×${m}`;
  return {
    ja: `この1題を計算してから次のお題へ進みます。自分の値：m=${m}、n=${n}、e=${e}。
① ${m}×${m}を計算し、${n}で割った余りを紙にr2と書く。${e === 3 ? "" : `
② r2×r2を計算し、${n}で割った余りを紙にr4と書く。`}
最後に${jaEnd}を計算し、${n}で割った余りを出します。
提出：最後の余り1個だけを暗号文の回答欄へ入れ、CIPHERを押します。r2・r4は途中計算のメモで、入力欄ではありません。未入力・範囲外は誤答に数えません。正しく完了した表示を確認。先に誤答していた場合は0点で完了します。`,
    en: `Finish this one Order before moving on. Your values: m=${m}, n=${n}, e=${e}.
(1) Calculate ${m}×${m}; write the remainder after division by ${n} on paper as r2.${e === 3 ? "" : `
(2) Calculate r2×r2; write its remainder after division by ${n} on paper as r4.`}
Finally calculate ${enEnd}, taking the remainder after each multiplication. Enter the final single remainder in CIPHER. Empty/out-of-range input does not count as a wrong answer. Check the completed verdict; after an earlier wrong answer, completion earns 0 points.`
  };
}

// battles/crypto-battle/game/src/hints.ts
var HINT_LADDER = {
  "ssm-decrypt": [0, 1, 2].map((level) => ({ id: `ssm-decrypt/${level + 1}`, text: (ctx) => {
    const hint = advancedHints(ctx, level);
    if (!hint || ctx.task.kind !== "ssm-decrypt") throw new Error("Wrong task for ssm-decrypt hint");
    return hint;
  } })),
  "enigma-encrypt": [0, 1, 2].map((level) => ({ id: `enigma-encrypt/${level + 1}`, text: (ctx) => {
    const hint = advancedHints(ctx, level);
    if (!hint || ctx.task.kind !== "enigma-encrypt") throw new Error("Wrong task for enigma-encrypt hint");
    return hint;
  } })),
  "rsa-decrypt": [0, 1, 2].map((level) => ({ id: `rsa-decrypt/${level + 1}`, text: (ctx) => {
    const hint = advancedHints(ctx, level);
    if (!hint || ctx.task.kind !== "rsa-decrypt") throw new Error("Wrong task for rsa-decrypt hint");
    return hint;
  } })),
  "ecdsa-sign": [0, 1, 2].map((level) => ({ id: `ecdsa-sign/${level + 1}`, text: (ctx) => {
    const hint = advancedHints(ctx, level);
    if (!hint || ctx.task.kind !== "ecdsa-sign") throw new Error("Wrong task for ecdsa-sign hint");
    return hint;
  } })),
  "anamorphic-rejection": [0, 1, 2].map((level) => ({ id: `anamorphic-rejection/${level + 1}`, text: (ctx) => {
    const hint = advancedHints(ctx, level);
    if (!hint || ctx.task.kind !== "anamorphic-rejection") throw new Error("Wrong task for anamorphic-rejection hint");
    return hint;
  } })),
  "stark-trace": [0, 1, 2].map((level) => ({ id: `stark-trace/${level + 1}`, text: (ctx) => {
    const hint = advancedHints(ctx, level);
    if (!hint || ctx.task.kind !== "stark-trace") throw new Error("Wrong task for stark-trace hint");
    return hint;
  } })),
  "io-equivalence": [0, 1, 2].map((level) => ({ id: `io-equivalence/${level + 1}`, text: (ctx) => {
    const hint = advancedHints(ctx, level);
    if (!hint || ctx.task.kind !== "io-equivalence") throw new Error("Wrong task for io-equivalence hint");
    return hint;
  } })),
  "snark-constraints": [0, 1, 2].map((level) => ({ id: `snark-constraints/${level + 1}`, text: (ctx) => {
    const hint = advancedHints(ctx, level);
    if (!hint || ctx.task.kind !== "snark-constraints") throw new Error("Wrong task for snark-constraints hint");
    return hint;
  } })),
  "ec-add": [0, 1, 2].map((level) => ({ id: `ec-add/${level + 1}`, text: (ctx) => {
    const hint = advancedHints(ctx, level);
    if (!hint || ctx.task.kind !== "ec-add") throw new Error("Wrong task for ec-add hint");
    return hint;
  } })),
  /**
   * The share Order is the one place where the hint is about the GAME rather
   * than the arithmetic: LEAK is one click while PROVE uses the four-cell sudoku scaffold, and the whole difficulty
   * is knowing what each one costs you later.
   *
   * [Issue #702] Level 1 used to open with the decision -- "hand it over or
   * answer without doing so" -- which is the second question, not the first. A
   * live player read all three levels (-14) and came back with 「Share って
   * そもそもなに？」 and 「このヒントが全く解ける状態じゃない」. A hint that
   * assumes the noun is not a hint for the person who bought it. Level 1 now
   * names the thing and names the move; the card carries the same definition
   * for free (`shareWhat` in FastMovePanel.tsx), so a player who never buys a
   * hint is not the one left out.
   */
  "rps-duel": [
    { id: "rps-duel/1", text: () => ({
      ja: "相手とじゃんけんをします。先に手を言うと相手に勝つ手を選ばれるので、手に『隠す数』を混ぜた数字だけを先に出します。この数字をコミットメントと呼びます。自分の数字を出したら、相手を待たずに手と隠す数を審判へ非公開で渡せます。審判は数字が一致するか確かめ、両方の開封がそろってから同時に公開します。隠す数は毎回くじで選び直します。",
      en: "Play rock-paper-scissors. Announcing your hand first would let your opponent counter it. First send a number combining your hand with a hiding number: a commitment. After sealing your number, give the judge your hand and hiding number privately without waiting for the opponent. The judge checks them, holds each opening privately, and publishes both together. Draw a fresh hiding number every round."
    }) },
    { id: "rps-duel/2", text: () => ({
      ja: "手の番号 m はグー 1・チョキ 2・パー 3。隠す数 r は 0〜10 のくじから毎回選びます。封じる数字 c は『4 を m 回掛けた数 × 9 を r 回掛けた数』を 23 で割った余り。4^m × 9^r mod 23 と書き、0 回掛ける場合は 1 とします。例：m=1、r=1 なら 4×9=36、36−23=13。まず 13 だけ送り、あとで (1,1) を渡します。この小さな数では別の開け方も探せるため、審判が両開封を同時公開して後出しを防ぎます。commit-reveal は『先に封じて後で開く』手順で、それだけでゼロ知識証明になるわけではありません。",
      en: "m is rock 1, scissors 2, paper 3. Draw r uniformly from 0–10. Multiply m factors of 4 and r factors of 9, then multiply those results and keep the remainder after division by 23: c = 4^m × 9^r mod 23. A zeroth power is 1. For m=1, r=1: 4×9=36; 36−23=13. Send 13, then open with (1,1). Tiny numbers permit alternative openings, so the judge publishes both together to prevent adapting after seeing the other hand. Commit-reveal is not itself a zero-knowledge proof."
    }) },
    { id: "rps-duel/3", text: () => ({
      ja: `「手の番号」と「隠す数」を選び、紙に控えます。表から 4^m と 9^r をそれぞれ 23 で割った余りを読み、掛けて 23 で割った余りを「封じる数字」に入れます。審判はあなたの選択をまだ知らないため、見本 m=2・r=2 で行を追います。
${handWorkSteps(2, 2).join("\n").replaceAll("mod 23", "23 で割った余り")}
自分の値で計算して「数字を封じる」。相手を待たず、控えた手と隠す数を入れて「手を審判へ渡す」。待ち表示なら相手の操作待ちです。`,
      en: `Choose and write down your hand and hiding number. Read the remainders of 4^m and 9^r after division by 23 from the table, multiply, and enter the remainder after division by 23 in Sealed number. The judge does not know your choice yet, so this is a sample m=2, r=2:
${handWorkSteps(2, 2).join("\n")}
Calculate with your choice and press Seal the number. Without waiting for the opponent, use your notes and press Give my opening to the judge. A waiting message means the opponent must act.`
    }) }
  ],
  "reveal-share": [
    {
      id: "reveal-share/1",
      // [Issue #740] A disclosure Order accepts LEAK alone. Its rungs must not
      // sell a PROVE route the button row does not offer: the last paragraph of
      // rung 1 and the whole of rung 3 branch on what the Order accepts.
      text: (ctx) => ({
        ja: `かけら (share) は、シェアとも呼ぶ、秘密を分けて持つ「番号と数」の組です。自分の保管庫に${ctx.shareCount}個あります。
同じ世代（同じ秘密から作った一組）の異なる番号が ${ctx.threshold} 個あれば秘密を戻せます。${ctx.threshold - 1}個以下では、全 ${ctx.prime} 通りの秘密が候補に残ります。
LEAKは指定されたシェアを公開して答える操作です。${ctx.allowedMethods.includes("prove") ? "この保存試合のPROVEは、別の秘密である数独の解を使い、シェアを公開せずに答える方法です。" : "このお題は公開が条件なので、答え方はLEAKだけです。計算や数値入力はありません。"}`,
        en: `A share is an index/value pair used to split a secret. Your vault holds ${ctx.shareCount} shares.
Collect ${ctx.threshold} different indices from one generation (one set made from the same secret) to recover it. ${ctx.threshold - 1} or fewer do not narrow the secret.
LEAK publishes the requested shares to answer. ${ctx.allowedMethods.includes("prove") ? "PROVE in this saved match uses a separate sudoku solution without publishing the share." : "This Order requires publication, so LEAK is the only method. No calculation or numeric input is needed."}`
      })
    },
    {
      id: "reveal-share/2",
      text: (ctx) => {
        if (!ctx.allowedMethods.includes("prove")) return {
          ja: `例：同じ世代の #1 と #2 が公開済みなら 2 個です。#3 を LEAK すると 2 + 1 = 3 個。同じ #2 をもう一度出すなら 2 + 0 = 2 個です。数えるのは異なる番号です。この試合では ${ctx.threshold} 個で秘密を戻せます。未回答で期限切れにすると公開数は増えず、失効の減点を受けます。公開済みの情報は相手が読み続けられるため、公開する前に増える番号を確認します。`,
          en: `Example: public #1 and #2 from one generation count as 2 shares. LEAK #3: 2 + 1 = 3. Publish #2 again: 2 + 0 = 2. Count distinct indices. This match needs ${ctx.threshold} shares to recover the secret. Leaving the Order unanswered adds no exposure but incurs its expiry penalty. Published information remains readable by opponents, so check which new index will be exposed before publishing.`
        };
        const termsJa = Array.from({ length: ctx.threshold - 1 }, (_, i) => `係数${i + 1} × ${Array(i + 1).fill("番号").join(" × ")}`);
        const termsEn = Array.from({ length: ctx.threshold - 1 }, (_, i) => `coefficient${i + 1} × ${Array(i + 1).fill("index").join(" × ")}`);
        return {
          ja: `この試合の式は「かけら = 秘密${termsJa.length ? " + " + termsJa.join(" + ") : ""}」を ${ctx.prime} で割った余りです。係数は内緒で選ぶ『掛ける数』で、${ctx.threshold - 1} 個使います。番号 0 を入れると、秘密以外の項は全部 0 になります。
ここからは『3 個で戻る・割る数 7』の小さい例です。本番の設定 (${ctx.threshold} 個・割る数 ${ctx.prime}) とは区別してください。秘密 1、係数 0 と 1 なら、式は 1 + 0 × 番号 + 1 × 番号 × 番号。#1: 1 + 1 = 2、#2: 1 + 4 = 5、#3: 1 + 9 = 10、7 を引いて 3。これを 10 mod 7 = 3 と書き、mod は『割った余り』の意味です。
例の秘密を戻すと、3 × 2 − 3 × 5 + 3 = −6、7 を足して 1。これは『番号 1・2・3』専用の戻し方です。係数に掛かる数が 3 × 1 − 3 × 2 + 3 = 0 と、3 × 1 − 3 × 4 + 9 = 0 になり、秘密だけ残ります。
2 個だけではなぜ足りないか。秘密 2、係数 2 と 5 でも、#1 は 2 + 2 + 5 = 9 → 2、#2 は 2 + 4 + 20 = 26 → 5 と同じです。無料の『秘密のかけら』解説には、0〜6 の全候補に対応する係数の表があります。`,
          en: `This match uses share = secret${termsEn.length ? " + " + termsEn.join(" + ") : ""}, taking the remainder after dividing by ${ctx.prime}. A coefficient is a privately chosen multiplier; this setting uses ${ctx.threshold - 1} of them. At index 0 every term except the secret disappears.
The following small example uses a THREE-share setting and divisor 7, separate from this match's ${ctx.threshold}-share setting and divisor ${ctx.prime}. Secret 1, coefficients 0 and 1: 1 + 0 × index + 1 × index × index. #1: 1 + 1 = 2; #2: 1 + 4 = 5; #3: 1 + 9 = 10 → 10 − 7 = 3. Write this as 10 mod 7 = 3; mod means remainder.
Recover the example secret: 3 × 2 − 3 × 5 + 3 = −6 → −6 + 7 = 1. This shortcut is ONLY for indices 1, 2, 3. The coefficient multipliers cancel: 3 × 1 − 3 × 2 + 3 = 0 and 3 × 1 − 3 × 4 + 9 = 0, leaving only the secret.
Why not two shares? Secret 2 with coefficients 2 and 5 gives #1: 2 + 2 + 5 = 9 → 2 and #2: 2 + 4 + 20 = 26 → 5: the same two shares. The free Secret shares explanation lists the coefficients for every possible secret 0–6.`
        };
      }
    },
    {
      id: "reveal-share/3",
      text: (ctx) => {
        if (ctx.task.kind !== "reveal-share") throw new Error("reveal-share/3 needs a share Order");
        const indices = [...new Set(ctx.task.shareIndices)];
        const cards = indices.map((index) => {
          const share2 = ctx.vault.shares.find((piece) => piece.index === index);
          if (!share2) throw new Error(`missing own share #${index}`);
          return `#${index} = ${share2.value}`;
        }).join(", ");
        const exposed = new Set(ctx.exposedShareIndices);
        const added = indices.filter((index) => !exposed.has(index)).length;
        const after = exposed.size + added;
        const canLeak = ctx.allowedMethods.includes("leak");
        const canProve = ctx.allowedMethods.includes("prove");
        if (canLeak && !canProve) {
          const reaches = after >= ctx.threshold;
          return {
            ja: `この Order は公開が条件です。求められているシェアは ${cards}（世代 ${ctx.vault.generation}）。
① まだ押さず、公開する値と次の公開数を確認します。
② 公開数を数える：${exposed.size} + ${added} = ${after} 個（公開済み + 新しい番号。同じ番号は重ねて数えない）。${reaches ? `必要な ${ctx.threshold} 個に達し、相手はあなたの秘密を戻せるようになります。` : `秘密を戻す ${ctx.threshold} 個にはまだ届きません。`}
③ 公開してよければ「公開して答える (LEAK)」を押します。完了・得点・公開記録への追加を確認します。公開しない場合は、このお題が期限切れになったときの減点を確認します。`,
            en: `This Order requires publication. Requested shares: ${cards} (generation ${ctx.vault.generation}).
(1) Before pressing, check the values and the resulting exposure below.
(2) Count your public shares: ${exposed.size} + ${added} = ${after} distinct indices (already public + new; duplicates count once). ${reaches ? `That reaches the ${ctx.threshold} an opponent needs to recover your secret.` : `Still below the ${ctx.threshold} needed for recovery.`}
(3) To publish, press "Publish to answer (LEAK)". Check completion, points and the public record. If you choose not to publish, check the penalty for letting this Order expire.`
          };
        }
        return {
          ja: `選んだこの1題を終えてから、次のお題のヒントへ進みます。
求められているかけらは ${cards}（世代 ${ctx.vault.generation}）。
${canLeak ? `LEAK：この値を公開して完了。公開数は ${exposed.size} + ${added} = ${after} 個（公開済み + 新しい番号）。同じ番号は重ねて数えません。${after >= ctx.threshold ? `必要な ${ctx.threshold} 個に達し、相手が秘密を戻せます。` : `秘密を戻す ${ctx.threshold} 個には未到達です。`}` : "この Order は LEAK を受け付けません。"}
${canProve ? `PROVE：かけらの代わりに、自分の数独の解を使います。① 自動で用意された「今回の置き換え」を見る。矢印は元の数字→替える数字です。② 右の空欄と同じ位置を左の解で探し、表の矢印をたどる。例：元が2で表が2→1なら1を入れる。③ 同じ表で4 マスを埋め、SUBMIT。得点と公開された1組が出れば完了です。表の再使用は解を戻される手がかりになります。` : "この Order には PROVE はありません。"}`,
          en: `Finish this selected Order before opening hints for the next one.
Requested shares: ${cards} (generation ${ctx.vault.generation}).
${canLeak ? `LEAK: publish these values to complete it. ${exposed.size} already public + ${added} new = ${after} distinct indices. Duplicates count once. ${after >= ctx.threshold ? `This reaches the ${ctx.threshold} needed to recover your secret.` : `Still below the ${ctx.threshold} needed for recovery.`}` : "This Order does not accept LEAK."}
${canProve ? `PROVE: use your sudoku solution instead of these shares. (1) Check the automatically assigned unused relabelling table. An arrow means original digit → replacement. (2) Find each right-hand hole's position in your solution on the left; follow the table's arrow. Example: original 2 with 2→1 means enter 1. (3) Fill four holes using the same table and press SUBMIT. A score and one opened group confirm completion. Reusing a table can help others recover your solution.` : "This Order does not accept PROVE."}`
        };
      }
    }
  ],
  "homomorphic-sum": [
    {
      id: "homomorphic-sum/1",
      text: () => ({
        ja: "暗号文は、中身を隠した「左・右」の数の組です。右には、中身と隠す数が足されています。\n右どうしを足すと「中身の合計＋隠す数の合計」になります。判定側は各入力の鍵を持つので、隠す数の合計を引いて答え合わせできます。あなたは鍵を使わず、暗号文のまま足します。\nこれが準同型暗号の足し算の考え方です。FHE（完全準同型暗号）は掛け算も扱いますが、このお題は足し算の模型です。",
        en: "A ciphertext is a pair, left and right, hiding an original number. The right combines the content and a hiding number.\nAdding the rights combines both the contents and the hiding numbers. The judge holds each input’s key and subtracts the hiding total to check the content total. You add without using a key or opening the ciphertexts.\nThis models additive homomorphic encryption. FHE (fully homomorphic encryption) also handles multiplication; this task models addition only."
      })
    },
    {
      id: "homomorphic-sum/2",
      text: () => ({
        ja: "式：左の答え = 左の値の合計をpで割った余り。右の答え = 右の値の合計をpで割った余り。2組なら (r1+r2 mod p, y1+y2 mod p)。rは左、yは右、modは割った余りです。\n例：割る数p=7、暗号文は(2,5)と(3,6)。\n① 左どうし：2 + 3 = 5 → 7未満なので5。\n② 右どうし：5 + 6 = 11 → 11 − 7 = 4。\n③ 答えの暗号文は(5,4)。左の欄に5、右の欄に4を入れます。\n「7で割った余り」をmod 7と書きます。中身を復号する計算は不要です。",
        en: "Rule: sum all left values and take the remainder by p; do the same for the right values. For two pairs: (r1+r2 mod p, y1+y2 mod p). r is left, y is right; mod means remainder.\nExample: divisor p=7, ciphertexts (2,5) and (3,6).\n① Lefts: 2 + 3 = 5 → below 7, keep 5.\n② Rights: 5 + 6 = 11 → 11 − 7 = 4.\n③ Result (5,4): put 5 in the left field and 4 in the right field.\nThe remainder after division by 7 is written mod 7. No decryption is required."
      })
    },
    {
      id: "homomorphic-sum/3",
      text: (ctx) => {
        if (ctx.task.kind !== "homomorphic-sum") {
          throw new Error(`homomorphic-sum/3 rendered against a ${ctx.task.kind} Order`);
        }
        const p = ctx.prime;
        const inputs = ctx.task.inputs;
        const listJa = inputs.map((c, i) => `暗号文 ${i + 1} = (${c.r}, ${c.y})`).join("、");
        const listEn = inputs.map((c, i) => `ciphertext ${i + 1} = (${c.r}, ${c.y})`).join(", ");
        const rs = inputs.map((c) => c.r).join(" + ");
        const ys = inputs.map((c) => c.y).join(" + ");
        return {
          ja: `この Order の数で。${listJa}。p (割る数) = ${p}。
① 左の値: ${rs} = ？ 結果が ${p} 以上なら ${p} を繰り返し引く。その数を「答え: 左の値」の箱に入れる。
② 右の値: ${ys} = ？ 結果が ${p} 以上なら ${p} を繰り返し引く。その数を「答え: 右の値」の箱に入れる。
③ どちらの箱も ${p} より小さい数になっていることを確かめて、「暗号文を提出」を押す。暗号文を開ける必要はなく、鍵も使いません。足して余りをとるだけで、判定側が中身の合計を確かめます。`,
          en: `With this Order's numbers. ${listEn}. p (the divisor) = ${p}.
(1) Left value: ${rs} = ? If the result is ${p} or more, subtract ${p} repeatedly. Type that number into the "your answer: left part" box.
(2) Right value: ${ys} = ? If the result is ${p} or more, subtract ${p} repeatedly. Type that number into the "your answer: right part" box.
(3) Check that both boxes hold a number smaller than ${p}, then press SUBMIT CIPHERTEXT. You never open a ciphertext and never use a key. You only add and take the remainder; the judge checks the content total.`
        };
      }
    }
  ],
  "masked-total": [
    {
      id: "masked-total/1",
      text: (ctx) => {
        if (ctx.task.kind !== "masked-total") throw new Error("masked-total/1 rendered against a " + ctx.task.kind + " Order");
        const n = ctx.task.partyCount;
        return {
          ja: `${n}社の拠点が、自分の数を隠したまま合計を出します。「覆面」は2社だけで共有する隠す数です。
一方が足し、もう一方が同じ数を引くため、全社の小計を足すと覆面だけが消えます。
あなたが提出するのは、自分の数を覆面で隠した小計です。`,
          en: `${n} offices total their numbers without publishing each input. A mask is a hiding number shared privately by two offices.
One adds it and the other subtracts it, so masks cancel when all subtotals are added.
Submit a subtotal that masks your own input.`
        };
      }
    },
    {
      id: "masked-total/2",
      text: () => ({
        ja: "式：小計 = 自分の数 + 受け取った覆面の合計 − 送った覆面の合計。この結果をpで割った余りにします。\n例：自分の数3、受け取った覆面1と2、送った覆面6と5。割る数p=7。\n① 足す数：1 + 2 = 3。\n② 引く数：6 + 5 = 11。\n③ 小計：3 + 3 − 11 = −5。\n④ 負なら7を足す：−5 + 7 = 2。答えは2。\n0〜6に入るまで、負なら7を足し、7以上なら7を引きます。この「割った余り」をmodと書きます。",
        en: "Formula: subtotal = input + received mask total − sent mask total. Take the remainder after division by p.\nExample: input 3, received masks 1 and 2, sent masks 6 and 5; divisor p=7.\n① Received total: 1 + 2 = 3.\n② Sent total: 6 + 5 = 11.\n③ Subtotal: 3 + 3 − 11 = −5.\n④ Negative: add 7. −5 + 7 = 2. Answer: 2.\nAdd 7 if negative, subtract 7 if at least 7, until within 0–6. This remainder operation is written mod."
      })
    },
    {
      id: "masked-total/3",
      text: (ctx) => {
        if (ctx.task.kind !== "masked-total") throw new Error("masked-total/3 rendered against a " + ctx.task.kind + " Order");
        const p = BigInt(ctx.prime);
        const received = ctx.task.incomingMasks.map(BigInt);
        const sent = ctx.task.outgoingMasks.map(BigInt);
        const sum = (xs) => xs.reduce((acc, x) => acc + x, 0n);
        const R = sum(received);
        const S = sum(sent);
        const my = ctx.task.myInput;
        return {
          ja: `この Order の数で計算します。割る数 p = ${p}。
① 受け取った覆面を全部足します: ${received.join(" + ") || "0"} = ${R}。
② 送った覆面を全部足します: ${sent.join(" + ") || "0"} = ${S}。
③ 自分の数 ${my} に ① を足して ② を引きます: ${my} + ${R} − ${S} = ？
④ 出た数が 0 未満なら ${p} を足します (まだ 0 未満ならもう一度足す)。${p} 以上なら ${p} を引きます (まだ ${p} 以上ならもう一度引く)。0 以上 ${p - 1n} 以下に入った数が答えです。
⑤ その数を「公開する小計」の欄に入力して「小計を提出」を押します。自分の数をそのまま写すのでなく、計算した小計を提出します。覆面が打ち消し合えば、結果が自分の数と同じになる場合もあります。`,
          en: `Now with this Order's numbers. Divisor p = ${p}.
(1) Add up every mask you received: ${received.join(" + ") || "0"} = ${R}.
(2) Add up every mask you sent: ${sent.join(" + ") || "0"} = ${S}.
(3) Take your own number ${my}, add (1) and subtract (2): ${my} + ${R} − ${S} = ?
(4) If the result is below 0, add ${p} (if it is still below 0, add ${p} again). If it is ${p} or more, subtract ${p} (if it is still ${p} or more, subtract ${p} again). The number that lands between 0 and ${p - 1n} (both included) is your answer.
(5) Type it into the "your masked subtotal" field and press SUBMIT SUBTOTAL. Submit the calculated subtotal, not an unworked copy of your input; cancelling masks can legitimately make those two numbers equal.`
        };
      }
    }
  ],
  /**
   * [Issue #709] The ZK sudoku Order. Same three steps as the others -- what
   * the pieces are, the rule, the first move -- and it stops short of doing
   * the relabelling, which is the team's own work.
   */
  "zk-sudoku": [
    {
      id: "zk-sudoku/1",
      text: () => ({
        ja: "ZK（ゼロ知識証明）は、答えそのものを相手に教えず、答えを持っていると示す考え方です。ここでは 4×4 の数独を使います。どの行・列・太枠の 2×2 の箱にも 1〜4 が 1 回ずつ入るのがルールです。\n自分の完成した解を数字の読み替え表で隠し、相手には読み替え後の 1 組だけを見せます。数字の名前を一対一に替えても、同じ数字が重ならない性質は残るからです。ゲームの審判は元の解を持って全体を検査します。本来の ZK は審判にも解を渡しませんが、ここはその考え方を体験する仕組みです。",
        en: "ZK (zero-knowledge proof) means showing you hold an answer without teaching another person the answer itself. Here a 4×4 sudoku has 1–4 once each in every row, column and outlined 2×2 box.\nHide your completed solution with a digit-renaming table and show others one renamed group. A one-to-one renaming preserves the once-each rule. The trusted game judge knows your original solution and checks the whole grid; a full ZK protocol also hides the solution from its verifier. This is a teaching model of that idea."
      })
    },
    {
      id: "zk-sudoku/2",
      text: () => ({
        ja: "一桁の例で見ます。表を 1→3、2→1、3→4、4→2 と選びます。矢印は左の数字を右の数字に読み替える意味です。\n元の行が 2・1・3・4 なら、2→1、1→3、3→4、4→2 と替えて 1・3・4・2 になります。1〜4 を一度ずつ使う性質は同じです。\n表の右側で同じ数字を 2 回使うと、一つの行にも同じ数字が 2 回出てしまいます。だから 1〜4 を右側にちょうど 1 回ずつ使い、全マスに同じ表を使います。",
        en: "One-digit example: choose 1→3, 2→1, 3→4, 4→2. An arrow means rename its left digit to its right digit.\nOriginal row 2,1,3,4 becomes 1,3,4,2: apply 2→1, 1→3, 3→4, 4→2 in order. It still contains 1–4 once each.\nIf two original digits share a replacement, a row repeats that replacement. That is why the table must use each of 1–4 exactly once on the right and be applied identically to every cell."
      })
    },
    {
      id: "zk-sudoku/3",
      text: (ctx) => {
        const rows = Array.from({ length: 4 }, (_, i) => ctx.vault.sudokuSolution.slice(i * 4, i * 4 + 4).join(" "));
        const used = ctx.vault.usedPermutations.map((table) => table.map((digit, i) => `${i + 1}→${digit}`).join(" ")).join(" / ");
        return {
          ja: `① 証明の入力欄を開き（すでに開いていればそのまま）、自動で用意された「今回の置き換え」を確認します。世代は同じ秘密や解を使う一組のことです。この世代で使った表は ${used || "まだありません"}。使用済みの表は避けます。
② 左の自分の解は、上から ${rows.join(" / ")} です。右は 12 マスが見本、4 マスが空欄です。
③ 空欄と同じ位置を左で探します。その数字から、今回の表の矢印の先へ読み替えて右に入力します。例の 2→1 なら、元が 2 の空欄に 1 を入れるということです。残りも同じ表で埋めます。
④ 4 マスを入れたら「答えを送る」を押します。審判は完成した 16 マスを検査し、通れば得点と、公開された 1 行・1 列・1 箱のどれか 1 組が表示されます。
同じ表を再使用すると公開された組をつなげられます。HUNT は相手が秘密の答えを当てて得点する攻撃です。解が一つに絞られると HUNT されるので、次も新しい表が自動で用意されます。`,
          en: `(1) Open the proof input area if it is not already open, and check the automatically prepared relabelling table. A generation is one set using the same secret and solution. Tables already used this generation: ${used || "none"}. Avoid a used table.
(2) Your solution's rows, top to bottom: ${rows.join(" / ")}. The right grid has twelve worked cells and four holes.
(3) Find each hole's position on the left. Take that original digit through your chosen table's arrow, then enter its replacement on the right. For example, 2→1 means enter 1 in a hole whose original digit was 2. Use the same table for the remaining holes.
(4) Fill four holes and press SUBMIT. The judge checks all sixteen cells; success shows the score and one opened row, column or box.
Reusing a table lets others connect opened groups. HUNT is an attack that scores by recovering another team’s secret answer. A uniquely determined solution can be HUNTed. A fresh table is prepared next time too.`
        };
      }
    }
  ],
  "rotor-encrypt": [0, 1, 2].map((rung) => ({ id: `rotor-encrypt/${rung + 1}`, text: (ctx) => {
    if (ctx.task.kind !== "rotor-encrypt") throw new Error("Rotor hint on another task");
    return rotorGuide(ctx.task, rung);
  } })),
  "rsa-encrypt": [0, 1, 2].map((rung) => ({ id: `rsa-encrypt/${rung + 1}`, text: (ctx) => {
    if (ctx.task.kind !== "rsa-encrypt") throw new Error("RSA hint on another task");
    return rsaGuide(ctx.task, rung);
  } })),
  "caesar-shift": [
    {
      id: "caesar-shift/1",
      text: (ctx) => ctx.task.kind === "caesar-shift" && ctx.task.rung === "vigenere" ? vigenereGuide(ctx.task, 0) : {
        ja: "目的：元の記号の列（平文）を、別の列（暗号文）へ変えます。記号を輪に並べ、全部を同じ数だけ先へずらすシーザー暗号です。ずらす数が秘密の『鍵』。最後の次は先頭に戻ります。\n同じ数だけ逆へ戻せば平文に戻ります。方式は公開され、秘密は鍵だけです。元と後の記号を1組知られると、その間を何個進むか数えて鍵を求められます。\nまずこの1題の3段だけ読み、計算して提出します。",
        en: "Goal: change the original row (plaintext) into an encrypted row (ciphertext). Caesar encryption arranges symbols in a circle and shifts every symbol forward by the same number: the secret key. After the last symbol, wrap to the first.\nShifting back by that key recovers the plaintext. The method is public; only the key is secret. One known original/encrypted pair reveals the shift by counting steps.\nRead this Order's three rungs, calculate and submit before moving to another Order."
      }
    },
    {
      id: "caesar-shift/2",
      text: (ctx) => ctx.task.kind === "caesar-shift" && ctx.task.rung === "vigenere" ? vigenereGuide(ctx.task, 1) : {
        ja: "式：記号の並び順に0から番号をつけます。サイコロの面1〜6なら、計算用の番号は0〜5です。\n暗号の番号 = (元の番号 + 鍵) を記号の種類数で割った余り。この『割った余り』を mod と書きます。鍵も0〜種類数−1なので、足した数が種類数以上なら種類数を1回引けば足ります。\n一桁の例：5種類・鍵3・元の番号4,1なら、4+3=7→7−5=2、1+3=4。答えの番号は2,4です。本番は次の段の種類数と鍵を使います。",
        en: "Formula: number symbols from 0 in their displayed order. Die faces 1–6 have calculation values 0–5.\nEncrypted value = (original value + key), taking the remainder after dividing by the number of symbols. We write remainder as mod. The key is also between 0 and symbol-count−1, so subtracting the count once suffices whenever the sum reaches it.\nOne-digit example: 5 symbols, key 3, originals 4,1. 4+3=7→7−5=2; 1+3=4. The answer is 2,4. For your Order use the count and key in the next rung."
      }
    },
    {
      id: "caesar-shift/3",
      text: (ctx) => {
        if (ctx.task.kind !== "caesar-shift") throw new Error("caesar-shift/3 rendered against a non-caesar Order");
        if (ctx.task.rung === "vigenere") return vigenereGuide(ctx.task, 2);
        const n = ctx.task.symbols.length;
        const key = ctx.task.myKey;
        const values2 = ctx.task.plaintext;
        const jaLines = values2.map((v, i) => `${i + 1} 番目: ${v} + ${key} = ？`).join("\n");
        const enLines = values2.map((v, i) => `Position ${i + 1}: ${v} + ${key} = ?`).join("\n");
        const jaZero = key === 0 ? "\n鍵が 0 なので、足しても番号は変わりません。それでも正しい答えです。" : "";
        const enZero = key === 0 ? "\nYour key is 0, so adding it changes nothing. That is still the correct answer." : "";
        return {
          ja: `選んだこの1題を提出してから、次のお題のヒントへ進みます。
自分の値：${n} 種類（番号0〜${n - 1}）・鍵 ${key}・平文の番号 ${values2.join(", ")}。画面の「記号の並び順」の下の数と対応します。
① 左から鍵を足す：
${jaLines}
② ${n} 以上の結果から ${n} を引く。${jaZero}
③ できた ${values2.length} 個の番号を空白区切りで「暗号にした列」へ入力し、CIPHER。受理されて得点が増えれば完了です。`,
          en: `Submit this selected Order before opening hints for the next one.
Your values: ${n} symbols (0–${n - 1}), key ${key}, plaintext ${values2.join(", ")}, matching the numbers under "the symbols, in order".
(1) Add the key, left to right:
${enLines}
(2) Subtract ${n} from results of ${n} or more.${enZero}
(3) Enter the ${values2.length} numbers separated by spaces in "your encrypted row" and press CIPHER. Acceptance and a score increase confirm completion.`
        };
      }
    }
  ]
};
function hintsFor(kind) {
  return HINT_LADDER[kind];
}
function hintCostAt(costs, level) {
  if (!Number.isInteger(level) || level < 0) return void 0;
  return costs[level];
}

// battles/crypto-battle/game/src/mpc.ts
var MPC_PARTY_COUNT = 3;
var MPC_TEAM_PARTY_INDEX = 0;
function derivePartyInput(seed, orderId, index, p) {
  return deriveBigInt(seed, `mpc-input:${orderId}`, index, p);
}
function deriveMask(seed, orderId, from, to, p) {
  return deriveBigInt(seed, `mpc-mask:${orderId}:${from}->${to}`, 0, p);
}
function otherParties(self) {
  return Array.from({ length: MPC_PARTY_COUNT }, (_unused, i) => i).filter((i) => i !== self);
}
function deriveMpcPrivateInputs(seed, orderId, p) {
  const others = otherParties(MPC_TEAM_PARTY_INDEX);
  return {
    myInput: derivePartyInput(seed, orderId, MPC_TEAM_PARTY_INDEX, p),
    incomingMasks: others.map((from) => deriveMask(seed, orderId, from, MPC_TEAM_PARTY_INDEX, p)),
    outgoingMasks: others.map((to) => deriveMask(seed, orderId, MPC_TEAM_PARTY_INDEX, to, p))
  };
}
function computePartial(inputs, p) {
  const received = inputs.incomingMasks.reduce((acc, m) => add(acc, m, p), 0n);
  const sent = inputs.outgoingMasks.reduce((acc, m) => add(acc, m, p), 0n);
  return sub(add(inputs.myInput, received, p), sent, p);
}
function expectedMpcPartial(seed, orderId, p) {
  return computePartial(deriveMpcPrivateInputs(seed, orderId, p), p);
}
function allPartials(seed, orderId, p) {
  return Array.from({ length: MPC_PARTY_COUNT }, (_unused, self) => {
    const others = otherParties(self);
    return computePartial(
      {
        myInput: derivePartyInput(seed, orderId, self, p),
        incomingMasks: others.map((from) => deriveMask(seed, orderId, from, self, p)),
        outgoingMasks: others.map((to) => deriveMask(seed, orderId, self, to, p))
      },
      p
    );
  });
}
function sumInField(values2, p) {
  return values2.reduce((acc, v) => add(acc, v, p), mod(0n, p));
}

// battles/crypto-battle/game/src/methods.ts
var SUBMISSION_METHODS = {
  anamorphic: { method: "anamorphic", publishesRawSecretMaterial: false },
  stark: { method: "stark", publishesRawSecretMaterial: false },
  io: { method: "io", publishesRawSecretMaterial: false },
  evolution: { method: "evolution", publishesRawSecretMaterial: false },
  snark: { method: "snark", publishesRawSecretMaterial: false },
  ec: { method: "ec", publishesRawSecretMaterial: false },
  duel: { method: "duel", publishesRawSecretMaterial: true },
  item: { method: "item", publishesRawSecretMaterial: false },
  leak: { method: "leak", publishesRawSecretMaterial: true },
  prove: { method: "prove", publishesRawSecretMaterial: false },
  // [Phase 2] An FHE submission publishes a ciphertext under a key only the
  // judge holds — see fhe.ts on why that hides its plaintext outright.
  fhe: { method: "fhe", publishesRawSecretMaterial: false },
  // [Phase 3] An MPC submission publishes a masked partial, which is consistent
  // with every possible input — see mpc.ts.
  mpc: { method: "mpc", publishesRawSecretMaterial: false },
  // [Issue #659] A ladder answer goes to the judge and no further: the judge
  // already holds the key, so it can check the ciphertext without anything
  // being published. It is LEAK on the same Order that publishes the
  // (plaintext, ciphertext) pair -- which is the entire lesson of the rung.
  cipher: { method: "cipher", publishesRawSecretMaterial: false }
};
var METHODS_BY_TASK = {
  "ec-add": ["ec"],
  "anamorphic-rejection": ["anamorphic"],
  "stark-trace": ["stark"],
  "io-equivalence": ["io"],
  "snark-constraints": ["snark"],
  "rsa-decrypt": ["evolution"],
  "enigma-encrypt": ["evolution"],
  "ecdsa-sign": ["evolution"],
  "rotor-encrypt": ["leak", "cipher"],
  "rsa-encrypt": ["leak", "cipher"],
  "rps-duel": ["duel"],
  "reveal-share": ["leak", "prove"],
  "homomorphic-sum": ["fhe"],
  "masked-total": ["mpc"],
  // [Issue #709] The ZK sudoku Order is PROVE stated as its own job. It took
  // over the slot the PROVE-only share Order used to hold, so a team meets the
  // relabelling once per rotation rather than when a privacy roll says so.
  "zk-sudoku": ["prove"],
  // [Issue #659] The ladder Order is the second one with a genuine method
  // choice, and it is a sharper one than the share Order's. LEAK is instant and
  // publishes the pair that recovers your key; CIPHER is the hand calculation
  // and publishes nothing. On the bottom rung, one pair is the whole key.
  "ssm-decrypt": ["item"],
  "caesar-shift": ["leak", "cipher"]
};
function methodCanPerformTask(method, task) {
  return METHODS_BY_TASK[task].includes(method);
}
function methodSatisfiesConstraint(method, constraint) {
  if (constraint === "none") return true;
  if (constraint === "must-disclose") return SUBMISSION_METHODS[method].publishesRawSecretMaterial;
  return !SUBMISSION_METHODS[method].publishesRawSecretMaterial;
}
function allowedMethodsFor(task, constraint) {
  return METHODS_BY_TASK[task].filter((method) => methodSatisfiesConstraint(method, constraint));
}

// battles/crypto-battle/game/src/reducer.ts
var DEFAULT_CONFIG = {
  prime: HAND_PRIME.toString(),
  threshold: 3,
  shareCount: 5,
  matchDurationMs: 90 * 6e4,
  phaseBoundaries: {
    buildToPressureMs: 30 * 6e4,
    pressureToEndgameMs: 60 * 6e4
  },
  // [Issue #659] Orders arrive every 5 minutes and expire in 5, so a team is
  // always working on the batch in front of it — there is no stockpiling and no
  // taking ahead. That single rule is what keeps LEAK from paying: with a
  // backlog to draw on, leaking an Order frees five minutes that convert into
  // another PROVE, so leaking always beat proving no matter how the points were
  // set. It also gives a fast team's spare capacity nowhere to go but HUNT,
  // which is what finally makes hunting worth its five minutes.
  contractIntervalMs: 5 * 6e4,
  contractsPerIssue: 6,
  // [Issue #695] The batch after the ONE-Order opening comes in a minute, not
  // five: clearing that single Order and then watching an empty belt for a full
  // interval is what the live run reported as 「次のオーダーがこない」.
  onboardingFollowUpMs: 6e4,
  // [Issue #696] At or below `threshold` (3) -- see the field's doc comment.
  maxHuntAttemptsPerTarget: 3,
  contractTtlMs: 5 * 6e4,
  rushContractTtlMs: 2.5 * 6e4,
  rotateCooldownMs: 3 * 6e4,
  scores: {
    // [Issue #659] 失効 -15 < LEAK して狩られる -2 < LEAK 無事 +10 < PROVE +30
    contract: 30,
    duelWin: 30,
    duelDraw: 10,
    contractLeak: 10,
    expiredOrder: -15,
    rushContract: 45,
    huntBonus: 25,
    huntPenalty: 12,
    // [Issue #696] A wrong HUNT costs the attacker. Below `huntBonus` (25) so a
    // team that interpolates correctly still profits after an earlier miss, and
    // above zero so scanning the (now small) field is never free.
    wrongHunt: 8,
    // [Issue #701, #709] What a wrong grid costs. Below `huntBonus` so a team
    // that slips once and then relabels correctly still comes out ahead; above
    // zero so the judge is not a free sudoku checker.
    wrongProve: 6,
    // [Issue #659 §9] Escalating, and bounded by the ordering above: buying all
    // three costs 14, so an Order computed after every hint still pays 16 —
    // above LEAK's 10. Hints that could drag a solved Order below what leaking
    // it would have paid would quietly restore "LEAK is always right", which is
    // the failure the whole scoring model exists to remove.
    hintCosts: [2, 4, 8]
  }
};
function mergeConfig(config) {
  return {
    ...DEFAULT_CONFIG,
    ...config,
    phaseBoundaries: { ...DEFAULT_CONFIG.phaseBoundaries, ...config?.phaseBoundaries },
    scores: { ...DEFAULT_CONFIG.scores, ...config?.scores }
  };
}
function fieldConfigOf(config) {
  return { prime: BigInt(config.prime), threshold: config.threshold, shareCount: config.shareCount };
}
var LOCAL_PLAY_SEED_PREFIX = "local-play-not-secret:";
function resolveMatchSeed(ctx) {
  return ctx.matchSecret ?? `${LOCAL_PLAY_SEED_PREFIX}${ctx.eventId}`;
}
var STREAMING_ORDER_CONFIG = {
  proofProtocol: "schnorr-v1",
  ecOrders: true,
  ioOrders: true,
  starkOrders: true,
  anamorphicOrders: true,
  snarkOrders: true,
  evolutionOrders: true,
  ...pacingConfig(MATCH_PACING),
  contractsPerIssue: 1,
  maxOpenOrdersPerTeam: 3
};
function initialState(ctx, config) {
  const mergedConfig = mergeConfig(config);
  const fieldConfig = fieldConfigOf(mergedConfig);
  const teams = {};
  const publicPuzzles = {};
  const seed = resolveMatchSeed(ctx);
  const scoreSteal = initialSteal(ctx);
  for (const teamId of ctx.teamIds) {
    const { secret, shares } = deriveTeamGeneration(seed, teamId, 1, fieldConfig);
    teams[teamId] = {
      teamId,
      // [Issue #3172] Captured at materialisation: the only hook that receives
      // `ctx` is this one, so a rename after the match starts keeps the old
      // name. Absent when the platform could not resolve one, and the
      // projection falls back to the id.
      ...ctx.teamNames?.[teamId] ? { teamName: ctx.teamNames[teamId] } : {},
      score: 0,
      generation: 1,
      secret: secret.toString(),
      shares: shares.map((s) => ({ index: s.index, value: s.value.toString() })),
      lastRotateAtMs: void 0,
      issuedOrderCount: 0,
      completedContractIds: [],
      huntedGenerations: [],
      cipherHuntedGenerations: {},
      sudokuHuntedGenerations: []
    };
    publicPuzzles[teamId] = deriveSudokuPuzzle(seed, teamId, 1);
  }
  return withMatchDuration({
    ...scoreSteal ? { scoreSteal } : {},
    config: mergedConfig,
    seed,
    // [Issue #677] A deployed match waits to be started -- see `Phase`.
    phase: "waiting",
    readyTeamIds: [],
    endgameBooster: { status: "pending" },
    endgameLightning: { status: "pending" },
    nowMs: void 0,
    startedAtMs: void 0,
    nextContractAtMs: void 0,
    contracts: [],
    publicLedger: [],
    teams,
    publicPuzzles,
    successfulHunts: [],
    huntAttempts: {},
    huntLog: []
  }, ctx.matchDurationMs);
}
function computePhase(elapsedMs, config) {
  if (elapsedMs >= config.matchDurationMs) return "ended";
  if (elapsedMs >= config.phaseBoundaries.pressureToEndgameMs) return "endgame";
  if (elapsedMs >= config.phaseBoundaries.buildToPressureMs) return "pressure";
  return "build";
}
function buildOrderTask(plan, seed, contractId2, prime, teamId, generation) {
  switch (plan.taskKind) {
    case "ssm-decrypt":
      throw new Error("Score item is issued through its deployment-bound path");
    case "anamorphic-rejection": {
      let counter = 0, index = 0, bytes = Buffer.alloc(0);
      const task = anamorphicTask(() => {
        if (index === bytes.length) {
          bytes = (0, import_node_crypto3.createHmac)("sha256", seed).update(JSON.stringify(["anamorphic-v1", contractId2, counter++])).digest();
          index = 0;
        }
        return bytes[index++];
      });
      const exercises = ["encrypt", "decrypt", "probability"];
      return { ...task, exercise: exercises[(0, import_node_crypto3.createHmac)("sha256", seed).update(`anamorphic-exercise:${contractId2}`).digest()[0] % 3] };
    }
    case "stark-trace":
      return starkTask([...(0, import_node_crypto3.createHmac)("sha256", seed).update(`stark:${contractId2}`).digest()]);
    case "io-equivalence":
      return ioTask([...(0, import_node_crypto3.createHmac)("sha256", seed).update(`io:${contractId2}`).digest()]);
    case "rsa-decrypt":
    case "enigma-encrypt":
    case "ecdsa-sign":
      return evolutionTask(plan.taskKind, [...(0, import_node_crypto3.createHmac)("sha256", seed).update(`evolution:${contractId2}`).digest()]);
    case "snark-constraints":
      return constraintTask([...(0, import_node_crypto3.createHmac)("sha256", seed).update(`snark:${contractId2}`).digest()]);
    case "ec-add": {
      const bytes = (0, import_node_crypto3.createHmac)("sha256", seed).update(`ec:${contractId2}`).digest();
      return { kind: "ec-add", left: CURVE_POINTS[bytes[0] % CURVE_POINTS.length], right: CURVE_POINTS[bytes[1] % CURVE_POINTS.length] };
    }
    case "rotor-encrypt":
      return { kind: "rotor-encrypt", generation, plaintext: deriveRotorPlaintext(seed, contractId2) };
    case "rsa-encrypt": {
      const { n, e } = deriveRsaKey(seed, teamId, generation);
      return { kind: "rsa-encrypt", n, e, plaintext: deriveRsaPlaintext(seed, contractId2) };
    }
    case "reveal-share":
      return { kind: "reveal-share", shareIndices: plan.requestedShareIndices };
    case "homomorphic-sum":
      return {
        kind: "homomorphic-sum",
        inputs: deriveFheOrderInputs(seed, contractId2, prime).map((c) => ({
          r: c.r.toString(),
          y: c.y.toString()
        }))
      };
    case "masked-total":
      return { kind: "masked-total", partyCount: MPC_PARTY_COUNT };
    case "caesar-shift": {
      const rung = plan.rung ?? "caesar";
      return { kind: "caesar-shift", rung, plaintext: derivePlaintext(seed, contractId2, rung), ...plan.keyPosition === void 0 ? {} : { keyPosition: plan.keyPosition } };
    }
    case "zk-sudoku":
      return { kind: "zk-sudoku" };
    default: {
      const exhaustive = plan.taskKind;
      throw new Error(`buildOrderTask: unknown task kind ${JSON.stringify(exhaustive)}`);
    }
  }
}
function needsMigration(contract) {
  const persisted = contract;
  return persisted.task === void 0 || persisted.allowedMethods === void 0 || persisted.leakPoints === void 0;
}
function migrateContract(contract) {
  if (!needsMigration(contract)) return contract;
  const persisted = contract;
  const privacyConstraint = persisted.privacyConstraint ?? "none";
  const task = persisted.task ?? {
    kind: "reveal-share",
    shareIndices: persisted.requestedShareIndices ?? []
  };
  return {
    ...contract,
    task,
    privacyConstraint,
    allowedMethods: persisted.allowedMethods ?? allowedMethodsFor(task.kind, privacyConstraint),
    // [Issue #659] Orders written before LEAK and PROVE paid differently carry
    // no `leakPoints`. Without this backfill, leaking such an Order adds
    // `undefined` to the score and the team's total becomes NaN — a silent,
    // unrecoverable corruption of a live match rather than a visible failure.
    leakPoints: persisted.leakPoints ?? DEFAULT_CONFIG.scores.contractLeak
  };
}
function needsConfigMigration(config) {
  return config.contractsPerIssue === void 0 || config.scores?.expiredOrder === void 0 || config.scores?.contractLeak === void 0 || // [Issue #659 §9] Same class as the two above, one slice later. A row
  // written before hints existed has no price list, and `hintCostAt` reads
  // `.length`/`[level]` off it -- so without this backfill the first HINT in
  // an upgraded match throws inside `validateOp` instead of being refused.
  config.scores?.hintCosts === void 0 || // [Issue #695] Undefined makes `nextContractAtMs += undefined` produce NaN
  // on the opening batch, and `nextContractAtMs <= eventNowMs` is false for
  // NaN forever after -- the belt would stop issuing for the rest of the
  // match, which is the same silent wind-down `contractsPerIssue` describes.
  config.onboardingFollowUpMs === void 0 || // [Issue #696] Undefined makes `spent >= undefined` false for every value,
  // so the budget never binds and a wrong HUNT is free again -- which is
  // exactly the hole the cap exists to close. Fail towards the cap, not past
  // it.
  config.maxHuntAttemptsPerTarget === void 0 || config.scores?.wrongHunt === void 0 || // [Issue #709] `projectForTeam` exposes `wrongProveCost` unconditionally,
  // and the Portal's projection guard requires it to be a number -- so a row
  // written before the sudoku PROVE existed would project `undefined` and
  // the whole Battle surface would read as unavailable for that match.
  config.scores?.duelWin === void 0 || config.scores?.duelDraw === void 0 || config.scores?.wrongProve === void 0;
}
function migrateTeams(teams, contracts) {
  const next = {};
  for (const [teamId, team] of Object.entries(teams)) {
    next[teamId] = {
      ...team,
      completedContractIds: compactCompletedContractIds(teamId, team.completedContractIds),
      cipherHuntedGenerations: team.cipherHuntedGenerations ?? {},
      // [Issue #709] Same class: a row written before the sudoku HUNT existed
      // has had no solution recovered, because there was none to recover.
      sudokuHuntedGenerations: team.sudokuHuntedGenerations ?? [],
      // [Issue #659] An older row counted issued Orders by the length of the
      // Order list, so the list IS the count for that row -- but read the
      // highest sequence rather than the length, because a delayed tick could
      // already have skipped a slot and left the two disagreeing. Getting this
      // wrong would re-issue an id the match has already used.
      issuedOrderCount: team.issuedOrderCount ?? highestSequenceFor(contracts, teamId) + 1
    };
  }
  return next;
}
function highestSequenceFor(contracts, teamId) {
  let highest = -1;
  for (const c of contracts) {
    if (c.teamId !== teamId) continue;
    const at = c.id.lastIndexOf("-c");
    const sequence = at < 0 ? Number.NaN : Number(c.id.slice(at + 2));
    if (Number.isInteger(sequence) && sequence > highest) highest = sequence;
  }
  return highest;
}
function needsTeamMigration(teams) {
  return Object.values(teams).some(
    (team) => compactCompletedContractIds(team.teamId, team.completedContractIds) !== team.completedContractIds || !team.cipherHuntedGenerations || team.issuedOrderCount === void 0 || team.sudokuHuntedGenerations === void 0
  );
}
function migratePublicPuzzles(state) {
  if (state.publicPuzzles !== void 0) return state.publicPuzzles;
  const puzzles = {};
  for (const team of Object.values(state.teams)) {
    puzzles[team.teamId] = deriveSudokuPuzzle(state.seed, team.teamId, team.generation);
  }
  return puzzles;
}
var STATE_SCHEMA_VERSION = 24;
function migrateState(state, fromVersion) {
  if (fromVersion !== 1 && fromVersion !== 2 && fromVersion !== 3 && fromVersion !== 4 && fromVersion !== 5 && fromVersion !== 6 && fromVersion !== 7 && fromVersion !== 8 && fromVersion !== 9 && fromVersion !== 10 && fromVersion !== 11 && fromVersion !== 12 && fromVersion !== 13 && fromVersion !== 14 && fromVersion !== 15 && fromVersion !== 16 && fromVersion !== 17 && fromVersion !== 18 && fromVersion !== 19 && fromVersion !== 20 && fromVersion !== 21 && fromVersion !== 22 && fromVersion !== 23) {
    throw new Error(
      `reducer: migrateState cannot migrate from schema version ${fromVersion} (only v1, v2, v3, v4, v5, v6, v7, v8, v9, v10, v11, v12, v13, v14, v15, v16, v17, v18, v19, v20, v21, v22 and v23 -> v${STATE_SCHEMA_VERSION} are defined)`
    );
  }
  const v2 = fromVersion === 1 ? migrateStateV1(state, 1) : state;
  if (typeof v2 !== "object" || v2 === null) {
    throw new Error("reducer: migrateState received a non-object state");
  }
  const row2 = v2;
  if (typeof row2.seed !== "string" || !Array.isArray(row2.contracts) || typeof row2.teams !== "object" || row2.teams === null) {
    throw new Error("reducer: migrateState: v2 state is missing seed, contracts or teams");
  }
  const { publicCommitments: _legacyCommitments, ...rest } = row2;
  const exposure = fromVersion >= 3 || rest.phase === "ended" ? void 0 : unspentNonceExposure(rest);
  if (exposure) {
    throw new Error(
      `reducer: migrateState: team "${exposure.teamId}" generation ${exposure.generation} carries an unspent nonce-reuse HUNT from the retired Schnorr PROVE; finish or reset this match before upgrading`
    );
  }
  const lifted = withMigratedContracts(rest);
  return settleLightning({
    ...lifted,
    ...compactRecordedHunts(lifted),
    publicLedger: lifted.publicLedger.map((a) => encodeArtifact(decodeArtifact(a, lifted.teams), lifted.teams)),
    huntAttempts: packHuntAttempts({ ...lifted, huntAttempts: fromVersion >= 4 ? validateStoredHuntAttempts(lifted) : compactHuntAttempts(lifted) }),
    contracts: lifted.contracts.map((contract) => {
      const { proveCommitment: _c, proveChallenge: _e, ...kept } = contract;
      if (kept.schnorr) {
        const missed = kept.schnorr.used === true && (kept.schnorr.outcome === "miss" || kept.schnorr.outcome === void 0 && kept.status === "open");
        const terminal = missed && kept.status === "open" && kept.allowedMethods.length === 1 && kept.allowedMethods[0] === "prove";
        return {
          ...kept,
          answerAttempted: true,
          ...missed ? { schnorr: { ...kept.schnorr, outcome: "miss" } } : {},
          ...terminal ? { status: "completed", resolution: "prove" } : {}
        };
      }
      return kept;
    })
  });
}
function unspentNonceExposure(state) {
  const teamIds = Object.keys(state.teams);
  for (const team of Object.values(state.teams)) {
    const commitments = /* @__PURE__ */ new Set();
    let reused = false;
    for (const stored of state.publicLedger) {
      const artifact = artifactFields(stored);
      if (artifact.k !== "proof" || storedTeamId(artifact, state.teams) !== team.teamId || artifact.g !== team.generation) continue;
      if (commitments.has(artifact.o)) reused = true;
      commitments.add(artifact.o);
    }
    if (!reused) continue;
    const attackerLeft = teamIds.some(
      (attacker) => attacker !== team.teamId && !hasSuccessfulHunt(state, huntKey(attacker, team.teamId, team.generation))
    );
    if (attackerLeft) return { teamId: team.teamId, generation: team.generation };
  }
  return void 0;
}
function withMigratedContracts(persistedState) {
  const endgameBooster = storedBooster(persistedState);
  const endgameLightning = storedLightning(persistedState);
  const state = endgameBooster === persistedState.endgameBooster && endgameLightning === persistedState.endgameLightning ? persistedState : { ...persistedState, endgameBooster, endgameLightning };
  const config = needsConfigMigration(state.config) ? mergeConfig(state.config) : state.config;
  const teams = needsTeamMigration(state.teams) ? migrateTeams(state.teams, state.contracts) : state.teams;
  const huntAttempts = state.huntAttempts ?? {};
  const publicPuzzles = migratePublicPuzzles(state);
  const unchanged = config === state.config && teams === state.teams && huntAttempts === state.huntAttempts && publicPuzzles === state.publicPuzzles;
  if (!state.contracts.some(needsMigration)) {
    return unchanged ? state : { ...state, config, teams, huntAttempts, publicPuzzles };
  }
  return {
    ...state,
    config,
    teams,
    huntAttempts,
    publicPuzzles,
    contracts: state.contracts.map(migrateContract)
  };
}
function tick(persistedState, eventNowMs, timing) {
  if (eventNowMs < (persistedState.nowMs ?? eventNowMs)) return advance(persistedState, eventNowMs);
  return advance(withMatchDuration(withMigratedContracts(persistedState), timing?.matchDurationMs), eventNowMs);
}
function advance(persistedState, eventNowMs) {
  let state = withMigratedContracts(persistedState);
  if (state.nowMs !== void 0 && eventNowMs < state.nowMs) return state;
  if (state.startedAtMs === void 0) return tickAtTime(state, eventNowMs);
  while (true) {
    const now = state.nowMs ?? state.startedAtMs;
    const matchEnd = state.startedAtMs + state.config.matchDurationMs;
    let at = eventNowMs;
    const arrival = state.nextContractAtMs ?? state.startedAtMs;
    if (arrival >= now && arrival < matchEnd) at = Math.min(at, arrival);
    for (const order of state.contracts) {
      if (order.status === "open" && order.expiresAtMs > now) at = Math.min(at, order.expiresAtMs);
    }
    const boundary = boosterStartAt(state);
    if ((state.endgameBooster?.status === "pending" || state.endgameLightning?.status === "pending") && boundary !== void 0 && boundary >= now && boundary < matchEnd) at = Math.min(at, boundary);
    state = tickEvent(state, at);
    if (at === eventNowMs) return state;
  }
}
function tickEvent(state, eventNowMs) {
  const advanced = tickAtTime(state, eventNowMs);
  const boundary = boosterStartAt(state);
  if (boundary !== void 0 && eventNowMs >= boundary && boundary < state.startedAtMs + state.config.matchDurationMs) {
    return settleLightning({
      ...advanced,
      endgameBooster: state.endgameBooster?.status === "pending" ? awardBooster(advanced) : state.endgameBooster,
      endgameLightning: state.endgameLightning?.status === "pending" ? awardLightning(advanced) : state.endgameLightning
    });
  }
  return settleLightning(advanced);
}
function tickAtTime(persistedState, eventNowMs) {
  let state = expireRps(withMigratedContracts(persistedState), eventNowMs);
  if (state.startedAtMs === void 0) {
    return { ...state, phase: "waiting", nowMs: eventNowMs };
  }
  const startedAtMs = state.startedAtMs;
  const elapsedMs = eventNowMs - startedAtMs;
  const phase = computePhase(elapsedMs, state.config);
  const matchEndAtMs = startedAtMs + state.config.matchDurationMs;
  const newlyExpired = [];
  const contracts = state.contracts.map((c) => {
    if (c.status !== "open" || c.expiresAtMs > eventNowMs) return c;
    newlyExpired.push(c.teamId);
    return { ...c, status: "expired", expiryCause: "deadline" };
  });
  const issuedCountByTeam = new Map(
    Object.entries(state.teams).map(([teamId, team]) => [teamId, team.issuedOrderCount])
  );
  const duelCountByTeam = new Map(Object.entries(state.teams).map(([id, team]) => [id, team.issuedDuelCount ?? 0]));
  const issued = [];
  const openCountByTeam = /* @__PURE__ */ new Map();
  for (const contract of contracts) {
    if (contract.status === "open") openCountByTeam.set(contract.teamId, (openCountByTeam.get(contract.teamId) ?? 0) + 1);
  }
  const fieldConfig = fieldConfigOf(state.config);
  let nextContractAtMs = state.nextContractAtMs ?? startedAtMs;
  while (nextContractAtMs <= eventNowMs && nextContractAtMs < matchEndAtMs) {
    const teamIds = Object.keys(state.teams);
    const isOpeningBatch = teamIds.length > 0 && teamIds.every((id) => (issuedCountByTeam.get(id) ?? 0) === 0);
    const hasRoom = (teamId) => state.config.maxOpenOrdersPerTeam === void 0 || (openCountByTeam.get(teamId) ?? 0) < state.config.maxOpenOrdersPerTeam;
    const batchSizes = new Map(teamIds.map((id) => [id, (issuedCountByTeam.get(id) ?? 0) === 0 ? 1 : state.config.contractsPerIssue]));
    for (let inBatch = 0; inBatch < Math.max(0, ...batchSizes.values()); inBatch += 1) {
      const roomAtArrival = new Map(teamIds.map((id) => [id, hasRoom(id)]));
      for (const teamId of teamIds) {
        if (inBatch >= batchSizes.get(teamId)) continue;
        const sequenceIndex = issuedCountByTeam.get(teamId) ?? 0;
        const pairs = !isOpeningBatch && sequenceIndex % 6 === 0 ? pairTeams(teamIds, Math.floor(sequenceIndex / 6) - 1) : [];
        const pair2 = pairs.find((pair3) => pair3.includes(teamId));
        const opponentTeamId = pair2?.find((id) => id !== teamId);
        if (!roomAtArrival.get(teamId) || !hasRoom(teamId) || opponentTeamId !== void 0 && !roomAtArrival.get(opponentTeamId)) {
          issuedCountByTeam.set(teamId, sequenceIndex + 1);
          if (opponentTeamId !== void 0) duelCountByTeam.set(teamId, (duelCountByTeam.get(teamId) ?? 0) + 1);
          continue;
        }
        if (opponentTeamId !== void 0) {
          const duelId = `${nextContractAtMs}:${sequenceIndex}:${pairs.indexOf(pair2)}`;
          const expiresAtMs2 = Math.min(nextContractAtMs + state.config.contractTtlMs, matchEndAtMs);
          issued.push({
            id: `${teamId}-c${sequenceIndex}`,
            teamId,
            kind: "standard",
            points: state.config.scores.duelWin,
            leakPoints: 0,
            task: { kind: "rps-duel", duelId, opponentTeamId },
            issuedAtMs: nextContractAtMs,
            expiresAtMs: expiresAtMs2,
            status: "open",
            privacyConstraint: "none",
            allowedMethods: ["duel"]
          });
          openCountByTeam.set(teamId, (openCountByTeam.get(teamId) ?? 0) + 1);
          issuedCountByTeam.set(teamId, sequenceIndex + 1);
          duelCountByTeam.set(teamId, (duelCountByTeam.get(teamId) ?? 0) + 1);
          continue;
        }
        let plan = deriveContractPlan(state.seed, teamId, sequenceIndex - (duelCountByTeam.get(teamId) ?? 0), fieldConfig, { elapsedMs: nextContractAtMs - startedAtMs, buildToPressureMs: state.config.phaseBoundaries.buildToPressureMs, pressureToEndgameMs: state.config.phaseBoundaries.pressureToEndgameMs });
        if (state.config.anamorphicOrders && sequenceIndex % 29 === 28) plan = { ...plan, taskKind: "anamorphic-rejection", privacyConstraint: "no-raw-disclosure", requestedShareIndices: [] };
        if (state.config.starkOrders && sequenceIndex % 23 === 22) plan = { ...plan, taskKind: "stark-trace", privacyConstraint: "no-raw-disclosure", requestedShareIndices: [] };
        if (state.config.ioOrders && sequenceIndex % 19 === 18) plan = { ...plan, taskKind: "io-equivalence", privacyConstraint: "no-raw-disclosure", requestedShareIndices: [] };
        if (state.config.ecOrders && sequenceIndex % 13 === 12) plan = { ...plan, taskKind: "ec-add", privacyConstraint: "no-raw-disclosure", requestedShareIndices: [] };
        if (state.config.snarkOrders && sequenceIndex % 17 === 16) plan = { ...plan, taskKind: "snark-constraints", privacyConstraint: "no-raw-disclosure", requestedShareIndices: [] };
        if (state.config.evolutionOrders) plan = curriculumPlan(state.seed, sequenceIndex - (duelCountByTeam.get(teamId) ?? 0), plan, fieldConfig.shareCount);
        const ttlMs = plan.kind === "rush" ? state.config.rushContractTtlMs : state.config.contractTtlMs;
        const expiresAtMs = Math.min(nextContractAtMs + ttlMs, matchEndAtMs);
        const contractId2 = `${teamId}-c${sequenceIndex}`;
        if (state.scoreSteal?.players[teamId]?.status === "waiting" && nextContractAtMs - startedAtMs >= 5 * 6e4 && !issued.some((c) => c.teamId === teamId && c.task.kind === "ssm-decrypt")) {
          issued.push({
            id: contractId2,
            teamId,
            kind: "standard",
            points: 0,
            leakPoints: 0,
            task: stealTask(state, teamId, contractId2),
            issuedAtMs: nextContractAtMs,
            expiresAtMs: Math.min(nextContractAtMs + state.config.contractTtlMs, matchEndAtMs),
            status: "open",
            privacyConstraint: "no-raw-disclosure",
            allowedMethods: ["item"]
          });
          openCountByTeam.set(teamId, (openCountByTeam.get(teamId) ?? 0) + 1);
          issuedCountByTeam.set(teamId, sequenceIndex + 1);
          continue;
        }
        const points = plan.kind === "rush" ? state.config.scores.rushContract : state.config.scores.contract;
        issued.push({
          id: contractId2,
          teamId,
          kind: plan.kind,
          points,
          // [Issue #659] LEAK pays the same on a rush Order as on a standard one:
          // rush pays more for the SPEED of computing it, and letting the system
          // answer is not faster work, it is no work.
          // [Issue #740] Except on a disclosure Order, where LEAK is the job the
          // client is paying for: it pays the Order's own rate (rush included),
          // so the only cost of answering it is the exposure, and letting it
          // lapse to stay hidden is never the better trade.
          leakPoints: plan.privacyConstraint === "must-disclose" ? points : state.config.scores.contractLeak,
          task: buildOrderTask(plan, state.seed, contractId2, fieldConfig.prime, teamId, state.teams[teamId].generation),
          issuedAtMs: nextContractAtMs,
          expiresAtMs,
          status: "open",
          answerAttempted: false,
          // [Issue #645] The Order states its rule, and the method list follows
          // from it and the task -- never the other way round, so a method added
          // in a later phase is offered on exactly the Orders it legitimately
          // satisfies, and never on one it cannot serve at all.
          privacyConstraint: plan.privacyConstraint,
          allowedMethods: allowedMethodsFor(plan.taskKind, plan.privacyConstraint)
        });
        openCountByTeam.set(teamId, (openCountByTeam.get(teamId) ?? 0) + 1);
        issuedCountByTeam.set(teamId, sequenceIndex + 1);
      }
    }
    const baseInterval = isOpeningBatch ? state.config.onboardingFollowUpMs : state.config.contractIntervalMs;
    const jitter = Math.min(baseInterval - 1, Math.max(0, Math.floor(state.config.orderArrivalJitterMs ?? 0)));
    const offset = jitter === 0 ? 0 : Number(deriveBigInt(state.seed, "order-arrival", nextContractAtMs - startedAtMs, BigInt(2 * jitter + 1))) - jitter;
    nextContractAtMs += baseInterval + offset;
  }
  if (state.scoreSteal) {
    const players = { ...state.scoreSteal.players };
    for (const order of issued) if (order.task.kind === "ssm-decrypt") players[order.teamId] = { ...players[order.teamId], status: "offered" };
    state = { ...state, scoreSteal: { ...state.scoreSteal, players } };
  }
  const charged = applyExpiryPenalties(state.teams, newlyExpired, state.config.scores.expiredOrder);
  const teams = {};
  for (const [teamId, team] of Object.entries(charged)) {
    const issued2 = issuedCountByTeam.get(teamId) ?? team.issuedOrderCount;
    teams[teamId] = { ...team, issuedOrderCount: issued2, issuedDuelCount: duelCountByTeam.get(teamId) ?? 0 };
  }
  return {
    ...state,
    phase,
    nowMs: eventNowMs,
    startedAtMs,
    nextContractAtMs,
    teams,
    contracts: pruneTerminalOrders(
      issued.length === 0 ? contracts : [...contracts, ...issued],
      eventNowMs,
      state.config
    )
  };
}
var TERMINAL_ORDER_RETENTION_BATCHES = 2;
function pruneTerminalOrders(contracts, eventNowMs, config) {
  const keepFrom = eventNowMs - config.contractIntervalMs * TERMINAL_ORDER_RETENTION_BATCHES;
  return contracts.filter((c) => c.status === "open" || c.issuedAtMs >= keepFrom);
}
function applyExpiryPenalties(teams, expiredTeamIds, penalty) {
  if (expiredTeamIds.length === 0) return { ...teams };
  const next = { ...teams };
  for (const teamId of expiredTeamIds) {
    const team = next[teamId];
    if (!team) continue;
    next[teamId] = { ...team, score: Math.max(0, team.score + penalty) };
  }
  return next;
}
function hintsRevealedOn(contract) {
  return contract.hintsRevealed ?? 0;
}
function parseStoredCiphertext(ciphertext) {
  if (typeof ciphertext !== "object" || ciphertext === null) return void 0;
  const r = parseCanonicalDecimal(ciphertext.r);
  const y = parseCanonicalDecimal(ciphertext.y);
  if (r === void 0 || y === void 0) return void 0;
  return { r, y };
}
function hasPermutationReuse(state, targetTeamId, generation) {
  return [...revealsByTag(state, targetTeamId, generation).values()].some((opened) => opened.length >= 2);
}
function revealsByTag(state, teamId, generation) {
  const byTag = /* @__PURE__ */ new Map();
  for (const stored of state.publicLedger) {
    const artifact = artifactFields(stored);
    if (artifact.k !== "sudoku-reveal") continue;
    if (storedTeamId(artifact, state.teams) !== teamId || artifact.g !== generation) continue;
    const bucket = byTag.get(artifact.tg) ?? [];
    bucket.push({ group: artifact.gr, cells: artifact.cl });
    byTag.set(artifact.tg, bucket);
  }
  return byTag;
}
function openedGroupsFor(state, teamId, generation, tag) {
  const any = /* @__PURE__ */ new Set();
  const underTag = /* @__PURE__ */ new Set();
  for (const [seen, reveals] of revealsByTag(state, teamId, generation)) {
    for (const reveal of reveals) {
      any.add(reveal.group);
      if (seen === tag) underTag.add(reveal.group);
    }
  }
  return { any, underTag };
}
function isSolutionRecoverable(state, targetTeamId, generation) {
  const puzzle = state.publicPuzzles?.[targetTeamId] ?? deriveSudokuPuzzle(state.seed, targetTeamId, generation);
  for (const opened of revealsByTag(state, targetTeamId, generation).values()) {
    if (opened.length < 2) continue;
    if (recoverableSolutions(puzzle, opened).length === 1) return true;
  }
  return false;
}
function usedPermutationsFor(state, teamId, generation) {
  const used = [];
  for (const stored of state.publicLedger) {
    const artifact = artifactFields(stored);
    if (artifact.k !== "sudoku-reveal") continue;
    if (storedTeamId(artifact, state.teams) !== teamId || artifact.g !== generation) continue;
    const pi = ALL_PERMUTATIONS.find(
      (candidate) => derivePermutationTag(state.seed, teamId, generation, candidate) === artifact.tg
    );
    if (pi && !used.some((seen) => samePermutation(seen, pi))) used.push(pi);
  }
  return used;
}
function validateOrderSubmission(state, teamId, contractId2, method) {
  const contract = state.contracts.find((c) => c.id === contractId2);
  if (!contract) return { ok: false, error: `contract "${contractId2}" not found` };
  if (contract.teamId !== teamId) {
    return { ok: false, error: `contract "${contractId2}" belongs to another team` };
  }
  if (contract.status !== "open") {
    return { ok: false, error: `contract "${contractId2}" is ${contract.status}, not open` };
  }
  if (!methodCanPerformTask(method, contract.task.kind)) {
    return {
      ok: false,
      error: `${method.toUpperCase()} cannot perform contract "${contractId2}"'s task (${contract.task.kind}); this Order is done with ${contract.allowedMethods.join(", ").toUpperCase()}`
    };
  }
  if (!contract.allowedMethods.includes(method)) {
    return {
      ok: false,
      error: `contract "${contractId2}" has privacy constraint "${contract.privacyConstraint}", which ${method.toUpperCase()} does not satisfy (allowed: ${contract.allowedMethods.join(", ").toUpperCase()})`
    };
  }
  return { ok: true };
}
function validateOp(persistedState, teamId, op) {
  const state = withMigratedContracts(persistedState);
  const team = state.teams[teamId];
  if (!team) return { ok: false, error: `unknown team "${teamId}"` };
  if (state.phase === "ended") {
    return { ok: false, error: "match has ended" };
  }
  if (op.kind === "ready" || op.kind === "start") {
    return state.startedAtMs === void 0 ? { ok: true } : { ok: false, error: "match already started" };
  }
  if (state.startedAtMs === void 0) {
    return { ok: false, error: "match has not started" };
  }
  switch (op.kind) {
    case "claim-steal":
    case "use-steal":
      return validateSteal(state, teamId, op);
    case "declare-lightning": {
      const contract = state.contracts.find((c) => c.id === op.contractId && c.teamId === teamId);
      const method = contract?.allowedMethods.find((m) => ["prove", "cipher", "fhe", "mpc", "ec", "io", "snark", "evolution", "stark", "anamorphic"].includes(m));
      if (!contract || !method) return { ok: false, error: "lightning requires your own calculation Order; duel outcomes do not qualify" };
      const gate = validateOrderSubmission(state, teamId, op.contractId, method);
      if (!gate.ok) return gate;
      return lightningEligible(state, contract) ? { ok: true } : { ok: false, error: "lightning is unavailable or this Order has a recorded answer attempt" };
    }
    case "hunt-rps":
      return validateRpsHunt(state, teamId, op);
    case "rps-commit":
    case "rps-open": {
      const gate = validateOrderSubmission(state, teamId, op.contractId, "duel");
      return gate.ok ? validateRps(state, teamId, op) : gate;
    }
    case "leak":
      return validateOrderSubmission(state, teamId, op.contractId, "leak");
    case "hunt": {
      if (state.nowMs === void 0) {
        return { ok: false, error: "match has not started yet (no tick() has run)" };
      }
      if (op.targetTeamId === teamId) {
        return { ok: false, error: "cannot hunt your own team" };
      }
      const target = state.teams[op.targetTeamId];
      if (!target) return { ok: false, error: `unknown target team "${op.targetTeamId}"` };
      if (op.generation !== target.generation) {
        return {
          ok: false,
          error: `target team is on generation ${target.generation}, not ${op.generation}`
        };
      }
      if (hasSuccessfulHunt(state, huntKey(teamId, op.targetTeamId, op.generation)) || hasRecordedHunt(state, teamId, op.targetTeamId, op.generation, "share")) {
        return { ok: false, error: "this generation was already hunted successfully by this team" };
      }
      const spent = huntCount(state, storedHuntKey(state, huntKey(teamId, op.targetTeamId, op.generation))) ?? 0;
      if (spent >= state.config.maxHuntAttemptsPerTarget) {
        return {
          ok: false,
          error: `no HUNT attempts left against this team's generation ${op.generation} (${state.config.maxHuntAttemptsPerTarget} used)`
        };
      }
      const recoveredSecret = parseCanonicalDecimal(op.recoveredSecret);
      if (recoveredSecret === void 0) {
        return { ok: false, error: "recoveredSecret must be a canonical, length-bounded decimal integer" };
      }
      if (recoveredSecret >= BigInt(state.config.prime)) {
        return {
          ok: false,
          error: "recoveredSecret must already be reduced -- take the remainder after dividing by the modulus"
        };
      }
      return { ok: true };
    }
    case "fhe": {
      const gate = validateOrderSubmission(state, teamId, op.contractId, "fhe");
      if (!gate.ok) return gate;
      const contract = state.contracts.find((c) => c.id === op.contractId);
      if (contract?.task.kind !== "homomorphic-sum") {
        return { ok: false, error: `contract "${op.contractId}" is not a homomorphic-sum order` };
      }
      const submitted = parseStoredCiphertext(op.ciphertext);
      if (!submitted) {
        return {
          ok: false,
          error: "ciphertext components must be canonical, length-bounded decimal integers"
        };
      }
      if (submitted.r >= BigInt(state.config.prime) || submitted.y >= BigInt(state.config.prime)) {
        return {
          ok: false,
          error: "ciphertext components must already be reduced -- take the remainder after dividing by the modulus"
        };
      }
      const prime = BigInt(state.config.prime);
      const expectedR = contract.task.inputs.reduce(
        (acc, input) => mod(acc + BigInt(input.r), prime),
        0n
      );
      if (mod(submitted.r, prime) !== expectedR) {
        return {
          ok: false,
          error: "submitted ciphertext's first component is not the sum of the Order's first components"
        };
      }
      if (decryptOrderSum(submitted, state.seed, op.contractId, prime) !== expectedFheSum(state.seed, op.contractId, prime)) {
        return { ok: false, error: "submitted ciphertext does not decrypt to the requested sum" };
      }
      return { ok: true };
    }
    case "mpc": {
      const gate = validateOrderSubmission(state, teamId, op.contractId, "mpc");
      if (!gate.ok) return gate;
      const contract = state.contracts.find((c) => c.id === op.contractId);
      if (contract?.task.kind !== "masked-total") {
        return { ok: false, error: `contract "${op.contractId}" is not a masked-total order` };
      }
      const submittedPartial = parseCanonicalDecimal(op.partial);
      if (submittedPartial === void 0) {
        return { ok: false, error: "partial must be a canonical, length-bounded decimal integer" };
      }
      if (submittedPartial >= BigInt(state.config.prime)) {
        return {
          ok: false,
          error: "partial must already be reduced -- take the remainder after dividing by the modulus"
        };
      }
      const prime = BigInt(state.config.prime);
      if (mod(submittedPartial, prime) !== expectedMpcPartial(state.seed, op.contractId, prime)) {
        return { ok: false, error: "submitted partial does not match this office's masked total" };
      }
      return { ok: true };
    }
    case "hunt-sudoku": {
      if (state.config.proofProtocol === "schnorr-v1") return { ok: false, error: "new matches use Schnorr; Sudoku recovery is a legacy method" };
      if (state.nowMs === void 0) {
        return { ok: false, error: "match has not started yet (no tick() has run)" };
      }
      if (op.targetTeamId === teamId) {
        return { ok: false, error: "cannot hunt your own team" };
      }
      const target = state.teams[op.targetTeamId];
      if (!target) return { ok: false, error: `unknown target team "${op.targetTeamId}"` };
      if (op.generation !== target.generation) {
        return {
          ok: false,
          error: `target team is on generation ${target.generation}, not ${op.generation}`
        };
      }
      if (hasSuccessfulHunt(state, sudokuHuntKey(teamId, op.targetTeamId, op.generation)) || hasRecordedHunt(state, teamId, op.targetTeamId, op.generation, "sudoku")) {
        return { ok: false, error: "this generation's solution was already recovered by this team" };
      }
      if (!hasPermutationReuse(state, op.targetTeamId, op.generation)) {
        return {
          ok: false,
          error: `team "${op.targetTeamId}" has not reused a relabelling in generation ${op.generation}`
        };
      }
      if (!isSolutionRecoverable(state, op.targetTeamId, op.generation)) {
        return {
          ok: false,
          error: `team "${op.targetTeamId}" reused a relabelling in generation ${op.generation}, but its opened groups do not yet pin one solution against its public puzzle`
        };
      }
      const spent = huntCount(state, storedHuntKey(state, sudokuHuntKey(teamId, op.targetTeamId, op.generation))) ?? 0;
      if (spent >= state.config.maxHuntAttemptsPerTarget) {
        return {
          ok: false,
          error: `no sudoku HUNT attempts left against this team's generation ${op.generation} (${state.config.maxHuntAttemptsPerTarget} used)`
        };
      }
      if (!isFullGridShape(op.solution)) {
        return { ok: false, error: "solution must be 16 cells, row-major, each 1..4" };
      }
      return { ok: true };
    }
    case "reveal-hint": {
      const contract = state.contracts.find((c) => c.id === op.contractId);
      if (!contract) return { ok: false, error: `contract "${op.contractId}" not found` };
      if (contract.teamId !== teamId) {
        return { ok: false, error: `contract "${op.contractId}" belongs to another team` };
      }
      if (contract.status !== "open") {
        return { ok: false, error: `contract "${op.contractId}" is ${contract.status}, not open` };
      }
      const level = hintsRevealedOn(contract);
      const ladder = hintsFor(contract.task.kind);
      if (level >= ladder.length) {
        return { ok: false, error: `contract "${op.contractId}" has no hints left` };
      }
      if (op.expectedCost !== void 0 && (!Number.isFinite(op.expectedCost) || op.expectedCost < 0 || op.expectedCost !== hintPrice(state, teamId, level))) {
        return { ok: false, error: "Hint penalty changed. Refresh and check the displayed penalty before opening." };
      }
      if (hintCostAt(state.config.scores.hintCosts, level) === void 0) {
        return { ok: false, error: `no configured price for hint level ${level}` };
      }
      return { ok: true };
    }
    case "rotate": {
      if (state.nowMs === void 0) {
        return { ok: false, error: "match has not started yet (no tick() has run)" };
      }
      if (team.lastRotateAtMs !== void 0) {
        const sinceLastRotateMs = state.nowMs - team.lastRotateAtMs;
        if (sinceLastRotateMs < state.config.rotateCooldownMs) {
          return {
            ok: false,
            error: `rotate is on cooldown for ${state.config.rotateCooldownMs - sinceLastRotateMs}ms more`
          };
        }
      }
      return { ok: true };
    }
    case "anamorphic": {
      const gate = validateOrderSubmission(state, teamId, op.contractId, "anamorphic");
      if (!gate.ok) return gate;
      const task = state.contracts.find((c) => c.id === op.contractId).task;
      if (task.kind !== "anamorphic-rejection") return { ok: false, error: "Wrong Order kind" };
      if (task.exercise) return parseAnamorphicAnswer(op.answer, task) ? { ok: true } : { ok: false, error: task.exercise === "probability" ? "Enter one ticket total (3–9)." : "Enter one answer (1–6)." };
      return parseAnamorphicAnswer(op.answer) ? { ok: true } : { ok: false, error: "Enter trial number (1–6), ordinary message (1–6) and accepted-ticket total (3–9), separated by spaces." };
    }
    case "stark": {
      const gate = validateOrderSubmission(state, teamId, op.contractId, "stark");
      if (!gate.ok) return gate;
      return parseStarkAnswer(op.answer) ? { ok: true } : { ok: false, error: "Enter four remainders (0–6), separated by spaces." };
    }
    case "io": {
      const gate = validateOrderSubmission(state, teamId, op.contractId, "io");
      if (!gate.ok) return gate;
      return parseIoAnswer(op.answer) ? { ok: true } : { ok: false, error: "Enter two outputs (0–4), equivalence (0/1), and shared outcome count (0–4), separated by spaces." };
    }
    case "evolution": {
      const gate = validateOrderSubmission(state, teamId, op.contractId, "evolution");
      if (!gate.ok) return gate;
      const order = state.contracts.find((c) => c.id === op.contractId);
      const expectedLength = order.task.kind === "ecdsa-sign" ? 2 : 1;
      const answer = parseEvolutionAnswer(op.answer);
      return answer?.length === expectedLength ? { ok: true } : { ok: false, error: `Enter ${expectedLength} space-separated digits.` };
    }
    case "snark": {
      const gate = validateOrderSubmission(state, teamId, op.contractId, "snark");
      if (!gate.ok) return gate;
      return parseResiduals(op.answer) ? { ok: true } : { ok: false, error: "Enter five remainders (0–6), separated by spaces." };
    }
    case "ec": {
      const gate = validateOrderSubmission(state, teamId, op.contractId, "ec");
      if (!gate.ok) return gate;
      return parsePoint(op.answer) !== void 0 ? { ok: true } : { ok: false, error: "Enter x space y (0–6), or O for infinity; the point must lie on the curve." };
    }
    case "schnorr-commit":
    case "schnorr-response": {
      const gate = validateOrderSubmission(state, teamId, op.contractId, "prove");
      if (!gate.ok) return gate;
      if (state.config.proofProtocol !== "schnorr-v1") return { ok: false, error: "this match uses the legacy Sudoku model" };
      const contract = state.contracts.find((c) => c.id === op.contractId);
      if (op.kind === "schnorr-commit") {
        if (contract.schnorr) return { ok: false, error: "commitment is already fixed; answer its challenge" };
        return group(op.a) && op.y === schnorrStatement(state.seed, teamId, contract.id) ? { ok: true } : { ok: false, error: "commitment must belong to the order-11 subgroup" };
      }
      if (!contract.schnorr || contract.schnorr.used) return { ok: false, error: "commit first; each challenge accepts one response" };
      return scalar(op.z) ? { ok: true } : { ok: false, error: "response must be an integer from 0 to 10" };
    }
    case "prove-sudoku": {
      if (state.config.proofProtocol === "schnorr-v1") return { ok: false, error: "this match requires the interactive Schnorr proof" };
      const gate = validateOrderSubmission(state, teamId, op.contractId, "prove");
      if (!gate.ok) return gate;
      if (!isFullGridShape(op.grid)) {
        return { ok: false, error: "grid must be 16 cells, row-major, each 1..4" };
      }
      const solution = deriveSudokuSolution(state.seed, teamId, team.generation);
      if (solution.every((v, i) => v === op.grid[i])) {
        return {
          ok: false,
          error: "that is your solution as it is -- relabel the digits before submitting, or the reveal publishes real cells"
        };
      }
      return { ok: true };
    }
    case "cipher": {
      const gate = validateOrderSubmission(state, teamId, op.contractId, "cipher");
      if (!gate.ok) return gate;
      const contract = state.contracts.find((c) => c.id === op.contractId);
      if (contract?.task.kind !== "caesar-shift" && contract?.task.kind !== "rsa-encrypt" && contract?.task.kind !== "rotor-encrypt") {
        return { ok: false, error: "contract is not a cipher-ladder Order" };
      }
      const answer = contract.task.kind === "rotor-encrypt" ? parseRotorAnswer(op.answer) : contract.task.kind === "rsa-encrypt" ? parseRsaAnswer(op.answer, contract.task.n) : parseAnswer(op.answer, contract.task.rung);
      if (answer === void 0) {
        return { ok: false, error: contract.task.kind === "rotor-encrypt" ? "enter exactly four integers from 0 to 3" : contract.task.kind === "rsa-encrypt" ? "enter one decimal integer from 0 up to n-1" : "answer must use this Order's symbols, or their values" };
      }
      const expected = contract.task.kind === "rotor-encrypt" ? rotorEncrypt(contract.task.plaintext, deriveRotorPositions(state.seed, teamId, team.generation)) : contract.task.kind === "rsa-encrypt" ? [rsaEncrypt(contract.task.plaintext, contract.task)] : expectedCipherAnswer(state, teamId, contract.task.rung, contract.id);
      if (answer.length !== expected.length) {
        return {
          ok: false,
          error: `answer has ${answer.length} symbols, the Order asks for ${expected.length}`
        };
      }
      if (contract.task.kind === "caesar-shift" && contract.task.rung !== "vigenere" && answer.some((value, position) => value !== expected[position])) {
        return { ok: false, error: "ciphertext does not match this Order" };
      }
      return { ok: true };
    }
    case "hunt-rotor": {
      if (state.nowMs === void 0) return { ok: false, error: "match has not started" };
      if (typeof op.targetTeamId !== "string" || op.targetTeamId === teamId || !Object.hasOwn(state.teams, op.targetTeamId)) return { ok: false, error: "choose another team" };
      const target = state.teams[op.targetTeamId];
      if (!Number.isSafeInteger(op.generation) || op.generation !== target.generation) return { ok: false, error: "select the current target generation" };
      if (hasRotorHunt(state, teamId, target.teamId, op.generation)) return { ok: false, error: "Rotor already hunted on this generation" };
      if (!decodeLedger(state.publicLedger, state.teams).some((a) => a.kind === "rotor-pair" && a.method === "leak" && a.teamId === target.teamId && a.generation === op.generation)) return { ok: false, error: "Rotor HUNT needs a public Rotor pair from this generation" };
      if (!rotorValue(op.a) || !rotorValue(op.b)) return { ok: false, error: "enter initial a and b as integers 0..3" };
      const spent = huntCount(state, storedHuntKey(state, huntKey(teamId, target.teamId, op.generation))) ?? 0;
      return spent < state.config.maxHuntAttemptsPerTarget ? { ok: true } : { ok: false, error: "no shared HUNT attempts left against this generation" };
    }
    case "hunt-rsa": {
      if (state.phase !== "endgame") return { ok: false, error: "RSA public keys are available during endgame" };
      if (typeof op.targetTeamId !== "string" || op.targetTeamId === teamId || !Object.hasOwn(state.teams, op.targetTeamId)) return { ok: false, error: "choose another team" };
      const target = state.teams[op.targetTeamId];
      if (!target || !Number.isSafeInteger(op.generation) || op.generation < 1 || op.generation !== target.generation) return { ok: false, error: "select the current target generation" };
      if (hasSuccessfulHunt(state, rsaHuntKey(state, teamId, target.teamId, target.generation)) || hasRecordedHunt(state, teamId, target.teamId, target.generation, "rsa")) return { ok: false, error: "RSA already hunted on this generation" };
      const { n } = deriveRsaKey(state.seed, target.teamId, target.generation);
      return rsaFactorsFit(n, op.p, op.q) ? { ok: true } : { ok: false, error: "enter two distinct prime factors whose product is the public n" };
    }
    case "hunt-cipher": {
      if (!isCipherRung(op.rung)) return { ok: false, error: "unknown cipher rung" };
      if (state.nowMs === void 0) {
        return { ok: false, error: "match has not started yet (no tick() has run)" };
      }
      if (op.targetTeamId === teamId) {
        return { ok: false, error: "cannot hunt your own team" };
      }
      const target = state.teams[op.targetTeamId];
      if (!target) return { ok: false, error: `unknown target team "${op.targetTeamId}"` };
      if (op.generation !== target.generation) {
        return {
          ok: false,
          error: `target team is on generation ${target.generation}, not ${op.generation}`
        };
      }
      if (hasSuccessfulHunt(state, cipherHuntKey(teamId, op.targetTeamId, op.generation, op.rung))) {
        return { ok: false, error: "this rung was already broken by this team on this generation" };
      }
      if (op.rung === "vigenere") {
        const pairs = decodeLedger(state.publicLedger, state.teams).filter((a) => a.kind === "cipher-pair" && a.teamId === op.targetTeamId && a.generation === op.generation && a.rung === op.rung);
        if (exposedKeyPositions(pairs, op.rung).length < rungSpec(op.rung).keyLength) {
          return { ok: false, error: "Vigenere HUNT requires public pairs covering all three key positions in this generation" };
        }
      }
      if (!validCipherKey(op.recoveredKey, op.rung)) {
        return { ok: false, error: "recoveredKey must contain this rung's number of shifts, each within its alphabet" };
      }
      if (JSON.stringify(op.recoveredKey) !== JSON.stringify(deriveCipherKey(state.seed, op.targetTeamId, op.generation, op.rung))) {
        return { ok: false, error: "that is not this team's key" };
      }
      return { ok: true };
    }
    default: {
      const exhaustive = op;
      return { ok: false, error: `unknown op kind ${JSON.stringify(exhaustive)}` };
    }
  }
}
function expectedCipherAnswer(state, teamId, rung, contractId2) {
  const generation = state.teams[teamId]?.generation ?? 1;
  const key = deriveCipherKey(state.seed, teamId, generation, rung);
  const task = state.contracts.find((c) => c.id === contractId2)?.task;
  if (task?.kind !== "caesar-shift") throw new Error("missing stored cipher task");
  return encryptWithRung(task.plaintext, key, rung, task.keyPosition ?? 0);
}
function cipherHuntKey(attackerTeamId, targetTeamId, generation, rung) {
  return JSON.stringify(["cipher", attackerTeamId, targetTeamId, generation, rung]);
}
function sudokuHuntKey(attackerTeamId, targetTeamId, generation) {
  return JSON.stringify(["sudoku", attackerTeamId, targetTeamId, generation]);
}
function applyLeak(state, teamId, op) {
  const contract = state.contracts.find((c) => c.id === op.contractId);
  const team = state.teams[teamId];
  if (!contract || !team) {
    throw new Error("applyOp(leak): invalid op reached apply -- call validateOp() first");
  }
  const nowMs = state.nowMs ?? contract.issuedAtMs;
  if (contract.task.kind === "rotor-encrypt" || contract.task.kind === "caesar-shift" || contract.task.kind === "rsa-encrypt") {
    return applyLadderLeak(state, teamId, contract, contract.task, nowMs);
  }
  if (contract.task.kind !== "reveal-share") {
    throw new Error("applyOp(leak): contract is not a reveal-share order -- call validateOp() first");
  }
  const artifacts = contract.task.shareIndices.map((shareIndex) => {
    const shareEntry = team.shares.find((s) => s.index === shareIndex);
    if (!shareEntry) {
      throw new Error(`applyOp(leak): team "${teamId}" has no share at index ${shareIndex}`);
    }
    return {
      id: `${contract.id}-share${shareIndex}`,
      teamId,
      generation: team.generation,
      kind: "share",
      method: "leak",
      shareIndex,
      // `shareEntry.value` is already a stringified bigint (`StoredShare`,
      // see types.ts) -- no `.toString()` needed to reach the ledger's own
      // stringified-bigint `ShareArtifact.value`.
      value: shareEntry.value,
      contractId: contract.id,
      postedAtMs: nowMs
    };
  });
  const contracts = state.contracts.map(
    (c) => c.id === contract.id ? { ...c, status: "completed", resolution: "leak" } : c
  );
  const updatedTeam = {
    ...team,
    // [Issue #659] The leak rate, not the full rate. Paying the same for both
    // made LEAK strictly dominant — no computation, identical payout.
    score: team.score + contract.leakPoints,
    disclosureRotationCost: contract.privacyConstraint === "must-disclose" ? Math.abs(state.config.scores.expiredOrder) : team.disclosureRotationCost,
    completedContractIds: [...team.completedContractIds, compactContractId(teamId, contract.id)]
  };
  return {
    ...state,
    contracts,
    publicLedger: [...state.publicLedger, ...encodeLedger(artifacts, state.teams)],
    teams: { ...state.teams, [teamId]: updatedTeam }
  };
}
function applyLadderLeak(state, teamId, contract, task, nowMs) {
  const team = state.teams[teamId];
  if (!team) throw new Error("applyOp(leak): unknown team -- call validateOp() first");
  const answer = task.kind === "rotor-encrypt" ? rotorEncrypt(task.plaintext, deriveRotorPositions(state.seed, teamId, team.generation)) : task.kind === "rsa-encrypt" ? [rsaEncrypt(task.plaintext, task)] : expectedCipherAnswer(state, teamId, task.rung, contract.id);
  const artifact = task.kind === "rotor-encrypt" ? {
    id: `${contract.id}-pair`,
    teamId,
    generation: team.generation,
    kind: "rotor-pair",
    method: "leak",
    contractId: contract.id,
    plaintext: task.plaintext,
    ciphertext: answer,
    postedAtMs: nowMs
  } : task.kind === "rsa-encrypt" ? {
    id: `${contract.id}-pair`,
    teamId,
    generation: team.generation,
    kind: "rsa-pair",
    method: "leak",
    contractId: contract.id,
    n: task.n,
    e: task.e,
    plaintext: task.plaintext,
    ciphertext: answer[0],
    postedAtMs: nowMs
  } : {
    id: `${contract.id}-pair`,
    teamId,
    generation: team.generation,
    kind: "cipher-pair",
    method: "leak",
    contractId: contract.id,
    rung: task.rung,
    ...task.keyPosition === void 0 ? {} : { keyPosition: task.keyPosition },
    plaintext: task.plaintext,
    ciphertext: answer,
    postedAtMs: nowMs
  };
  return {
    ...state,
    contracts: state.contracts.map(
      (c) => c.id === contract.id ? { ...c, status: "completed", resolution: "leak" } : c
    ),
    publicLedger: [...state.publicLedger, encodeArtifact(artifact, state.teams)],
    teams: {
      ...state.teams,
      [teamId]: {
        ...team,
        score: team.score + contract.leakPoints,
        completedContractIds: [...team.completedContractIds, compactContractId(teamId, contract.id)]
      }
    }
  };
}
function applyCipher(state, teamId, op) {
  const contract = state.contracts.find((c) => c.id === op.contractId);
  const team = state.teams[teamId];
  if (!contract || !team || contract.task.kind !== "caesar-shift" && contract.task.kind !== "rsa-encrypt" && contract.task.kind !== "rotor-encrypt") {
    throw new Error("applyOp(cipher): invalid op reached apply -- call validateOp() first");
  }
  const answer = contract.task.kind === "rotor-encrypt" ? parseRotorAnswer(op.answer) : contract.task.kind === "rsa-encrypt" ? parseRsaAnswer(op.answer, contract.task.n) : parseAnswer(op.answer, contract.task.rung);
  const expected = contract.task.kind === "rotor-encrypt" ? rotorEncrypt(contract.task.plaintext, deriveRotorPositions(state.seed, teamId, team.generation)) : contract.task.kind === "rsa-encrypt" ? [rsaEncrypt(contract.task.plaintext, contract.task)] : expectedCipherAnswer(state, teamId, contract.task.rung, contract.id);
  if (!answer || answer.length !== expected.length) throw new Error("applyOp(cipher): malformed answer reached apply");
  if (answer.some((value, position) => value !== expected[position])) {
    if (contract.task.kind === "caesar-shift" && contract.task.rung !== "vigenere") throw new Error("applyOp(cipher): wrong Caesar answer reached apply");
    const score = Math.max(0, team.score - state.config.scores.wrongProve);
    return {
      ...state,
      contracts: state.contracts.map((c) => c.id === contract.id ? { ...c, cipherFailed: true } : c),
      teams: { ...state.teams, [teamId]: {
        ...team,
        score,
        lastCipher: { contractId: contract.id, outcome: "miss", points: score - team.score }
      } }
    };
  }
  const points = contract.cipherFailed === true ? 0 : contract.points + lightningBonus(state, contract);
  return {
    ...state,
    contracts: state.contracts.map(
      (c) => c.id === contract.id ? { ...c, status: "completed", resolution: "cipher" } : c
    ),
    teams: {
      ...state.teams,
      [teamId]: {
        ...team,
        score: team.score + points,
        lastCipher: { contractId: contract.id, outcome: "hit", points },
        completedContractIds: [...team.completedContractIds, compactContractId(teamId, contract.id)]
      }
    }
  };
}
function applyHuntRotor(state, teamId, op) {
  const attacker = state.teams[teamId], target = state.teams[op.targetTeamId];
  if (!attacker || !target || state.nowMs === void 0) throw new Error("Rotor HUNT requires a validated op");
  const key = storedHuntKey(state, huntKey(teamId, target.teamId, op.generation));
  const huntAttempts = changeHuntCount(state, key, 1);
  const initial = deriveRotorPositions(state.seed, target.teamId, op.generation);
  const hit = initial.a === op.a && initial.b === op.b;
  const score = hit ? attacker.score + state.config.scores.huntBonus : Math.max(0, attacker.score - state.config.scores.wrongHunt);
  const teams = { ...state.teams, [teamId]: {
    ...attacker,
    score,
    lastHunt: storeLastHunt(state, { targetTeamId: target.teamId, generation: op.generation, via: "rotor", outcome: hit ? "hit" : "miss", points: score - attacker.score })
  } };
  if (!hit) return { ...state, teams, huntAttempts };
  const broken = target.cipherHuntedGenerations.rotor ?? [];
  teams[target.teamId] = {
    ...target,
    score: Math.max(0, target.score - state.config.scores.huntPenalty),
    cipherHuntedGenerations: { ...target.cipherHuntedGenerations, rotor: broken.includes(op.generation) ? broken : [...broken, op.generation] }
  };
  return {
    ...state,
    teams,
    huntAttempts,
    huntLog: appendRotorHunt(state, teamId, target.teamId, op.generation)
  };
}
function applyHuntCipher(state, teamId, op) {
  const attacker = state.teams[teamId];
  const target = state.teams[op.targetTeamId];
  if (!attacker || !target) {
    throw new Error("applyOp(hunt-cipher): invalid op reached apply -- call validateOp() first");
  }
  const rung = op.kind === "hunt-rsa" ? "rsa" : op.rung;
  const bonus = rung === "rsa" ? state.config.scores.huntBonus : rungSpec(rung).huntBonus;
  const broken = target.cipherHuntedGenerations[rung] ?? [];
  const huntLog = rung === "rsa" ? appendRsaHunt(state, teamId, op.targetTeamId, op.generation) : state.huntLog;
  return {
    ...state,
    huntLog,
    teams: {
      ...state.teams,
      [teamId]: { ...attacker, score: attacker.score + bonus },
      [op.targetTeamId]: {
        ...target,
        score: Math.max(0, target.score - state.config.scores.huntPenalty),
        cipherHuntedGenerations: {
          ...target.cipherHuntedGenerations,
          [rung]: broken.includes(op.generation) ? broken : [...broken, op.generation]
        }
      }
    },
    successfulHunts: rung === "rsa" ? state.successfulHunts : recordSuccessfulHunt(state, cipherHuntKey(teamId, op.targetTeamId, op.generation, rung))
  };
}
function applyFhe(state, teamId, op) {
  const contract = state.contracts.find((c) => c.id === op.contractId);
  const team = state.teams[teamId];
  if (!contract || !team) {
    throw new Error("applyOp(fhe): invalid op reached apply -- call validateOp() first");
  }
  const nowMs = state.nowMs ?? contract.issuedAtMs;
  const artifact = {
    id: `${contract.id}-ciphertext`,
    teamId,
    generation: team.generation,
    kind: "ciphertext",
    method: "fhe",
    contractId: contract.id,
    r: BigInt(op.ciphertext.r).toString(),
    y: BigInt(op.ciphertext.y).toString(),
    postedAtMs: nowMs
  };
  return completeOrder(state, teamId, contract, artifact, "fhe");
}
function applyMpc(state, teamId, op) {
  const contract = state.contracts.find((c) => c.id === op.contractId);
  const team = state.teams[teamId];
  if (!contract || !team) {
    throw new Error("applyOp(mpc): invalid op reached apply -- call validateOp() first");
  }
  const nowMs = state.nowMs ?? contract.issuedAtMs;
  const prime = BigInt(state.config.prime);
  const peers = allPartials(state.seed, contract.id, prime).filter(
    (_partial, index) => index !== MPC_TEAM_PARTY_INDEX
  );
  const artifact = {
    id: `${contract.id}-partial`,
    teamId,
    generation: team.generation,
    kind: "partial",
    method: "mpc",
    contractId: contract.id,
    partial: BigInt(op.partial).toString(),
    peerPartials: peers.map((partial) => partial.toString()),
    // Summed from the published partials rather than read from
    // `expectedMpcTotal`, so the ledger shows a number the participant can
    // reproduce by adding the three rows in front of them -- which is the
    // lesson. The two agree; `mpc.test.ts` asserts it.
    total: sumInField([BigInt(op.partial), ...peers], prime).toString(),
    postedAtMs: nowMs
  };
  return completeOrder(state, teamId, contract, artifact, "mpc");
}
function hintPrice(state, teamId, level) {
  const price = hintCostAt(state.config.scores.hintCosts, level);
  return price === void 0 ? void 0 : projectBooster(state, teamId).status === "active" ? 0 : price;
}
function applyRevealHint(state, teamId, op) {
  const team = state.teams[teamId];
  const contract = state.contracts.find((c) => c.id === op.contractId);
  if (!team || !contract) {
    throw new Error("applyRevealHint: unknown team or contract -- call validateOp() first");
  }
  const level = hintsRevealedOn(contract);
  const cost = hintPrice(state, teamId, level);
  if (cost === void 0) {
    throw new Error("applyRevealHint: no configured price -- call validateOp() first");
  }
  return {
    ...state,
    contracts: state.contracts.map(
      (c) => c.id === contract.id ? { ...c, hintsRevealed: level + 1 } : c
    ),
    teams: {
      ...state.teams,
      [teamId]: { ...team, score: Math.max(0, team.score - cost) }
    }
  };
}
function completeOrder(state, teamId, contract, artifact, method) {
  const team = state.teams[teamId];
  if (!team) {
    throw new Error("completeOrder: unknown team -- call validateOp() first");
  }
  const contracts = state.contracts.map(
    (c) => c.id === contract.id ? { ...c, status: "completed", resolution: method } : c
  );
  return {
    ...state,
    contracts,
    publicLedger: [...state.publicLedger, encodeArtifact(artifact, state.teams)],
    teams: {
      ...state.teams,
      [teamId]: {
        ...team,
        score: team.score + contract.points + lightningBonus(state, contract),
        completedContractIds: [...team.completedContractIds, compactContractId(teamId, contract.id)]
      }
    }
  };
}
function projectTask(state, teamId, task, contractId2) {
  switch (task.kind) {
    case "ssm-decrypt":
      return task;
    case "anamorphic-rejection":
      return task;
    case "stark-trace":
      return task;
    case "io-equivalence":
      return task;
    case "rsa-decrypt":
    case "enigma-encrypt":
    case "ecdsa-sign":
    case "snark-constraints":
      return task;
    case "ec-add":
      return task;
    case "rotor-encrypt": {
      const order = state.contracts.find((c) => c.id === contractId2 && c.teamId === teamId);
      if (!order) throw new Error("projectTask: missing owned Rotor Order");
      return { ...task, myInitial: deriveRotorPositions(state.seed, teamId, task.generation) };
    }
    case "rsa-encrypt":
      return { kind: "rsa-encrypt", n: task.n, e: task.e, plaintext: task.plaintext };
    case "rps-duel": {
      const order = state.contracts.find((c) => c.id === contractId2);
      if (!order || order.teamId !== teamId) throw new Error("projectTask: missing owned duel");
      return projectRps(state, order);
    }
    case "reveal-share":
      return task;
    case "homomorphic-sum":
      return task;
    case "masked-total": {
      const inputs = deriveMpcPrivateInputs(state.seed, contractId2, BigInt(state.config.prime));
      return {
        kind: "masked-total",
        partyCount: task.partyCount,
        myInput: inputs.myInput.toString(),
        incomingMasks: inputs.incomingMasks.map((m) => m.toString()),
        outgoingMasks: inputs.outgoingMasks.map((m) => m.toString())
      };
    }
    case "caesar-shift": {
      const generation = state.teams[teamId]?.generation ?? 1;
      const spec = rungSpec(task.rung);
      return {
        kind: "caesar-shift",
        rung: task.rung,
        // The alphabet and the break threshold are constants of the rung, so
        // they are added here rather than stored on every Order (see
        // `OrderTask`'s `caesar-shift` arm). The plaintext passes through as
        // VALUES -- the Portal draws each symbol rather than relying on a font
        // to have it.
        plaintext: task.plaintext,
        symbols: spec.symbols,
        pairsToBreak: spec.pairsToBreak,
        ...task.keyPosition === void 0 ? {} : { keyPosition: task.keyPosition },
        myKey: deriveCipherKey(state.seed, teamId, generation, task.rung)
      };
    }
    case "zk-sudoku":
      return task;
    default: {
      const exhaustive = task;
      throw new Error(`projectTask: unknown task ${JSON.stringify(exhaustive)}`);
    }
  }
}
function projectHints(state, contract, task, vault, exposedShareIndices) {
  const revealed = hintsRevealedOn(contract);
  const ctx = {
    task,
    vault,
    prime: state.config.prime,
    threshold: state.config.threshold,
    shareCount: state.config.shareCount,
    allowedMethods: contract.allowedMethods,
    exposedShareIndices
  };
  return hintsFor(contract.task.kind).map((spec, level) => ({
    level,
    id: spec.id,
    cost: hintPrice(state, vault.teamId, level) ?? 0,
    regularCost: hintCostAt(state.config.scores.hintCosts, level) ?? 0,
    ...level < revealed ? { text: state.config.proofProtocol === "schnorr-v1" && contract.allowedMethods.includes("prove") ? schnorrHint(level) : spec.text(ctx) } : {}
  }));
}
function applyHunt(state, teamId, op) {
  const attacker = state.teams[teamId];
  const target = state.teams[op.targetTeamId];
  if (!attacker || !target) {
    throw new Error("applyOp(hunt): invalid op reached apply -- call validateOp() first");
  }
  if (state.nowMs === void 0) {
    throw new Error("applyOp(hunt): invalid op reached apply -- call validateOp() first (match has not started)");
  }
  const nowMs = state.nowMs;
  const key = huntKey(teamId, op.targetTeamId, op.generation);
  const budgetKey = storedHuntKey(state, key);
  const huntAttempts = changeHuntCount(state, budgetKey, 1);
  const recoveredSecret = parseCanonicalDecimal(op.recoveredSecret);
  if (recoveredSecret === void 0 || mod(recoveredSecret, BigInt(state.config.prime)) !== BigInt(target.secret)) {
    return {
      ...state,
      teams: {
        ...state.teams,
        [teamId]: {
          ...attacker,
          score: Math.max(0, attacker.score - state.config.scores.wrongHunt),
          // [Issue #696] The miss is written down, not just charged. The SDK
          // answers a landed op with `{ ok: true }` whether it hit or missed,
          // and `projectForTeam` is a pure function of state -- so if the
          // state does not say "that was a miss", nothing downstream can, and
          // the Portal is left calling a -8 a SUCCESS.
          lastHunt: storeLastHunt(state, { targetTeamId: op.targetTeamId, generation: op.generation, outcome: "miss", points: Math.max(0, attacker.score - state.config.scores.wrongHunt) - attacker.score })
        }
      },
      huntAttempts
    };
  }
  const updatedAttacker = {
    ...attacker,
    score: attacker.score + state.config.scores.huntBonus,
    lastHunt: storeLastHunt(state, { targetTeamId: op.targetTeamId, generation: op.generation, outcome: "hit", points: state.config.scores.huntBonus })
  };
  const updatedTarget = {
    ...target,
    score: Math.max(0, target.score - state.config.scores.huntPenalty),
    huntedGenerations: target.huntedGenerations.includes(op.generation) ? target.huntedGenerations : [...target.huntedGenerations, op.generation]
  };
  return {
    ...state,
    teams: { ...state.teams, [teamId]: updatedAttacker, [op.targetTeamId]: updatedTarget },
    huntAttempts,
    huntLog: appendShareHunt(state, teamId, op.targetTeamId, op.generation)
  };
}
function disclosureRotateMinimum(state, teamId) {
  const cost = state.teams[teamId]?.disclosureRotationCost;
  if (cost === void 0) return 0;
  if (!Number.isFinite(cost) || cost < 0) throw new Error("invalid disclosure rotation cost");
  return cost;
}
function applyRotate(state, teamId) {
  const team = state.teams[teamId];
  if (!team) {
    throw new Error("applyOp(rotate): invalid op reached apply -- call validateOp() first");
  }
  const generation = team.generation + 1;
  const { secret, shares } = deriveTeamGeneration(state.seed, teamId, generation, fieldConfigOf(state.config));
  const updatedTeam = {
    ...team,
    generation,
    secret: secret.toString(),
    shares: shares.map((s) => ({ index: s.index, value: s.value.toString() })),
    lastRotateAtMs: state.nowMs,
    disclosureRotationCost: void 0
  };
  const voided = [];
  const contracts = state.contracts.map((c) => {
    if (c.teamId !== teamId || c.status !== "open" || (c.task.kind === "rps-duel" || c.task.kind === "ssm-decrypt")) return c;
    voided.push(c.teamId);
    return { ...c, status: "expired", expiryCause: "rotate" };
  });
  const publicPuzzles = {
    ...state.publicPuzzles ?? {},
    [teamId]: deriveSudokuPuzzle(state.seed, teamId, generation)
  };
  const penalty = rotationPenalty(state, teamId, voided.length);
  const teams = applyExpiryPenalties(
    { ...state.teams, [teamId]: updatedTeam },
    [teamId],
    -penalty
  );
  return pruneRetiredHuntAttempts(pruneRetiredRsaHunts({ ...state, contracts, teams, publicPuzzles }));
}
function applyProveSudoku(state, teamId, op) {
  const contract = state.contracts.find((c) => c.id === op.contractId);
  const team = state.teams[teamId];
  if (!contract || !team || !isFullGridShape(op.grid)) {
    throw new Error("applyOp(prove-sudoku): invalid op reached apply -- call validateOp() first");
  }
  const solution = deriveSudokuSolution(state.seed, teamId, team.generation);
  const pi = permutationBetween(solution, op.grid);
  if (pi === void 0 || !isValidSolution(op.grid) || samePermutation(pi, IDENTITY_PERMUTATION)) {
    return {
      ...state,
      contracts: state.contracts.map((c) => c.id === contract.id ? { ...c, answerAttempted: true } : c),
      teams: {
        ...state.teams,
        [teamId]: {
          ...team,
          score: Math.max(0, team.score - state.config.scores.wrongProve),
          lastProve: { contractId: contract.id, outcome: "miss" }
        }
      }
    };
  }
  const nowMs = state.nowMs ?? contract.issuedAtMs;
  const tag = derivePermutationTag(state.seed, teamId, team.generation, pi);
  const opened = openedGroupsFor(state, teamId, team.generation, tag);
  const group2 = deriveRevealGroup(state.seed, contract.id, [opened.any, opened.underTag]);
  const cells = CONSTRAINT_GROUPS[group2];
  if (!cells) throw new Error(`applyOp(prove-sudoku): no constraint group ${group2}`);
  const artifact = {
    id: `${contract.id}-sudoku`,
    teamId,
    generation: team.generation,
    kind: "sudoku-reveal",
    method: "prove",
    contractId: contract.id,
    group: group2,
    cells: cells.map((i) => op.grid[i] ?? 0),
    tag,
    postedAtMs: nowMs
  };
  const points = contract.points + lightningBonus(state, contract);
  const completed = completeOrder(state, teamId, contract, artifact, "prove");
  const provingTeam = completed.teams[teamId];
  if (!provingTeam) throw new Error("applyOp(prove-sudoku): team vanished while completing the Order");
  return {
    ...completed,
    teams: {
      ...completed.teams,
      [teamId]: { ...provingTeam, lastProve: { contractId: contract.id, outcome: "hit", points } }
    }
  };
}
function applyHuntSudoku(state, teamId, op) {
  const attacker = state.teams[teamId];
  const target = state.teams[op.targetTeamId];
  if (!attacker || !target || !isFullGridShape(op.solution)) {
    throw new Error("applyOp(hunt-sudoku): invalid op reached apply -- call validateOp() first");
  }
  if (state.nowMs === void 0) {
    throw new Error("applyOp(hunt-sudoku): invalid op reached apply -- call validateOp() first (match has not started)");
  }
  const nowMs = state.nowMs;
  const key = sudokuHuntKey(teamId, op.targetTeamId, op.generation);
  const budgetKey = storedHuntKey(state, key);
  const huntAttempts = changeHuntCount(state, budgetKey, 1);
  const solution = deriveSudokuSolution(state.seed, op.targetTeamId, op.generation);
  const hit = solution.every((v, i) => v === op.solution[i]);
  if (!hit) {
    return {
      ...state,
      teams: {
        ...state.teams,
        [teamId]: {
          ...attacker,
          score: Math.max(0, attacker.score - state.config.scores.wrongHunt),
          lastHunt: storeLastHunt(state, { targetTeamId: op.targetTeamId, generation: op.generation, outcome: "miss", via: "sudoku", points: Math.max(0, attacker.score - state.config.scores.wrongHunt) - attacker.score })
        }
      },
      huntAttempts
    };
  }
  const recovered = target.sudokuHuntedGenerations ?? [];
  return {
    ...state,
    teams: {
      ...state.teams,
      [teamId]: {
        ...attacker,
        score: attacker.score + state.config.scores.huntBonus,
        lastHunt: storeLastHunt(state, { targetTeamId: op.targetTeamId, generation: op.generation, outcome: "hit", via: "sudoku", points: state.config.scores.huntBonus })
      },
      [op.targetTeamId]: {
        ...target,
        score: Math.max(0, target.score - state.config.scores.huntPenalty),
        sudokuHuntedGenerations: recovered.includes(op.generation) ? recovered : [...recovered, op.generation]
      }
    },
    huntAttempts,
    huntLog: appendSudokuHunt(state, teamId, op.targetTeamId, op.generation)
  };
}
function applyReady(state, teamId) {
  const ready = new Set(state.readyTeamIds ?? []);
  ready.add(teamId);
  const waiting = { ...state, readyTeamIds: [...ready].sort() };
  const roster = Object.keys(state.teams);
  return roster.every((id) => ready.has(id)) ? applyStart(waiting) : waiting;
}
function applyStart(state) {
  const startedAtMs = state.nowMs ?? 0;
  const started = { ...state, startedAtMs, nextContractAtMs: startedAtMs, phase: "build" };
  return tick(startedTiming(started), startedAtMs);
}
function applyOp(state, teamId, op) {
  const next = settleLightning(applyMethodOp(state, teamId, op));
  if (op.kind !== "hunt" && op.kind !== "hunt-sudoku" && op.kind !== "hunt-rotor" && op.kind !== "hunt-cipher" && op.kind !== "hunt-rsa") return next;
  const beforeTarget = state.teams[op.targetTeamId], target = next.teams[op.targetTeamId];
  const result = next.teams[teamId]?.lastHunt;
  const hit = op.kind === "hunt-cipher" || op.kind === "hunt-rsa" || result && readLastHunt(next, result).outcome === "hit";
  if (!hit || !beforeTarget || !target || target === beforeTarget) return next;
  const method = op.kind === "hunt" ? "share" : op.kind === "hunt-sudoku" ? "sudoku" : op.kind === "hunt-rotor" ? "rotor" : op.kind === "hunt-rsa" ? "rsa" : op.rung;
  return { ...next, teams: { ...next.teams, [op.targetTeamId]: { ...target, lastBreach: {
    sequence: (beforeTarget.lastBreach?.sequence ?? 0) + 1,
    attackerTeamId: teamId,
    generation: op.generation,
    method,
    atMs: next.nowMs ?? 0,
    points: target.score - beforeTarget.score
  } } } };
}
function applyMethodOp(persistedState, teamId, op) {
  const state = withMigratedContracts(persistedState);
  switch (op.kind) {
    case "claim-steal":
    case "use-steal":
      return applySteal(state, teamId, op);
    case "schnorr-commit":
    case "schnorr-response":
      return applySchnorr(state, teamId, op);
    case "declare-lightning":
      return armLightning(state, teamId, op.contractId);
    case "hunt-rps":
      return applyRpsHunt(state, teamId, op);
    case "rps-commit":
    case "rps-open":
      return applyRps(state, teamId, op);
    case "ready":
      return applyReady(state, teamId);
    case "start":
      return applyStart(state);
    case "leak":
      return applyLeak(state, teamId, op);
    case "fhe":
      return applyFhe(state, teamId, op);
    case "anamorphic":
      return applyAnamorphic(state, teamId, op);
    case "stark":
      return applyStark(state, teamId, op);
    case "io":
      return applyIo(state, teamId, op);
    case "evolution":
      return applyEvolution(state, teamId, op);
    case "snark":
      return applySnark(state, teamId, op);
    case "ec":
      return applyEc(state, teamId, op);
    case "mpc":
      return applyMpc(state, teamId, op);
    case "hunt":
      return applyHunt(state, teamId, op);
    case "hunt-sudoku":
      return applyHuntSudoku(state, teamId, op);
    case "rotate":
      return applyRotate(state, teamId);
    case "prove-sudoku":
      return applyProveSudoku(state, teamId, op);
    case "cipher":
      return applyCipher(state, teamId, op);
    case "hunt-rotor":
      return applyHuntRotor(state, teamId, op);
    case "hunt-rsa":
    case "hunt-cipher":
      return applyHuntCipher(state, teamId, op);
    case "reveal-hint":
      return applyRevealHint(state, teamId, op);
    default: {
      const exhaustive = op;
      throw new Error(`applyOp: unknown op kind ${JSON.stringify(exhaustive)}`);
    }
  }
}
function projectForTeam(persistedState, teamId) {
  const state = withMigratedContracts(persistedState);
  const team = state.teams[teamId];
  if (!team) {
    throw new Error(`projectForTeam: unknown team "${teamId}"`);
  }
  const rotateCooldownRemainingMs = team.lastRotateAtMs === void 0 || state.nowMs === void 0 ? 0 : Math.max(0, state.config.rotateCooldownMs - (state.nowMs - team.lastRotateAtMs));
  const vault = {
    teamId,
    // team.secret / team.shares are already stringified bigints
    // (TeamState / StoredShare, see types.ts) -- VaultProjection uses the
    // exact same wire shape, so no conversion is needed here.
    secret: team.secret,
    shares: team.shares,
    generation: team.generation,
    lastRotateAtMs: team.lastRotateAtMs,
    rotateCooldownRemainingMs,
    rotateMinimumPenalty: disclosureRotateMinimum(state, teamId),
    rotatePenalty: Math.min(team.score, rotationPenalty(state, teamId, state.contracts.filter((c) => c.teamId === teamId && c.status === "open" && c.task.kind !== "rps-duel" && c.task.kind !== "ssm-decrypt").length)),
    completedContractIds: team.completedContractIds.map((c) => contractId({ tm: teamId, c })),
    huntedGenerations: team.huntedGenerations,
    sudokuSolution: deriveSudokuSolution(state.seed, teamId, team.generation),
    usedPermutations: usedPermutationsFor(state, teamId, team.generation),
    sudokuHuntedGenerations: team.sudokuHuntedGenerations ?? []
  };
  const publicLedger = decodeLedger(state.publicLedger, state.teams);
  const exposedShareIndices = [...new Set(publicLedger.flatMap(
    (entry) => entry.kind === "share" && entry.teamId === teamId && entry.generation === team.generation ? [entry.shareIndex] : []
  ))];
  const myContracts = state.contracts.filter((c) => c.teamId === teamId).map((c) => {
    const task = projectTask(state, teamId, c.task, c.id);
    return {
      id: c.id,
      ...c.lastSubmissionPoints === void 0 ? {} : { lastSubmissionPoints: c.lastSubmissionPoints },
      ...state.config.proofProtocol === "schnorr-v1" && c.allowedMethods.includes("prove") ? { schnorr: { y: c.schnorr?.y ?? schnorrStatement(state.seed, teamId, c.id), ...c.schnorr ? { pending: c.schnorr } : {} } } : {},
      kind: c.kind,
      points: c.cipherFailed === true ? 0 : c.points + lightningBonus(state, c),
      ...c.cipherFailed === void 0 ? {} : { cipherFailed: c.cipherFailed },
      lightningEligible: lightningEligible(state, c),
      leakPoints: c.leakPoints,
      task,
      status: c.status,
      // [Issue #645] The Order's rule and the methods that satisfy it are
      // participant-visible by design: an Order the participant cannot LEAK
      // must say so BEFORE they choose, not by rejecting their submission.
      // Both are public properties of the job, not of anyone's secret.
      privacyConstraint: c.privacyConstraint,
      allowedMethods: c.allowedMethods,
      // `state.nowMs` is only ever undefined before the first `tick()`, and
      // `state.contracts` is only ever non-empty AFTER at least one `tick()`
      // (`initialState` sets `contracts: []`; only `tick()` ever pushes to
      // it) -- so the `?? c.expiresAtMs` fallback (remainingMs 0) is
      // unreachable in practice. It exists only to keep this arithmetic
      // total without an unsafe assertion.
      durationMs: c.expiresAtMs - c.issuedAtMs,
      remainingMs: Math.max(0, c.expiresAtMs - (state.nowMs ?? c.expiresAtMs)),
      hints: projectHints(state, c, task, vault, exposedShareIndices),
      ...c.expiryCause ? { expiryCause: c.expiryCause } : {}
    };
  });
  const otherOpenContractCount = state.contracts.filter(
    (c) => c.teamId !== teamId && c.status === "open"
  ).length;
  const teams = {};
  const huntAttempts = {};
  const sudokuHuntAttempts = {};
  for (const other of Object.values(state.teams)) {
    teams[other.teamId] = {
      teamId: other.teamId,
      teamName: other.teamName ?? other.teamId,
      score: other.score,
      generation: other.generation,
      huntedGenerationCount: other.huntedGenerations.length
    };
    if (other.teamId === teamId) continue;
    huntAttempts[other.teamId] = {
      generation: other.generation,
      spent: huntCount(state, storedHuntKey(state, huntKey(teamId, other.teamId, other.generation))) ?? 0,
      max: state.config.maxHuntAttemptsPerTarget
    };
    sudokuHuntAttempts[other.teamId] = {
      generation: other.generation,
      spent: huntCount(state, storedHuntKey(state, sudokuHuntKey(teamId, other.teamId, other.generation))) ?? 0,
      max: state.config.maxHuntAttemptsPerTarget
    };
  }
  const matchRemainingMs = state.startedAtMs === void 0 ? waitingRemainingMs(state) : state.nowMs === void 0 ? void 0 : Math.max(0, state.startedAtMs + state.config.matchDurationMs - state.nowMs);
  return {
    ...state.scoreSteal ? { scoreSteal: projectSteal(state, teamId) } : {},
    clockMs: state.nowMs,
    ...team.lastBreach ? { lastBreach: team.lastBreach } : {},
    ...state.config.proofProtocol ? { proofProtocol: state.config.proofProtocol } : {},
    phase: state.phase,
    prime: state.config.prime,
    threshold: state.config.threshold,
    ready: {
      count: (state.readyTeamIds ?? []).length,
      total: Object.keys(state.teams).length,
      me: (state.readyTeamIds ?? []).includes(teamId)
    },
    matchRemainingMs,
    vault,
    myContracts,
    otherOpenContractCount,
    // [Issue #679] `state.publicLedger` is the compact persisted form
    // (`StoredArtifact`, ledger-codec.ts); the projection's own contract
    // (`CryptoBattleProjection.publicLedger: readonly PublicArtifact[]`) is
    // unchanged, so this is the boundary that expands back to it. This makes
    // `projectForTeam` a per-call O(ledger length) allocation where the read
    // side used to be a zero-cost passthrough (5377 entries at 99 teams,
    // worst case) -- an intentional trade against the ~430 KB this shaves off
    // every write's HTTP body (state-size.test.ts), not a free lunch.
    publicLedger,
    teams,
    // Public by construction (see CryptoBattleState.publicPuzzles) -- passed
    // through unredacted, unlike `teams` above it does not need a per-team
    // summary shape. `withMigratedContracts` guarantees it is present.
    publicPuzzles: state.publicPuzzles ?? {},
    rpsHunt: projectRpsHunt(state, teamId),
    huntAttempts,
    sudokuHuntAttempts,
    huntWinPoints: state.config.scores.huntBonus,
    hintBooster: projectBooster(state, teamId),
    lightning: projectLightning(state, teamId),
    publicRsaKeys: state.phase === "endgame" || state.phase === "ended" ? Object.values(state.teams).map((team2) => {
      const { n, e } = deriveRsaKey(state.seed, team2.teamId, team2.generation);
      return { teamId: team2.teamId, generation: team2.generation, n, e };
    }) : [],
    completedHunts: Object.values(state.teams).filter((other) => other.teamId !== teamId).flatMap((other) => ["share", "sudoku", ...ALL_CIPHER_RUNGS, "rsa", "rotor"].flatMap((via) => {
      if (via === "rotor") return hasRotorHunt(state, teamId, other.teamId, other.generation) ? [{ targetTeamId: other.teamId, generation: other.generation, via }] : [];
      const key = via === "share" ? huntKey(teamId, other.teamId, other.generation) : via === "sudoku" ? sudokuHuntKey(teamId, other.teamId, other.generation) : via === "rsa" ? rsaHuntKey(state, teamId, other.teamId, other.generation) : cipherHuntKey(teamId, other.teamId, other.generation, via);
      const logged = (via === "share" || via === "sudoku" || via === "rsa") && hasRecordedHunt(state, teamId, other.teamId, other.generation, via);
      return hasSuccessfulHunt(state, key) || logged ? [{ targetTeamId: other.teamId, generation: other.generation, via }] : [];
    })),
    wrongHuntCost: state.config.scores.wrongHunt,
    wrongProveCost: state.config.scores.wrongProve,
    expiryPenalty: state.config.scores.expiredOrder,
    // [Issue #696] The reader's OWN last HUNT only -- `team` is the row
    // `teamId` resolved to above, never another team's. Spread conditionally
    // so a team that has never HUNTed projects no key at all, which keeps the
    // JSON round trip byte-identical to the object (dev/harness.test.ts
    // compares the two).
    ...team.lastHunt === void 0 ? {} : { lastHunt: readLastHunt(state, team.lastHunt) },
    ...team.lastProve === void 0 ? {} : { lastProve: team.lastProve },
    ...team.lastCipher === void 0 ? {} : { lastCipher: team.lastCipher }
  };
}
function rotationPenalty(state, teamId, openCount) {
  return Math.max(disclosureRotateMinimum(state, teamId), openCount * Math.abs(state.config.scores.expiredOrder));
}
function schnorrRandom(seed, purpose, parts) {
  for (let counter = 0; ; counter++) {
    const bytes = (0, import_node_crypto3.createHmac)("sha256", seed).update(JSON.stringify(["schnorr-v1", purpose, ...parts, counter])).digest();
    for (const byte of bytes) if (byte < 253) return byte % 11;
  }
}
function applySchnorr(state, teamId, op) {
  const contract = state.contracts.find((c) => c.id === op.contractId);
  if (op.kind === "schnorr-commit") {
    const e = schnorrRandom(state.seed, "challenge", [teamId, contract.id, op.y, op.a]);
    return { ...state, contracts: state.contracts.map((c) => c.id === contract.id ? { ...c, answerAttempted: true, schnorr: { y: op.y, a: op.a, e } } : c) };
  }
  const pending = contract.schnorr;
  const y = pending.y;
  const outcome = verifySchnorr(y, pending.a, pending.e, op.z) ? "hit" : "miss";
  const consumed = { ...state, contracts: state.contracts.map((c) => c.id === contract.id ? { ...c, answerAttempted: true, schnorr: { ...pending, used: true, outcome } } : c) };
  if (outcome === "miss") {
    const terminal = contract.allowedMethods.length === 1 && contract.allowedMethods[0] === "prove";
    const contracts = terminal ? consumed.contracts.map((c) => c.id === contract.id ? { ...c, status: "completed", resolution: "prove" } : c) : consumed.contracts;
    return { ...consumed, contracts, teams: { ...state.teams, [teamId]: { ...state.teams[teamId], score: Math.max(0, state.teams[teamId].score - Math.abs(state.config.scores.wrongProve)) } } };
  }
  return completeOrder(consumed, teamId, contract, {
    kind: "proof",
    id: `${contract.id}-proof`,
    teamId,
    generation: state.teams[teamId].generation,
    method: "prove",
    contractId: contract.id,
    commitment: String(pending.a),
    challenge: String(pending.e),
    response: String(op.z),
    publicKey: String(y),
    postedAtMs: state.nowMs
  }, "prove");
}
function schnorrHint(level) {
  const hints = [
    { ja: "秘密の数xをそのまま送らず、今回だけの数rと混ぜた答えzを送ります。答えを確かめる相手を「検証者」と呼びます。先にaを送り、検証者が返した数eを使ってzを計算します。検証者は公開された数とzで式を確かめます。小さい数で計算を体験する模型です。", en: "Instead of sending your secret x, send an answer z that mixes it with a fresh number r. The person checking the answer is the verifier. Send a first, then use the returned number e to calculate z. The verifier checks an equation using public values and z. This is a small-number calculation model." },
    { ja: "式：z = (r + e × x) mod 11。r + e × x を11で割った余りです。\n例：r=3、e=5、x=7\n① 掛ける：5 × 7 = 35\n② 足す：35 + 3 = 38\n③ 11で割る：38 = 11 × 3 + 5\n④ 余りの5をz欄へ入力する。\nこの「割った余り」をmodと書きます。", en: "Formula: z = (r + e × x) mod 11, the remainder of r + e × x divided by 11.\nExample: r=3, e=5, x=7\n① Multiply: 5 × 7 = 35\n② Add: 35 + 3 = 38\n③ Divide by 11: 38 = 11 × 3 + 5\n④ Enter the remainder, 5, in z.\nThis remainder operation is written mod." },
    { ja: "① e × x = □①\n② □① + r = □②\n③ □②を11で割った余り = z\n④ 余りを「計算した余り z」欄に入力して送る。\n今回の数字は「ヒント③：今回の数字で計算」で確認できます。aをまだ送っていなければ、先にそちらの手順でaを送ります。", en: "① e × x = □①\n② □① + r = □②\n③ Remainder of □② divided by 11 = z\n④ Enter the remainder in “Calculated remainder z” and submit.\nSee your values in “Hint 3: calculate with your values”. If you have not sent a yet, follow its steps first." }
  ];
  return hints[level];
}
function schnorrStatement(seed, teamId, orderId) {
  const values2 = [4, 8, 16, 9, 18, 13, 3, 6, 12];
  for (let counter = 0; ; counter++) {
    const bytes = (0, import_node_crypto3.createHmac)("sha256", seed).update(JSON.stringify(["schnorr-statement-v1", teamId, orderId, counter])).digest();
    for (const byte of bytes) if (byte < 252) return values2[byte % values2.length];
  }
}
function applyEc(state, teamId, op) {
  const c = state.contracts.find((c2) => c2.id === op.contractId);
  if (c.task.kind !== "ec-add") throw new Error("wrong task");
  const hit = JSON.stringify(parsePoint(op.answer)) === JSON.stringify(addPoints(c.task.left, c.task.right));
  const team = state.teams[teamId];
  const points = hit ? c.points + lightningBonus(state, c) : -Math.min(team.score, Math.abs(state.config.scores.wrongProve));
  return { ...state, contracts: state.contracts.map((o) => o.id === c.id ? { ...o, answerAttempted: true, lastSubmissionPoints: points + 0, ...hit ? { status: "completed", resolution: "ec" } : {} } : o), teams: { ...state.teams, [teamId]: { ...team, score: team.score + points, ...hit ? { completedContractIds: [...team.completedContractIds, compactContractId(teamId, c.id)] } : {} } } };
}
function applyIo(state, teamId, op) {
  const c = state.contracts.find((c2) => c2.id === op.contractId);
  if (c.task.kind !== "io-equivalence") throw new Error("wrong task");
  const hit = JSON.stringify(parseIoAnswer(op.answer)) === JSON.stringify(ioAnswer(c.task));
  const team = state.teams[teamId];
  const points = hit ? c.points + lightningBonus(state, c) : -Math.min(team.score, Math.abs(state.config.scores.wrongProve));
  return { ...state, contracts: state.contracts.map((o) => o.id === c.id ? { ...o, answerAttempted: true, lastSubmissionPoints: points + 0, ...hit ? { status: "completed", resolution: "io" } : {} } : o), teams: { ...state.teams, [teamId]: { ...team, score: team.score + points, ...hit ? { completedContractIds: [...team.completedContractIds, compactContractId(teamId, c.id)] } : {} } } };
}
function applySnark(state, teamId, op) {
  const order = state.contracts.find((c) => c.id === op.contractId);
  if (order.task.kind !== "snark-constraints") throw new Error("wrong task");
  const hit = JSON.stringify(parseResiduals(op.answer)) === JSON.stringify(constraintResiduals(order.task));
  const team = state.teams[teamId];
  const points = hit ? order.points + lightningBonus(state, order) : -Math.min(team.score, Math.abs(state.config.scores.wrongProve));
  return {
    ...state,
    contracts: state.contracts.map((c) => c.id === order.id ? { ...c, answerAttempted: true, lastSubmissionPoints: points + 0, ...hit ? { status: "completed", resolution: "snark" } : {} } : c),
    teams: { ...state.teams, [teamId]: { ...team, score: team.score + points, ...hit ? { completedContractIds: [...team.completedContractIds, compactContractId(teamId, order.id)] } : {} } }
  };
}
function applyStark(state, teamId, op) {
  const c = state.contracts.find((c2) => c2.id === op.contractId);
  if (c.task.kind !== "stark-trace") throw new Error("wrong task");
  const hit = JSON.stringify(parseStarkAnswer(op.answer)) === JSON.stringify(starkAnswer(c.task));
  const team = state.teams[teamId];
  const points = hit ? c.points + lightningBonus(state, c) : -Math.min(team.score, Math.abs(state.config.scores.wrongProve));
  return { ...state, contracts: state.contracts.map((o) => o.id === c.id ? { ...o, answerAttempted: true, lastSubmissionPoints: points + 0, ...hit ? { status: "completed", resolution: "stark" } : {} } : o), teams: { ...state.teams, [teamId]: { ...team, score: team.score + points, ...hit ? { completedContractIds: [...team.completedContractIds, compactContractId(teamId, c.id)] } : {} } } };
}
function applyAnamorphic(state, teamId, op) {
  const c = state.contracts.find((c2) => c2.id === op.contractId);
  if (c.task.kind !== "anamorphic-rejection") throw new Error("wrong task");
  const hit = JSON.stringify(parseAnamorphicAnswer(op.answer, c.task)) === JSON.stringify(anamorphicAnswer(c.task));
  const team = state.teams[teamId];
  const points = hit ? c.points + lightningBonus(state, c) : -Math.min(team.score, Math.abs(state.config.scores.wrongProve));
  return { ...state, contracts: state.contracts.map((o) => o.id === c.id ? { ...o, answerAttempted: true, lastSubmissionPoints: points + 0, ...hit ? { status: "completed", resolution: "anamorphic" } : {} } : o), teams: { ...state.teams, [teamId]: { ...team, score: team.score + points, ...hit ? { completedContractIds: [...team.completedContractIds, compactContractId(teamId, c.id)] } : {} } } };
}
function applyEvolution(state, teamId, op) {
  const order = state.contracts.find((c) => c.id === op.contractId);
  if (order.task.kind !== "enigma-encrypt" && order.task.kind !== "ecdsa-sign" && order.task.kind !== "rsa-decrypt") throw new Error("wrong task");
  const hit = JSON.stringify(parseEvolutionAnswer(op.answer)) === JSON.stringify(evolutionAnswer(order.task));
  const team = state.teams[teamId];
  const points = hit ? order.points + lightningBonus(state, order) : -Math.min(team.score, Math.abs(state.config.scores.wrongProve));
  return {
    ...state,
    contracts: state.contracts.map((c) => c.id === order.id ? { ...c, answerAttempted: true, lastSubmissionPoints: points + 0, ...hit ? { status: "completed", resolution: "evolution" } : {} } : c),
    teams: { ...state.teams, [teamId]: { ...team, score: team.score + points, ...hit ? { completedContractIds: [...team.completedContractIds, compactContractId(teamId, order.id)] } : {} } }
  };
}

// battles/crypto-battle/coordination/crypto-battle.ts
function teamScores(state) {
  const scores = {};
  for (const [teamId, team] of Object.entries(state.teams)) scores[teamId] = team.score;
  return scores;
}
var crypto_battle_default = defineCoordinationPlugin({
  initialState: (ctx) => initialState(ctx, STREAMING_ORDER_CONFIG),
  validateOp,
  applyOp,
  tick,
  tickOnRequest: true,
  projectForTeam,
  teamScores,
  scoreReasons,
  // [Issue #679 / TenkaCloud#3150, #709] Every real shape change to
  // `CryptoBattleState` bumps this (the SDK's rule: "State の形を変えたら必ず
  // この値を上げる"): v2 for the compact ledger, v3 for the sudoku PROVE (a new
  // ledger kind, `publicPuzzles`, per-team hunted lists) -- see
  // `STATE_SCHEMA_VERSION`'s doc comment in reducer.ts for why the bump is
  // what keeps a rollback safe. `migrateState` is forwarded directly,
  // unwrapped, the same "thin wrapper" way every other hook above is -- it IS
  // this plugin's `migrateState`, which is what lets
  // `coordination-plugin.test.ts` assert identity rather than merely "is a
  // function".
  stateSchemaVersion: STATE_SCHEMA_VERSION,
  migrateState
});
