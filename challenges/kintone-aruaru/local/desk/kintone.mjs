// A small client for the kintone REST API endpoints this exercise uses. The same client talks to
// a real tenant and to the bundled practice server; only the base URL and the login differ.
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

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class KintoneClient {
  #authorization;
  constructor({ baseUrl, login, password, timeoutMs = 4_000 }) {
    this.baseUrl = baseUrl;
    this.timeoutMs = timeoutMs;
    this.#authorization = Buffer.from(`${login}:${password}`, "utf8").toString("base64");
  }

  async request(method, path, { query, body } = {}) {
    const url = new URL(`/k/v1/${path}`, this.baseUrl);
    for (const [key, value] of Object.entries(query ?? {})) {
      if (Array.isArray(value))
        value.forEach((entry, index) => url.searchParams.append(`${key}[${index}]`, String(entry)));
      else url.searchParams.append(key, String(value));
    }
    const response = await fetch(url, {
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

  // ---- the published app -----------------------------------------------------------------------
  apps() {
    return this.request("GET", "apps.json", { query: { limit: 1 } });
  }
  async records(app) {
    const query = "order by $id asc limit 100";
    return (await this.request("GET", "records.json", { query: { app, query } })).records;
  }
  /** What this login may do with these records and their fields. */
  async evaluate(app, ids) {
    return (await this.request("GET", "records/acl/evaluate.json", { query: { app, ids } })).rights;
  }
  addRecords(app, records) {
    return this.request("POST", "records.json", { body: { app, records } });
  }
  deleteRecords(app, ids) {
    return this.request("DELETE", "records.json", { query: { app, ids } });
  }

  // ---- settings: changed on a preview copy, seen by people only after publish() ------------------
  createApp(name) {
    return this.request("POST", "preview/app.json", { body: { name } });
  }
  async previewFields(app) {
    return (await this.request("GET", "preview/app/form/fields.json", { query: { app } }))
      .properties;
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
  async publish(app, { pollMs = 1_000, deadlineMs = 90_000 } = {}) {
    await this.request("POST", "preview/app/deploy.json", { body: { apps: [{ app }] } });
    const deadline = Date.now() + deadlineMs;
    for (;;) {
      const { apps } = await this.request("GET", "preview/app/deploy.json", {
        query: { apps: [app] },
      });
      const status = apps?.[0]?.status;
      if (status === "SUCCESS") return;
      if (status !== "PROCESSING") throw new Error(`App deployment ended as ${String(status)}`);
      if (Date.now() > deadline) throw new Error("App deployment did not finish in time");
      await pause(pollMs);
    }
  }
}
