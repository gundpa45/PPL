import type { Request, Response } from "express";
import type { ParamsDictionary } from "express-serve-static-core";
import { ordersService } from "./orders.service.js";
import type {
  CreateManualOrderInput,
  ListOrdersQuery,
  SubmitMaterialRequestInput,
} from "./orders.validation.js";

export async function handleListOrders(_req: Request, res: Response): Promise<void> {
  const query = res.locals.validatedQuery as ListOrdersQuery;
  const result = await ordersService.listOrders(query);
  res.json({ data: result.items, meta: result.meta });
}

export async function handleGetOrderDetails(
  req: Request<{ orderId: string }>,
  res: Response,
): Promise<void> {
  const details = await ordersService.getOrderDetails(req.params.orderId);
  res.json({ data: details });
}

export async function handleCreateManualOrder(
  req: Request<ParamsDictionary, unknown, CreateManualOrderInput>,
  res: Response,
): Promise<void> {
  const created = await ordersService.createManualOrder(req.body, req.user!);
  res.status(201).json({ data: created });
}

export async function handleSubmitMaterialRequest(
  req: Request<{ orderId: string; materialId: string }, unknown, SubmitMaterialRequestInput>,
  res: Response,
): Promise<void> {
  const updated = await ordersService.submitMaterialRequest(
    req.params.orderId,
    req.params.materialId,
    req.body,
    req.user!,
  );
  res.status(201).json({ data: updated });
}
