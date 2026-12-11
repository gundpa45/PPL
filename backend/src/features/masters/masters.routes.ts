import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler.js";
import { validateBody, validateParams } from "../../middleware/validate.js";
import { requireAuth, requirePermission } from "../auth/auth.middleware.js";
import {
  handleGetAllMasters,
  handleSaveDefectReason,
  handleSaveDowntimeReason,
  handleSaveOperation,
  handleSaveQualityParameter,
  handleSaveRouting,
  handleSaveWorkCentre,
  handleToggleMasterStatus,
} from "./masters.controller.js";
import {
  defectReasonMasterSchema,
  downtimeReasonMasterSchema,
  masterTypeParamSchema,
  operationMasterSchema,
  qualityParameterMasterSchema,
  routingMasterSchema,
  toggleStatusSchema,
  uuidParamSchema,
  workCentreMasterSchema,
} from "./masters.validation.js";

export const mastersRouter = Router();

mastersRouter.use(requireAuth);

mastersRouter.get("/", requirePermission("masters:view"), asyncHandler(handleGetAllMasters));

mastersRouter.post(
  "/operations",
  requirePermission("masters:manage"),
  validateBody(operationMasterSchema),
  asyncHandler(handleSaveOperation),
);
mastersRouter.put(
  "/operations/:id",
  requirePermission("masters:manage"),
  validateParams(uuidParamSchema),
  validateBody(operationMasterSchema),
  asyncHandler(handleSaveOperation),
);

mastersRouter.post(
  "/work-centres",
  requirePermission("masters:manage"),
  validateBody(workCentreMasterSchema),
  asyncHandler(handleSaveWorkCentre),
);
mastersRouter.put(
  "/work-centres/:id",
  requirePermission("masters:manage"),
  validateParams(uuidParamSchema),
  validateBody(workCentreMasterSchema),
  asyncHandler(handleSaveWorkCentre),
);

mastersRouter.post(
  "/routings",
  requirePermission("masters:manage"),
  validateBody(routingMasterSchema),
  asyncHandler(handleSaveRouting),
);
mastersRouter.put(
  "/routings/:id",
  requirePermission("masters:manage"),
  validateParams(uuidParamSchema),
  validateBody(routingMasterSchema),
  asyncHandler(handleSaveRouting),
);

mastersRouter.post(
  "/quality-parameters",
  requirePermission("masters:manage"),
  validateBody(qualityParameterMasterSchema),
  asyncHandler(handleSaveQualityParameter),
);
mastersRouter.put(
  "/quality-parameters/:id",
  requirePermission("masters:manage"),
  validateParams(uuidParamSchema),
  validateBody(qualityParameterMasterSchema),
  asyncHandler(handleSaveQualityParameter),
);

mastersRouter.post(
  "/defect-reasons",
  requirePermission("masters:manage"),
  validateBody(defectReasonMasterSchema),
  asyncHandler(handleSaveDefectReason),
);
mastersRouter.put(
  "/defect-reasons/:id",
  requirePermission("masters:manage"),
  validateParams(uuidParamSchema),
  validateBody(defectReasonMasterSchema),
  asyncHandler(handleSaveDefectReason),
);

mastersRouter.post(
  "/downtime-reasons",
  requirePermission("masters:manage"),
  validateBody(downtimeReasonMasterSchema),
  asyncHandler(handleSaveDowntimeReason),
);
mastersRouter.put(
  "/downtime-reasons/:id",
  requirePermission("masters:manage"),
  validateParams(uuidParamSchema),
  validateBody(downtimeReasonMasterSchema),
  asyncHandler(handleSaveDowntimeReason),
);

mastersRouter.patch(
  "/:masterType/:id/status",
  requirePermission("masters:manage"),
  validateParams(masterTypeParamSchema),
  validateBody(toggleStatusSchema),
  asyncHandler(handleToggleMasterStatus),
);
