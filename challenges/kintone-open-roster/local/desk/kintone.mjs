// A small client for the kintone REST API endpoints this exercise uses. The same client talks to
// the bundled practice server and to a real tenant; only the base URL and the logins differ.
// Contract: https://github.com/kintone/openapi-spec (official OpenAPI description).

export class KintoneError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "KintoneError";
    this.status = status;
    this.code = code;
  }
}

const TENANT = /^https:\/\/[a-z0-9][a-z0-9-]*(?:\.s)?\.(?:cybozu\.com|kintone\.com|cybozu\.cn)$/u;

export function tenantOrigin(raw) {
  const origin = String(raw ?? "").trim().replace(/\/$/u, "");
  if (!TENANT.test(origin))
    throw new Error("KINTONE_BASE_URL must look like https://your-tenant.cybozu.com");
  return origin;
}

export class KintoneClient {
  #authorization;
  constructor({ baseUrl, login, password, timeoutMs = 4_000, fetchImpl = fetch }) {
    this.baseUrl = baseUrl;
    this.timeoutMs = timeoutMs;
    this.fetchImpl = fetchImpl;
    this.#authorization = Buffer.from(`${login}:${password}`, "utf8").toString("base64");
  }

  async request(method, path, { query, body } = {}) {
    const url = new URL(`/k/v1/${path}`, this.baseUrl);
    for (const [key, value] of Object.entries(query ?? {})) {
      if (Array.isArray(value))
        value.forEach((entry, index) => url.searchParams.append(`${key}[${index}]`, String(entry)));
      else url.searchParams.append(key, String(value));
    }
    const response = await this.fetchImpl(url, {
      method,
      redirect: "error",
      signal: AbortSignal.timeout(this.timeoutMs),
      headers: {
        "X-Cybozu-Authorization": this.#authorization,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    let parsed;
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      throw new KintoneError(response.status, "NOT_JSON", `HTTP ${response.status} without JSON`);
    }
    if (!response.ok)
      throw new KintoneError(
        response.status,
        String(parsed.code ?? "UNKNOWN"),
        String(parsed.message ?? `HTTP ${response.status}`),
      );
    return parsed;
  }

  createApp(name) {
    return this.request("POST", "preview/app.json", { body: { name } });
  }
  addFields(app, properties) {
    return this.request("POST", "preview/app/form/fields.json", { body: { app, properties } });
  }
  putAppAcl(app, rights) {
    return this.request("PUT", "preview/app/acl.json", { body: { app, rights } });
  }
  putFieldAcl(app, rights) {
    return this.request("PUT", "preview/field/acl.json", { body: { app, rights } });
  }
  deploy(app) {
    return this.request("POST", "preview/app/deploy.json", { body: { apps: [{ app }] } });
  }
  async deployStatus(app) {
    const { apps } = await this.request("GET", "preview/app/deploy.json", {
      query: { apps: [app] },
    });
    return apps?.[0]?.status;
  }
  addRecords(app, records) {
    return this.request("POST", "records.json", { body: { app, records } });
  }
  async records(app) {
    const { records } = await this.request("GET", "records.json", {
      query: { app, query: "order by $id asc limit 100" },
    });
    return records;
  }
  async evaluate(app, ids) {
    const { rights } = await this.request("GET", "records/acl/evaluate.json", {
      query: { app, ids },
    });
    return rights;
  }
  apps() {
    return this.request("GET", "apps.json", { query: { limit: 1 } });
  }
}
