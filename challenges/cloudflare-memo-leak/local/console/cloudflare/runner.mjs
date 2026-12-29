const control = process.env.RUNNER_URL ?? "http://runner:8786";
const application = process.env.APPLICATION_URL ?? "http://runner:8787";

export async function runner(method, path, data) {
  const response = await fetch(control + path, {
    method, body: JSON.stringify(data), signal: AbortSignal.timeout(18000),
  });
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error), { status: response.status, line: result.line });
  return result;
}

export const query = (database, input) => runner("POST", "/d1/" + database + "/query", input);

export async function request(method, path, body, cookie = "") {
  if (!/^\/(?!\/)/.test(path) || /[\\\r\n]/.test(path) || !["GET", "POST", "PUT", "DELETE"].includes(method)) {
    throw Object.assign(new Error("Use a local path starting with /"), { status: 400 });
  }
  const response = await fetch(application + path, {
    method, redirect: "manual", signal: AbortSignal.timeout(17000),
    headers: { cookie, "content-type": "application/json" },
    body: method === "GET" ? undefined : body,
  });
  return {
    status: response.status, text: await response.text(), type: response.headers.get("content-type"),
    cookie: response.headers.get("set-cookie"),
  };
}
