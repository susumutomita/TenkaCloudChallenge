// Written by `make build`. Do not edit.
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// battles/microservice-migration-battle/coordination/router.ts
var router_exports = {};
__export(router_exports, {
  default: () => router_default
});
module.exports = __toCommonJS(router_exports);

// runtimes/battle/coordination-plugin-sdk.js
var defineCoordinationPlugin = (plugin) => plugin;

// battles/microservice-migration-battle/coordination/router.ts
var SERVICES = ["users", "orders", "catalog"];
var isService = (s) => SERVICES.includes(s);
var router = {
  initialState: (ctx) => ({
    routes: Object.fromEntries(ctx.teamIds.map((teamId) => [teamId, {}]))
  }),
  validateOp: (_state, _teamId, op) => {
    if (!isService(op.service)) return { ok: false, error: "unknown_service" };
    if (op.kind === "register" && !op.url.startsWith("https://")) {
      return { ok: false, error: "must_be_https" };
    }
    return { ok: true };
  },
  applyOp: (state, teamId, op) => {
    const current = state.routes[teamId] ?? {};
    if (op.kind === "register") {
      return {
        ...state,
        routes: { ...state.routes, [teamId]: { ...current, [op.service]: op.url } }
      };
    }
    const { [op.service]: _removed, ...rest } = current;
    return { ...state, routes: { ...state.routes, [teamId]: rest } };
  },
  projectForTeam: (state) => ({ directory: state.routes })
};
var router_default = defineCoordinationPlugin(router);
