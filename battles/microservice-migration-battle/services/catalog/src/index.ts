import { serve } from "@hono/node-server";
import { createCatalogApp, type ServicePlatform } from "./app";

/** Each place sets a variable of its own. Nobody has to configure anything. */
function whereItRuns(): ServicePlatform {
  if (process.env.AWS_LAMBDA_FUNCTION_NAME) return "lambda";
  if (process.env.ECS_CONTAINER_METADATA_URI_V4) return "ecs";
  return "ec2";
}

const port = Number.parseInt(process.env.PORT ?? "8080", 10);
const platform = whereItRuns();

serve({ fetch: createCatalogApp(platform).fetch, port }, (info) => {
  console.log(`[catalog] listening on :${info.port} (platform=${platform})`);
});
