/**
 * Builds the finished files of Battles next to their sources. TenkaCloud takes these files as they
 * are: it has no TypeScript, no React and no bundler.
 *
 * | Declared in metadata.json                       | Finished file            |
 * | ----------------------------------------------- | ------------------------ |
 * | `dashboard.slots`, one component for each slot  | `portal/panels.js`       |
 * | `interTeamCoordination.plugin`                  | `coordination/plugin.js` |
 *
 *   bun run scripts/build-battles.ts           writes them
 *   bun run scripts/build-battles.ts --check   fails when one of them is not what it would write
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type BuildOptions, type Metafile, build } from "esbuild";

const ROOT = join(import.meta.dir, "..");
const WRITTEN = "// Written by `make build`. Do not edit.\n";
const PANEL_PACKAGES = ["react", "react-dom", "scheduler"];

/** Rules, seeds and answers that only the host may know. A participant can read every panel. */
const SERVER_ONLY = [
  /^battles\/crypto-battle\/game\/src\/(?:reducer|fixtures|prng|secret|seed)/u,
  /^battles\/forensic-casebook\/(?:game|coordination)\//u,
];

interface Finished {
  readonly path: string;
  readonly text: string;
}

const COMMON = {
  absWorkingDir: ROOT,
  bundle: true,
  charset: "utf8",
  legalComments: "none",
  logLevel: "silent",
  metafile: true,
  target: "es2023",
  write: false,
} satisfies BuildOptions;

async function bundled(options: BuildOptions): Promise<{ text: string; metafile: Metafile }> {
  const { outputFiles, metafile } = await build({ ...COMMON, ...options });
  if (outputFiles?.length !== 1 || !metafile)
    throw new Error("A finished file is one script: import no styles and no assets.");
  return { text: outputFiles[0].text, metafile };
}

/** Every module that a panel takes along is the problem's own, or React. */
export function assertForBrowsers(battle: string, modules: readonly string[]): void {
  const allowed = [
    `${battle}/portal/`,
    `${battle}/game/`,
    "runtimes/battle/",
    ...PANEL_PACKAGES.map((name) => `node_modules/${name}/`),
  ];
  for (const module of modules) {
    if (SERVER_ONLY.some((pattern) => pattern.test(module)))
      throw new Error(`${module} is only for the host, but a panel imports it.`);
    if (!allowed.some((place) => module.startsWith(place)))
      throw new Error(`A panel of ${battle} imports ${module}, which nobody reviewed for browsers.`);
  }
}

function licenses(modules: readonly string[]): string {
  const used = PANEL_PACKAGES.filter((name) =>
    modules.some((module) => module.startsWith(`node_modules/${name}/`)),
  );
  const texts = used.map((name) => {
    const { version } = JSON.parse(readFileSync(join(ROOT, `node_modules/${name}/package.json`), "utf8"));
    const license = readFileSync(join(ROOT, `node_modules/${name}/LICENSE`), "utf8").trim();
    return `${name} ${version}\n\n${license}`;
  });
  return texts.length > 0 ? `/*\nThis file contains:\n\n${texts.join("\n\n")}\n*/\n` : "";
}

/** One script with the panels of a problem, so that they share React and what they remember. */
async function panels(battle: string, slots: Record<string, string>): Promise<Finished> {
  const entry = [
    'import { mounted } from "./runtimes/battle/panel.js";',
    ...Object.entries(slots).flatMap(([slot, path]) => [
      `import ${slot}Panel from ${JSON.stringify(`./${battle}/${path}`)};`,
      `export const ${slot} = mounted(${slot}Panel);`,
    ]),
  ].join("\n");
  const { text, metafile } = await bundled({
    // A problem's own packages are for its development and may be of another version.
    alias: { react: join(ROOT, "node_modules/react"), "react-dom": join(ROOT, "node_modules/react-dom") },
    define: { "process.env.NODE_ENV": '"production"' },
    format: "esm",
    jsx: "automatic",
    minify: true,
    stdin: { contents: entry, resolveDir: ROOT, sourcefile: "runtimes/battle/entry.js" },
  });
  const modules = Object.keys(metafile.inputs);
  assertForBrowsers(battle, modules);
  return { path: `${battle}/portal/panels.js`, text: WRITTEN + text + licenses(modules) };
}

/** The rules of a match. The host gives them `node:crypto`, and nothing else. */
async function plugin(battle: string, path: string): Promise<Finished> {
  const { text } = await bundled({
    alias: {
      "@tenkacloud/coordination-plugin-sdk": join(ROOT, "runtimes/battle/coordination-plugin-sdk.js"),
    },
    entryPoints: [`${battle}/${path}`],
    external: ["node:crypto"],
    format: "cjs",
  });
  return { path: `${battle}/coordination/plugin.js`, text: WRITTEN + text };
}

export async function finishedFiles(): Promise<Finished[]> {
  const files: Promise<Finished>[] = [];
  for (const id of readdirSync(join(ROOT, "battles")).sort()) {
    const battle = `battles/${id}`;
    if (!existsSync(join(ROOT, battle, "metadata.json"))) continue;
    const metadata = JSON.parse(readFileSync(join(ROOT, battle, "metadata.json"), "utf8"));
    const slots = metadata.dashboard?.slots;
    if (slots) files.push(panels(battle, slots));
    const source = metadata.interTeamCoordination?.plugin;
    if (source) files.push(plugin(battle, source));
  }
  return Promise.all(files);
}

if (import.meta.main) {
  const check = process.argv.includes("--check");
  const outdated: string[] = [];
  for (const { path, text } of await finishedFiles()) {
    const file = join(ROOT, path);
    if (existsSync(file) && readFileSync(file, "utf8") === text) continue;
    if (check) outdated.push(path);
    else writeFileSync(file, text);
    if (!check) console.log(`Wrote ${path} (${Math.ceil(Buffer.byteLength(text) / 1024)} KiB)`);
  }
  if (outdated.length > 0) {
    console.error(`Not what their sources say. Run \`make build\` and commit:\n${outdated.join("\n")}`);
    process.exit(1);
  }
}
