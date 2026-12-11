import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler.js";
import { validateBody, validateParams } from "../../middleware/validate.js";
import { requireAuth, requirePermission } from "../auth/auth.middleware.js";
import {
  handleCreateIssue,
  handleGetIssuesWorkspace,
  handleUpdateIssueStatus,
} from "./issues.controller.js";
import {
  createIssueSchema,
  issueIdParamSchema,
  updateIssueStatusSchema,
} from "./issues.validation.js";

export const issuesRouter = Router();

issuesRouter.use(requireAuth);

issuesRouter.get(
  "/workspace",
  requirePermission("issues:view"),
  asyncHandler(handleGetIssuesWorkspace),
);

issuesRouter.post(
  "/",
  requirePermission("issues:report"),
  validateBody(createIssueSchema),
  asyncHandler(handleCreateIssue),
);

issuesRouter.patch(
  "/:issueId/status",
  requirePermission("issues:resolve"),
  validateParams(issueIdParamSchema),
  validateBody(updateIssueStatusSchema),
  asyncHandler(handleUpdateIssueStatus),
);
