import { execFile, spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// The participant's code. It is kept in the container only, so a new container starts again.

const STARTER = readFileSync(new URL("starter.mjs", import.meta.url), "utf8");
const RUNNER = fileURLToPath(new URL("runner.mjs", import.meta.url));
const DIRECTORY = mkdtempSync(join(tmpdir(), "feature-"));
const CALL_TIMEOUT_MS = 1_500;
// The code can call this app back. The limit keeps such a loop from piling up.
const MAX_CALLS = 8;

let source = STARTER;
let version = 0;
/** @type {{ process: import("node:child_process").ChildProcess, calls: Map<number, Function> } | null} */
let running = null;
let nextCall = 0;

const sourceFile = () => join(DIRECTORY, `search-${version}.mjs`);

export const readSource = () => source;
export const resetSource = () => writeSource(STARTER);

export function writeSource(text) {
  source = text;
  version += 1;
  stop("the code was changed");
}

function stop(reason) {
  const old = running;
  running = null;
  if (old === null) return;
  for (const answer of old.calls.values()) answer({ ok: false, error: reason });
  old.process.kill("SIGKILL");
}

/**
 * A process of its own with an empty environment, not a worker thread: in this process the code
 * could make its own receipts or answer the checks itself.
 */
function start() {
  const file = sourceFile();
  writeFileSync(file, source);
  const process_ = spawn(process.execPath, [RUNNER, file], { env: {}, stdio: ["pipe", "ignore", "ignore", "ipc"] });
  const started = { process: process_, calls: new Map() };
  process_.on("message", (message) => {
    const answer = started.calls.get(message.id);
    started.calls.delete(message.id);
    answer?.(message);
  });
  const ended = () => {
    if (running === started) stop("the code ended its process");
  };
  process_.on("exit", ended);
  process_.on("error", ended);
  running = started;
  return started;
}

/**
 * Calls one function of the participant's code.
 *
 * @returns {Promise<{ ok: true, value: unknown } | { ok: false, error: string }>}
 */
export function call(name, argument) {
  const { calls, process: process_ } = running ?? start();
  if (calls.size >= MAX_CALLS) return Promise.resolve({ ok: false, error: "too many calls at once" });
  nextCall += 1;
  const id = nextCall;
  return new Promise((resolve) => {
    const timer = setTimeout(() => stop(`${name} did not answer within ${CALL_TIMEOUT_MS} ms`), CALL_TIMEOUT_MS);
    calls.set(id, ({ ok, value, error }) => {
      clearTimeout(timer);
      resolve(ok ? { ok, value } : { ok: false, error });
    });
    process_.send({ id, name, argument }, (error) => {
      if (error) stop("the code ended its process");
    });
  });
}

/** Why the code cannot be loaded, with the line of a syntax error, or null. */
export async function loadError() {
  const { ok, error } = await call("renderResults", { query: "", matches: [] });
  if (ok || !error.startsWith("SyntaxError")) return ok ? null : error;
  const file = sourceFile();
  const report = await new Promise((resolve) => {
    execFile(process.execPath, ["--check", file], { env: {} }, (_, __, stderr) => resolve(stderr));
  });
  const line = report.split(`${file}:`)[1]?.match(/^\d+/)?.[0];
  return line ? `${error} (line ${line})` : error;
}
