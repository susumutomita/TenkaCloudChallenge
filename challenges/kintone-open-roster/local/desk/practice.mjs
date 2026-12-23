// A practice server that speaks the small part of the kintone REST API this exercise needs, so the
// exercise runs on a laptop with no kintone tenant and no network. It is NOT kintone.
//
// Permission rules follow the official OpenAPI description (github.com/kintone/openapi-spec):
//   - rows are listed in order of priority and the first row that matches a person decides;
//   - the Everyone group always has the lowest priority, wherever it is placed;
//   - if Everyone is not listed, Everyone has no permission;
//   - settings change on a preview copy and reach people only after deploy.
import { createServer } from "node:http";
import { EVERYONE } from "./roster.mjs";

const MAX_BODY = 64 * 1024;
const ACCESS = new Set(["READ", "WRITE", "NONE"]);
const APP_FLAGS = [
  "appEditable",
  "recordViewable",
  "recordAddable",
  "recordEditable",
  "recordDeletable",
  "recordImportable",
  "recordExportable",
];

class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
const invalid = (message) => new ApiError(400, "CB_VA01", message);
const denied = () => new ApiError(403, "CB_NO02", "権限がありません。");

const isObject = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isEveryone = (entity) => entity.type === "GROUP" && entity.code === EVERYONE;
const everyoneLast = (rows) => [
  ...rows.filter((row) => !isEveryone(row.entity)),
  ...rows.filter((row) => isEveryone(row.entity)),
];

export class PracticeKintone {
  /**
   * @param users   [{ login, name, password, creator? }]; only a creator may create apps
   * @param saved   state returned earlier by `persist`
   * @param persist called with the whole state after every change
   */
  constructor({ users, saved, persist = () => {} }) {
    this.users = new Map(users.map((user) => [user.login, user]));
    this.state = saved ?? { nextApp: 1, apps: {} };
    this.persist = persist;
  }

  authenticate(header) {
    const [login, ...rest] = Buffer.from(String(header ?? ""), "base64").toString("utf8").split(":");
    const user = this.users.get(login);
    if (!user || user.password !== rest.join(":"))
      throw new ApiError(401, "CB_WA01", "ログイン名またはパスワードが正しくありません。");
    return user;
  }

  // ---- who may do what -------------------------------------------------------------------------

  #matches(entity, user, record) {
    if (isEveryone(entity)) return true;
    if (entity.type === "USER") return entity.code === user.login;
    if (entity.type === "FIELD_ENTITY")
      return Boolean(record?.[entity.code]?.value?.some?.((entry) => entry.code === user.login));
    return false;
  }
  appRight(settings, user) {
    const row = everyoneLast(settings.appAcl).find(({ entity }) => this.#matches(entity, user));
    return Object.fromEntries(APP_FLAGS.map((flag) => [flag, Boolean(row?.[flag])]));
  }
  fieldAccess(settings, user, record, field) {
    const right = settings.fieldAcl.find((entry) => entry.code === field);
    if (!right) return "WRITE";
    const row = everyoneLast(right.entities).find(({ entity }) =>
      this.#matches(entity, user, record),
    );
    return row?.accessibility ?? "NONE";
  }

  #app(id) {
    const app = Object.hasOwn(this.state.apps, String(id)) && this.state.apps[String(id)];
    if (!app)
      throw new ApiError(404, "GAIA_AP01", `指定したアプリ（id: ${id}）が見つかりません。`);
    return app;
  }
  #managed(id, user) {
    const app = this.#app(id);
    // A preview app that was never deployed belongs to whoever created it.
    if (!app.live ? app.creator !== user.login : !this.appRight(app.live, user).appEditable)
      throw denied();
    return app;
  }
  #opened(id, user) {
    const app = this.#app(id);
    if (!app.live) throw new ApiError(404, "GAIA_AP01", "アプリが見つかりません。");
    if (!this.appRight(app.live, user).recordViewable) throw denied();
    return app;
  }
  #commit(app) {
    app.revision += 1;
    this.persist(this.state);
    return { revision: String(app.revision) };
  }
  #checkRevision(app, revision) {
    if (revision === undefined || Number(revision) === -1) return;
    if (Number(revision) !== app.revision)
      throw new ApiError(409, "GAIA_CO02", "指定したリビジョンは最新ではありません。");
  }

  /** Put the permission settings back to a known state. Not a kintone API: practice only. */
  reset(id, appAcl) {
    const app = this.#app(id);
    app.preview.appAcl = this.#appRights(appAcl, app.preview.properties);
    app.preview.fieldAcl = [];
    app.live = structuredClone(app.preview);
    this.#commit(app);
  }

  // ---- request bodies --------------------------------------------------------------------------

  #entity(raw, allowed, properties) {
    if (!isObject(raw) || !allowed.includes(raw.type)) throw invalid("entity.type が正しくありません。");
    const known =
      (raw.type === "USER" && this.users.has(raw.code)) ||
      (raw.type === "GROUP" && raw.code === EVERYONE) ||
      (raw.type === "FIELD_ENTITY" && properties[raw.code]?.type === "USER_SELECT");
    if (!known) throw invalid(`指定した対象（${String(raw.code)}）が見つかりません。`);
    return { type: raw.type, code: raw.code };
  }
  #appRights(raw, properties) {
    if (!Array.isArray(raw) || raw.length > 50) throw invalid("rights が正しくありません。");
    return everyoneLast(
      raw.map((row) => ({
        entity: this.#entity(row?.entity, ["USER", "GROUP"], properties),
        includeSubs: false,
        ...Object.fromEntries(APP_FLAGS.map((flag) => [flag, row[flag] === true])),
      })),
    );
  }
  #fieldRights(raw, properties) {
    if (!Array.isArray(raw) || raw.length > 50) throw invalid("rights が正しくありません。");
    if (new Set(raw.map((right) => right?.code)).size !== raw.length)
      throw invalid("同じフィールドが2回指定されています。");
    return raw.map((right) => {
      if (!isObject(right) || !Object.hasOwn(properties, String(right.code)))
        throw invalid(`フィールド（${String(right?.code)}）が見つかりません。`);
      if (!Array.isArray(right.entities) || right.entities.length > 50)
        throw invalid("entities が正しくありません。");
      return {
        code: right.code,
        entities: everyoneLast(
          right.entities.map((row) => {
            if (!ACCESS.has(row?.accessibility)) throw invalid("accessibility が正しくありません。");
            return {
              accessibility: row.accessibility,
              entity: this.#entity(row.entity, ["USER", "GROUP", "FIELD_ENTITY"], properties),
              includeSubs: false,
            };
          }),
        ),
      };
    });
  }

  // ---- operations ------------------------------------------------------------------------------

  handle(method, path, input, user) {
    switch (`${method} ${path}`) {
      case "GET /k/v1/apps.json":
        return {
          apps: Object.entries(this.state.apps)
            .filter(([, app]) => app.live && this.appRight(app.live, user).recordViewable)
            .map(([appId, app]) => ({ appId, code: "", name: app.name, description: "" })),
        };
      case "POST /k/v1/preview/app.json":
        return this.#createApp(input, user);
      case "GET /k/v1/app/form/fields.json": {
        const app = this.#opened(input.app, user);
        return { properties: app.live.properties, revision: String(app.revision) };
      }
      case "POST /k/v1/preview/app/form/fields.json":
        return this.#addFields(input, user);
      case "GET /k/v1/app/acl.json":
        return this.#read(input, user, "live", "appAcl");
      case "GET /k/v1/preview/app/acl.json":
        return this.#read(input, user, "preview", "appAcl");
      case "GET /k/v1/field/acl.json":
        return this.#read(input, user, "live", "fieldAcl");
      case "GET /k/v1/preview/field/acl.json":
        return this.#read(input, user, "preview", "fieldAcl");
      case "PUT /k/v1/preview/app/acl.json": {
        const app = this.#managed(input.app, user);
        this.#checkRevision(app, input.revision);
        app.preview.appAcl = this.#appRights(input.rights, app.preview.properties);
        return this.#commit(app);
      }
      case "PUT /k/v1/preview/field/acl.json": {
        const app = this.#managed(input.app, user);
        this.#checkRevision(app, input.revision);
        app.preview.fieldAcl = this.#fieldRights(input.rights, app.preview.properties);
        return this.#commit(app);
      }
      case "POST /k/v1/preview/app/deploy.json":
        return this.#deploy(input, user);
      case "GET /k/v1/preview/app/deploy.json":
        return {
          apps: (input.apps ?? []).map((id) => {
            this.#managed(id, user);
            return { app: String(id), status: "SUCCESS" };
          }),
        };
      case "POST /k/v1/records.json":
        return this.#addRecords(input, user);
      case "GET /k/v1/records.json":
        return this.#records(input, user);
      case "GET /k/v1/records/acl/evaluate.json":
        return this.#evaluate(input, user);
      default:
        throw new ApiError(404, "PRACTICE_404", "このAPIは練習用サーバーでは使えません。");
    }
  }

  #createApp({ name }, user) {
    if (!user.creator) throw denied();
    if (typeof name !== "string" || !name || [...name].length > 64) throw invalid("name が必要です。");
    const id = String(this.state.nextApp++);
    this.state.apps[id] = {
      name,
      creator: user.login,
      revision: 1,
      nextRecord: 1,
      records: {},
      preview: {
        properties: {},
        appAcl: [
          {
            entity: { type: "USER", code: user.login },
            includeSubs: false,
            ...Object.fromEntries(APP_FLAGS.map((flag) => [flag, true])),
          },
        ],
        fieldAcl: [],
      },
      live: null,
    };
    this.persist(this.state);
    return { app: id, revision: "1" };
  }
  #addFields({ app: id, properties }, user) {
    const app = this.#managed(id, user);
    if (!isObject(properties)) throw invalid("properties が必要です。");
    for (const [code, property] of Object.entries(properties)) {
      if (property?.code !== code || Object.hasOwn(app.preview.properties, code))
        throw invalid(`フィールド（${code}）を追加できません。`);
      app.preview.properties[code] = property;
    }
    return this.#commit(app);
  }
  #read({ app: id }, user, side, key) {
    const app = this.#managed(id, user);
    if (!app[side]) throw new ApiError(404, "GAIA_AP01", "アプリが見つかりません。");
    return { rights: app[side][key], revision: String(app.revision) };
  }
  #deploy({ apps, revert }, user) {
    if (!Array.isArray(apps) || apps.length === 0) throw invalid("apps が必要です。");
    for (const target of apps) {
      const app = this.#managed(target?.app, user);
      this.#checkRevision(app, target.revision);
      if (revert === true) {
        if (!app.live) throw invalid("運用環境のないアプリは元に戻せません。");
        app.preview = structuredClone(app.live);
      } else app.live = structuredClone(app.preview);
    }
    this.persist(this.state);
    return {};
  }
  #addRecords({ app: id, records }, user) {
    const app = this.#opened(id, user);
    if (!this.appRight(app.live, user).recordAddable) throw denied();
    if (!Array.isArray(records) || records.length === 0 || records.length > 100)
      throw invalid("records が正しくありません。");
    if (Object.keys(app.records).length + records.length > 200) throw invalid("件数の上限です。");
    const prepared = records.map((raw) =>
      Object.fromEntries(
        Object.entries(app.live.properties).map(([code, { type }]) => {
          const value = raw?.[code]?.value;
          if (type !== "USER_SELECT") return [code, { type, value: String(value ?? "") }];
          const people = (value ?? []).map((entry) => {
            const found = this.users.get(entry?.code);
            if (!found) throw invalid(`ユーザー（${String(entry?.code)}）が見つかりません。`);
            return { code: found.login, name: found.name };
          });
          return [code, { type, value: people }];
        }),
      ),
    );
    const ids = prepared.map((record) => {
      const recordId = String(app.nextRecord++);
      app.records[recordId] = record;
      return recordId;
    });
    this.persist(this.state);
    return { ids, revisions: ids.map(() => "1") };
  }
  #records({ app: id }, user) {
    const app = this.#opened(id, user);
    const records = Object.entries(app.records).map(([recordId, record]) => ({
      $id: { type: "__ID__", value: recordId },
      ...Object.fromEntries(
        Object.entries(record).filter(
          ([code]) => this.fieldAccess(app.live, user, record, code) !== "NONE",
        ),
      ),
    }));
    return { records, totalCount: null };
  }
  #evaluate({ app: id, ids }, user) {
    const app = this.#opened(id, user);
    if (!Array.isArray(ids) || ids.length === 0 || ids.length > 100) throw invalid("ids が必要です。");
    const right = this.appRight(app.live, user);
    return {
      rights: ids.map((recordId) => {
        const record = Object.hasOwn(app.records, String(recordId)) && app.records[recordId];
        if (!record) throw new ApiError(404, "GAIA_RE01", "レコードが見つかりません。");
        return {
          id: String(recordId),
          record: {
            viewable: right.recordViewable,
            editable: right.recordEditable,
            deletable: right.recordDeletable,
          },
          fields: Object.fromEntries(
            Object.keys(app.live.properties).map((code) => {
              const access = this.fieldAccess(app.live, user, record, code);
              return [
                code,
                {
                  viewable: right.recordViewable && access !== "NONE",
                  editable: right.recordEditable && access === "WRITE",
                },
              ];
            }),
          ),
        };
      }),
    };
  }
}

function queryInput(searchParams) {
  const input = {};
  for (const [key, value] of searchParams) {
    const list = /^([a-zA-Z]+)\[\d+\]$/u.exec(key);
    if (list) (input[list[1]] ??= []).push(value);
    else input[key] = value;
  }
  return input;
}

async function bodyInput(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY) throw new ApiError(413, "CB_VA01", "リクエストが大きすぎます。");
    chunks.push(chunk);
  }
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (isObject(parsed)) return parsed;
  } catch {
    // Reported below, together with JSON that is not an object.
  }
  throw new ApiError(400, "CB_IJ01", "不正なJSON文字列です。");
}

export function practiceServer(practice) {
  let sequence = 0;
  return createServer(async (request, response) => {
    let status = 200;
    let body;
    try {
      const url = new URL(request.url ?? "/", "http://practice.invalid");
      const user = practice.authenticate(request.headers["x-cybozu-authorization"]);
      const input = request.method === "GET" ? queryInput(url.searchParams) : await bodyInput(request);
      body = practice.handle(request.method, url.pathname, input, user);
    } catch (error) {
      if (!(error instanceof ApiError)) console.error("practice server:", error);
      status = error instanceof ApiError ? error.status : 500;
      body = {
        code: error instanceof ApiError ? error.code : "PRACTICE_500",
        id: `practice-${++sequence}`,
        message: error instanceof ApiError ? error.message : "練習用サーバーでエラーが起きました。",
      };
    }
    response.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    });
    response.end(JSON.stringify(body));
  });
}
