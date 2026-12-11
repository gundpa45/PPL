import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler.js";
import { validateBody, validateParams } from "../../middleware/validate.js";
import { requireAnyPermission, requireAuth, requirePermission } from "../auth/auth.middleware.js";
import {
  handleGetExecutionWorkspace,
  handleRecordOutput,
  handleTransitionOperation,
} from "./execution.controller.js";
import {
  operationIdParamSchema,
  recordOutputSchema,
  transitionOperationSchema,
} from "./execution.validation.js";

export const executionRouter = Router();

executionRouter.use(requireAuth);

executionRouter.get(
  "/workspace",
  requirePermission("execution:view"),
  asyncHandler(handleGetExecutionWorkspace),
);

executionRouter.post(
  "/operations/:operationId/transition",
  requireAnyPermission("execution:start_pause_resume", "execution:complete_operation"),
  validateParams(operationIdParamSchema),
  validateBody(transitionOperationSchema),
  asyncHandler(handleTransitionOperation),
);

executionRouter.post(
  "/operations/:operationId/output",
  requirePermission("execution:record_output"),
  validateParams(operationIdParamSchema),
  validateBody(recordOutputSchema),
  asyncHandler(handleRecordOutput),
);
