import type { Request, Response } from "express";
import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler.js";
import { requireAuth, requirePermission } from "../auth/auth.middleware.js";
import { fetchDashboardSnapshot } from "./dashboard.repository.js";

async function handleGetDashboardSnapshot(_req: Request, res: Response): Promise<void> {
  const snapshot = await fetchDashboardSnapshot();
  res.json({ data: snapshot });
}

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth, requirePermission("dashboard:view"));
dashboardRouter.get("/snapshot", asyncHandler(handleGetDashboardSnapshot));
