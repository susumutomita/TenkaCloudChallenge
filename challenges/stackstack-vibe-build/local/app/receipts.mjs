import { createHash, randomBytes } from "node:crypto";

// Made at every start and held in this process's memory only: the participant's code runs in this
// container and could read an environment variable.
const SECRET = randomBytes(32).toString("hex");

/** What a participant submits for a check that passed. */
export function receipt(check) {
  const digest = createHash("sha256").update(`${check}:${SECRET}`).digest("hex");
  return `TC{${check}_${digest.slice(0, 16)}}`;
}
