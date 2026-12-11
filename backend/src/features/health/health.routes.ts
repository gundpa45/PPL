import { Router } from "express";
import { env } from "../../config/env.js";
import { pingDatabase } from "../../db/pool.js";

export const healthRouter = Router();

healthRouter.get("/health", (_request, response) => {
  response.json({
    status: "ok",
    service: "talentedge-production-api",
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get("/health/ready", async (_request, response) => {
  try {
    await pingDatabase();
    response.json({
      status: "ready",
      database: "connected",
      neonBranch: env.NEON_BRANCH ?? null,
      timestamp: new Date().toISOString(),
    });
  } catch {
    response.status(503).json({
      status: "not_ready",
      database: "disconnected",
      timestamp: new Date().toISOString(),
    });
  }
});
