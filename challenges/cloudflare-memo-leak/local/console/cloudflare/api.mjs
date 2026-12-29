import { query } from "./runner.mjs";

const prefix = "/client/v4/accounts/" + "0".repeat(32);
export const envelope = (result, errors = []) => ({ success: !errors.length, errors, messages: [], result });

export function api({ script, database, binding }, history) {
  const scripts = prefix + "/workers/scripts";
  const item = scripts + "/" + script;
  const deployments = item + "/deployments";
  const databases = prefix + "/d1/database";
  return {
    ["GET " + scripts]: () => [{ id: script, version: history.live().version }],
    ["GET " + item]: () => ({ id: script, ...history.live(), database, binding }),
    ["PUT " + item]: data => history.deploy(data.source),
    ["GET " + deployments]: () => history.list(),
    ["POST " + deployments]: data => history.rollback(data.version),
    ["GET " + databases]: () => [{ uuid: database, name: database }],
    ["POST " + databases + "/" + database + "/query"]: async data => (await query(database, data)).results,
  };
}
