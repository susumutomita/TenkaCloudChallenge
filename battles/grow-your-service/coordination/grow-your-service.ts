import { defineCoordinationPlugin } from "@tenkacloud/coordination-plugin-sdk";
import { applyOp, initialState, projectForTeam, teamScores, validateOp } from "../game/src/reducer";
import type { Op, Projection } from "../game/src/types";

export default defineCoordinationPlugin<ReturnType<typeof initialState>, Op, Projection>({
  initialState,
  validateOp,
  applyOp,
  projectForTeam,
  teamScores,
  stateSchemaVersion: 1,
});
