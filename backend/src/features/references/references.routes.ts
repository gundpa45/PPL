import type { Request, Response } from "express";
import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler.js";
import { requireAnyPermission, requireAuth } from "../auth/auth.middleware.js";
import { listSharedProducts, listSharedSalesOrders } from "./references.repository.js";

export async function getSharedReferencesBundle() {
  const [products, salesOrders] = await Promise.all([
    listSharedProducts(),
    listSharedSalesOrders(),
  ]);
  return { products, salesOrders };
}

async function handleGetReferences(_req: Request, res: Response): Promise<void> {
  const data = await getSharedReferencesBundle();
  res.json({ data });
}

async function handleGetProducts(_req: Request, res: Response): Promise<void> {
  const products = await listSharedProducts();
  res.json({ data: products });
}

async function handleGetSalesOrders(_req: Request, res: Response): Promise<void> {
  const salesOrders = await listSharedSalesOrders();
  res.json({ data: salesOrders });
}

export const referencesRouter = Router();

referencesRouter.use(requireAuth, requireAnyPermission("orders:view", "masters:view"));
referencesRouter.get("/", asyncHandler(handleGetReferences));
referencesRouter.get("/products", asyncHandler(handleGetProducts));
referencesRouter.get("/sales-orders", asyncHandler(handleGetSalesOrders));
