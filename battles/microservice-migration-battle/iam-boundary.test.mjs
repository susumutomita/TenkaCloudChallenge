import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";

/**
 * What a participant may do in the AWS account. They create Lambda functions and ECS services
 * there, and each of those runs with a role. So the roles they can hand over decide how far they
 * reach. These tests read template.yaml. They do not prove how AWS evaluates the policies.
 */

const read = (name) => readFileSync(fileURLToPath(new URL(name, import.meta.url)), "utf8");

// CloudFormation's short forms, as the long forms that it makes of them.
const scalar = (tag, key) => ({ tag, resolve: (value) => ({ [key]: value }) });
const list = (tag, key) => ({ tag, collection: "seq", resolve: (seq) => ({ [key]: seq.toJSON() }) });
const customTags = [
  scalar("!Ref", "Ref"),
  scalar("!Sub", "Fn::Sub"),
  scalar("!GetAtt", "Fn::GetAtt"),
  scalar("!GetAZs", "Fn::GetAZs"),
  list("!Select", "Fn::Select"),
  list("!Split", "Fn::Split"),
  list("!Join", "Fn::Join"),
];
const template = parse(read("./template.yaml"), { customTags });
const metadata = JSON.parse(read("./metadata.json"));

const asList = (value) => (Array.isArray(value) ? value : value === undefined ? [] : [value]);
const statements = (role) =>
  asList(template.Resources[role].Properties.Policies).flatMap((policy) => policy.PolicyDocument.Statement);
const participant = statements("ParticipantViewerRole");
const allows = (action) => participant.filter((statement) => asList(statement.Action).includes(action));
const SERVICES = ["users", "orders", "catalog"];
const named = (kind) => SERVICES.map((name) => ({ "Fn::Sub": `${kind}\${Shop.Value}-${name}` }));

test("a participant cannot create or change a role", () => {
  const iam = participant.flatMap((statement) => asList(statement.Action)).filter((action) => /^(iam:|\*)/.test(action));
  assert.deepEqual([...new Set(iam)].sort(), ["iam:CreateServiceLinkedRole", "iam:ListRoles", "iam:PassRole"]);
  for (const statement of allows("iam:CreateServiceLinkedRole")) {
    assert.deepEqual(statement.Condition, { StringEquals: { "iam:AWSServiceName": "ecs.amazonaws.com" } });
  }
});

test("a participant hands over only the three roles of the stack, each to its own service", () => {
  const handed = allows("iam:PassRole").map((statement) => [
    statement.Resource["Fn::GetAtt"],
    statement.Condition.StringEquals["iam:PassedToService"],
  ]);
  assert.deepEqual(handed, [
    ["LambdaRole.Arn", "lambda.amazonaws.com"],
    ["EcsTaskRole.Arn", "ecs-tasks.amazonaws.com"],
    ["EcsInfrastructureRole.Arn", "ecs.amazonaws.com"],
  ]);
  for (const role of ["LambdaRole", "EcsTaskRole", "EcsInfrastructureRole"]) {
    const { ManagedPolicyArns, Policies } = template.Resources[role].Properties;
    assert.equal(Policies, undefined, `${role} has rights beyond AWS's own policy`);
    assert.equal(ManagedPolicyArns.length, 1);
    assert.match(ManagedPolicyArns[0], /^arn:aws:iam::aws:policy\/service-role\//);
  }
});

test("whatever a participant can create has a name that the removal looks for", () => {
  const functions = named("arn:aws:lambda:${AWS::Region}:${AWS::AccountId}:function:");
  const services = named("arn:aws:ecs:${AWS::Region}:${AWS::AccountId}:service/default/");
  assert.deepEqual(allows("lambda:CreateFunction").map((statement) => statement.Resource), [functions]);
  assert.deepEqual(allows("ecs:CreateExpressGatewayService").map((statement) => statement.Resource), [services]);

  const removal = statements("ClearRole");
  const removes = (action) => removal.filter((statement) => asList(statement.Action).includes(action));
  assert.deepEqual(removes("lambda:DeleteFunction").map((statement) => statement.Resource), [functions]);
  assert.deepEqual(removes("ecs:DeleteExpressGatewayService").map((statement) => statement.Resource), [services]);
  assert.deepEqual(template.Resources.ClearWhatTheTeamMade.Properties.Names, named(""));
});

test("the removal runs before the network and the roles that ECS needs for it are gone", () => {
  const first = template.Resources.ClearWhatTheTeamMade.DependsOn;
  for (const needed of ["RtRoute", "RtAssocA", "RtAssocB", "EcsInfrastructureRole"]) assert.ok(first.includes(needed), needed);
  assert.equal(template.Resources.ParticipantViewerRole.DependsOn, "ClearWhatTheTeamMade");
});

test("nothing scores before the team starts, and one press registers every service", () => {
  assert.equal(template.Outputs.BaseUrl.Value, "");
  assert.deepEqual(template.Outputs.BaseUrlHint.Value, { "Fn::Sub": "http://${Ec2.PublicDnsName}" });
  assert.deepEqual(
    metadata.endpoints.map(({ slot, default: { key, appendPath } }) => [slot, key, appendPath]),
    SERVICES.map((name) => [name, "BaseUrl", `/${name}`]),
  );
});

test("the first command of the text sets every name that the other commands use", () => {
  const setup = template.Outputs.SetupCommand.Value["Fn::Sub"];
  const set = new Set([...setup.matchAll(/ ([A-Z_]+)=/g)].map((match) => match[1]));
  for (const texts of [metadata, metadata.i18n.en]) {
    const used = [...texts.instructions.matchAll(/\$([A-Z_]{4,})/g)].map((match) => match[1]);
    assert.deepEqual([...new Set(used)].filter((name) => !set.has(name)), []);
    assert.ok(used.length > 10);
  }
});
