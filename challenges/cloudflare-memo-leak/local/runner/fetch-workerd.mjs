import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export async function install(destination) {
  const directory = join(process.env.XDG_CACHE_HOME || join(homedir(), ".cache"), "tenka");
  const { version, registry, sha256 } = JSON.parse(await readFile(new URL("workerd.json", import.meta.url)));
  const target = process.platform + "-" + (process.arch === "x64" ? "64" : process.arch);
  if (!sha256[target]) throw new Error("Unsupported runtime platform: " + target);
  const name = "workerd-" + target;
  const filename = name + "-" + version + ".tgz";
  await mkdir(directory, { recursive: true });
  const cache = join(directory, filename);
  let archive;
  let downloaded = false;
  try {
    archive = await readFile(cache);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    const response = await fetch(registry + "/" + name + "/-/" + filename, { signal: AbortSignal.timeout(90000) });
    if (!response.ok) throw new Error(filename + " HTTP " + response.status);
    archive = Buffer.from(await response.arrayBuffer());
    downloaded = true;
  }
  if (createHash("sha256").update(archive).digest("hex") !== sha256[target]) {
    throw new Error("SHA-256 mismatch for " + cache);
  }
  if (downloaded) await writeFile(cache, archive);
  const output = resolve(destination ?? directory);
  await mkdir(output, { recursive: true });
  execFileSync("tar", ["-xzf", "-", "--strip-components=2", "-C", output, "package/bin/workerd"], { input: archive });
  return join(output, "workerd");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(await install(process.argv[2]));
}
