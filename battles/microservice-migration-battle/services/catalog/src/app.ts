import { Hono } from "hono";

export type ServicePlatform = "ec2" | "lambda" | "ecs";

const SERVICE_NAME = "catalog";
const SCORE = 99;

// The old phone app crashed when an answer came too fast, so it gets its answer two seconds
// later. (The app was repaired last year. It can take fast answers now.)
const WAIT_FOR_OLD_APP_MS = 2_000;

export function createCatalogApp(platform: ServicePlatform): Hono {
  const app = new Hono();
  app.get("/meta", (c) => c.json({ service: SERVICE_NAME, platform, version: "1.0.0" }));
  app.get("/score", async (c) => {
    if (c.req.query("legacy") === "true") {
      await new Promise((resolve) => setTimeout(resolve, WAIT_FOR_OLD_APP_MS));
    }
    return c.json({ score: SCORE });
  });
  app.get("/healthz", (c) => c.json({ ok: true, service: SERVICE_NAME }));
  return app;
}
