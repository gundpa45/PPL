import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler.js";
import { validateBody, validateParams } from "../../middleware/validate.js";
import { requireAuth, requirePermission } from "../auth/auth.middleware.js";
import {
  handleAcknowledgeScmReceipt,
  handleGetHandoverWorkspace,
  handleSubmitHandover,
} from "./handover.controller.js";
import {
  handoverIdParamSchema,
  submitHandoverSchema,
  updateScmReceiptSchema,
} from "./handover.validation.js";

export const handoverRouter = Router();

handoverRouter.use(requireAuth);

handoverRouter.get(
  "/workspace",
  requirePermission("handover:view"),
  asyncHandler(handleGetHandoverWorkspace),
);

handoverRouter.post(
  "/",
  requirePermission("handover:submit"),
  validateBody(submitHandoverSchema),
  asyncHandler(handleSubmitHandover),
);

handoverRouter.patch(
  "/:handoverId/scm-receipt",
  requirePermission("handover:submit"),
  validateParams(handoverIdParamSchema),
  validateBody(updateScmReceiptSchema),
  asyncHandler(handleAcknowledgeScmReceipt),
);
