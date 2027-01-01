import { createHash, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";

const FLAG_SEED = process.env.FLAG_SEED;
if (!FLAG_SEED || /\s/.test(FLAG_SEED) || FLAG_SEED === "local-dev-seed") {
  throw new Error("A per-run FLAG_SEED is required");
}
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const FLAG = `TC{sqli_${sha256(`flag:${FLAG_SEED}`).slice(0, 20)}}`;

function readBody(request) {
  return new Promise((resolve) => {
    const chunks = [];
    let bytes = 0;
    request.on("data", (chunk) => {
      bytes += chunk.length;
      if (bytes > 64 * 1024) {
        request.destroy();
        resolve("");
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    request.on("error", () => resolve(""));
  });
}

function send(response, status, contentType, body) {
  response.writeHead(status, { "content-type": contentType });
  response.end(body);
}

const verify = createServer(async (request, response) => {
  if (request.method === "GET" && request.url === "/healthz") {
    return send(response, 200, "application/json", JSON.stringify({ ok: true }));
  }
  if (request.method !== "POST" || (request.url ?? "/") !== "/verify") {
    return send(response, 404, "application/json", JSON.stringify({ error: "not_found" }));
  }
  const raw = await readBody(request);
  let submission = "";
  try {
    submission = String(JSON.parse(raw).submission ?? "");
  } catch {
    submission = "";
  }
  const correct = timingSafeEqual(
    Buffer.from(sha256(submission.trim()), "hex"),
    Buffer.from(sha256(FLAG), "hex"),
  );
  // The failure message must not leak the expected flag or scoring internals.
  send(
    response,
    200,
    "application/json",
    JSON.stringify({
      correct,
      message: correct ? "Flag accepted." : "That is not the flag for this challenge.",
    }),
  );
});

verify.listen(8081, "0.0.0.0", () => console.log("verify on :8081"));
