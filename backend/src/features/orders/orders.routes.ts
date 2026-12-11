import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler.js";
import { validateBody, validateParams, validateQuery } from "../../middleware/validate.js";
import { requireAnyPermission, requireAuth, requirePermission } from "../auth/auth.middleware.js";
import {
  handleCreateManualOrder,
  handleGetOrderDetails,
  handleListOrders,
  handleSubmitMaterialRequest,
} from "./orders.controller.js";
import {
  createManualOrderSchema,
  listOrdersQuerySchema,
  materialRequestParamSchema,
  orderIdParamSchema,
  submitMaterialRequestSchema,
} from "./orders.validation.js";

export const ordersRouter = Router();

ordersRouter.use(requireAuth);

ordersRouter.get(
  "/",
  requirePermission("orders:view"),
  validateQuery(listOrdersQuerySchema),
  asyncHandler(handleListOrders),
);

ordersRouter.post(
  "/manual",
  requirePermission("orders:create_manual"),
  validateBody(createManualOrderSchema),
  asyncHandler(handleCreateManualOrder),
);

ordersRouter.get(
  "/:orderId",
  requirePermission("orders:view"),
  validateParams(orderIdParamSchema),
  asyncHandler(handleGetOrderDetails),
);

ordersRouter.post(
  "/:orderId/materials/:materialId/requests",
  requireAnyPermission("orders:create_manual", "execution:start_pause_resume"),
  validateParams(materialRequestParamSchema),
  validateBody(submitMaterialRequestSchema),
  asyncHandler(handleSubmitMaterialRequest),
);
