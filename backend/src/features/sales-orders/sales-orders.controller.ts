import type { Request, Response } from "express";
import type { ParamsDictionary } from "express-serve-static-core";
import {
  getSalesOrderVerificationDetails,
  listSalesOrdersForVerification,
  receiveInboundSalesOrder,
  verifySalesOrder,
} from "./sales-orders.repository.js";
import type {
  InboundSalesOrderInput,
  ListSalesOrdersQuery,
  VerifySalesOrderInput,
} from "./sales-orders.validation.js";

export async function handleListSalesOrders(_req: Request, res: Response): Promise<void> {
  const query = res.locals.validatedQuery as ListSalesOrdersQuery;
  const items = await listSalesOrdersForVerification(query);
  res.json({ data: items });
}

export async function handleGetSalesOrderDetails(
  req: Request<{ salesOrderRef: string }>,
  res: Response,
): Promise<void> {
  const data = await getSalesOrderVerificationDetails(req.params.salesOrderRef);
  res.json({ data });
}

export async function handleVerifySalesOrder(
  req: Request<{ salesOrderRef: string }, unknown, VerifySalesOrderInput>,
  res: Response,
): Promise<void> {
  const updated = await verifySalesOrder(req.params.salesOrderRef, req.body, req.user!);
  res.json({ data: updated });
}

export async function handleReceiveInboundSalesOrder(
  req: Request<ParamsDictionary, unknown, InboundSalesOrderInput>,
  res: Response,
): Promise<void> {
  const created = await receiveInboundSalesOrder(req.body, req.user!);
  res.status(201).json({ data: created });
}
