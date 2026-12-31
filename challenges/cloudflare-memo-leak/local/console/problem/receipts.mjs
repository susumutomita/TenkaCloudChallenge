import { createHmac } from "node:crypto";

export function receipt(seed, id) {
  const digest = createHmac("sha256", seed).update("receipt/" + id).digest("hex");
  return `TC{${id}_${digest.slice(0, 16)}}`;
}
