import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler.js";
import { validateBody, validateParams, validateQuery } from "../../middleware/validate.js";
import { requireAuth, requirePermission } from "../auth/auth.middleware.js";
import {
  handleGetSalesOrderDetails,
  handleListSalesOrders,
  handleReceiveInboundSalesOrder,
  handleVerifySalesOrder,
} from "./sales-orders.controller.js";
import {
  inboundSalesOrderSchema,
  listSalesOrdersQuerySchema,
  salesOrderRefParamSchema,
  verifySalesOrderSchema,
} from "./sales-orders.validation.js";

export const salesOrdersRouter = Router();

salesOrdersRouter.use(requireAuth);

salesOrdersRouter.get(
  "/",
  requirePermission("orders:view"),
  validateQuery(listSalesOrdersQuerySchema),
  asyncHandler(handleListSalesOrders),
);

salesOrdersRouter.post(
  "/inbound",
  requirePermission("orders:verify_sales"),
  validateBody(inboundSalesOrderSchema),
  asyncHandler(handleReceiveInboundSalesOrder),
);

salesOrdersRouter.get(
  "/:salesOrderRef",
  requirePermission("orders:view"),
  validateParams(salesOrderRefParamSchema),
  asyncHandler(handleGetSalesOrderDetails),
);

salesOrdersRouter.post(
  "/:salesOrderRef/verify",
  requirePermission("orders:verify_sales"),
  validateParams(salesOrderRefParamSchema),
  validateBody(verifySalesOrderSchema),
  asyncHandler(handleVerifySalesOrder),
);
