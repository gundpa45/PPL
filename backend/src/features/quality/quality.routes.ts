import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler.js";
import { validateBody, validateParams } from "../../middleware/validate.js";
import { requireAuth, requirePermission } from "../auth/auth.middleware.js";
import {
  handleCreateInspection,
  handleGetQualityWorkspace,
  handleUpdateRework,
} from "./quality.controller.js";
import {
  createInspectionSchema,
  inspectionIdParamSchema,
  updateReworkSchema,
} from "./quality.validation.js";

export const qualityRouter = Router();

qualityRouter.use(requireAuth);

qualityRouter.get(
  "/workspace",
  requirePermission("quality:view"),
  asyncHandler(handleGetQualityWorkspace),
);

qualityRouter.post(
  "/inspections",
  requirePermission("quality:inspect"),
  validateBody(createInspectionSchema),
  asyncHandler(handleCreateInspection),
);

qualityRouter.patch(
  "/inspections/:inspectionId/rework",
  requirePermission("quality:rework"),
  validateParams(inspectionIdParamSchema),
  validateBody(updateReworkSchema),
  asyncHandler(handleUpdateRework),
);
