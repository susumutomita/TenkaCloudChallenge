import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Ajv2020 from "ajv/dist/2020";
import schema from "../SCHEMA.json";
import { checkCompositeRefs } from "./validate-problems";

const root = join(import.meta.dir, "..");
const signIn = readFileSync(join(root, "challenges/hello-world/template.yaml"), "utf8");
const internal = `Resources:
  Queue:
    Type: AWS::SQS::Queue
Outputs:
  QueueUrl:
    Value: !Ref Queue
`;

/** A problem whose stacks come from templates of their own; the first one has the sign-in role. */
function problem(files: Record<string, string>, entries = Object.keys(files)) {
  const dir = mkdtempSync(join(tmpdir(), "composite-targets-"));
  mkdirSync(join(dir, "stacks"));
  for (const [path, text] of Object.entries(files)) writeFileSync(join(dir, path), text);
  const targets = entries.map((entry, index) => ({
    id: `stack-${index}`,
    provider: "aws",
    engine: "cloudformation",
    entry,
  }));
  const meta = {
    instructions: "調査する",
    description: "運営向け",
    i18n: { en: { instructions: "Investigate", description: "Operator context" } },
    runtime: { kind: "composite", targets },
  };
  try {
    return checkCompositeRefs(dir, meta).errors;
  } finally {
    rmSync(dir, { recursive: true });
  }
}

test("every AWS target can have its own template, and one of them holds the sign-in role", () => {
  expect(problem({ "template.yaml": signIn, "stacks/queue.yaml": internal })).toEqual([]);
  expect(problem({ "stacks/a.yaml": internal, "stacks/b.yaml": internal })).toContainEqual(
    expect.stringContaining("SignInLocalDevelopmentAccess"),
  );
});

test("a sign-in role without the baseline is reported although another template has it", () => {
  const incomplete = `${internal.replace("Outputs:", "  ParticipantViewerRole:\n    Type: AWS::IAM::Role\nOutputs:")}`;
  expect(problem({ "template.yaml": signIn, "stacks/role.yaml": incomplete })).toContainEqual(
    expect.stringContaining("stacks/role.yaml: ParticipantViewerRole"),
  );
});

test("a target's template is a YAML file inside the problem directory", () => {
  const files = { "template.yaml": signIn, "stacks/queue.json": "{}" };
  expect(problem(files)).toEqual([
    "runtime.targets[stack-1].entry must be a YAML template inside the problem directory",
  ]);
  expect(problem({ "template.yaml": signIn }, ["template.yaml", "stacks/../template.yaml"])).toEqual([
    "runtime.targets[stack-1].entry must be a YAML template inside the problem directory",
  ]);
});

test("the schema has no upper limit on the number of targets", () => {
  const { targets } = schema.properties.runtime.oneOf.flatMap((option) =>
    "targets" in (option.properties ?? {}) ? [option.properties] : [],
  )[0] as { targets: object };
  const validate = new Ajv2020({ strict: false }).compile({ $defs: schema.$defs, ...targets });
  const many = Array.from({ length: 150 }, (_, index) => ({
    id: `stack-${index}`,
    provider: "aws",
    engine: "cloudformation",
    entry: `stacks/${index}.yaml`,
  }));
  expect(validate(many), JSON.stringify(validate.errors)).toBe(true);
  expect(validate(many.slice(0, 1))).toBe(false);
});
