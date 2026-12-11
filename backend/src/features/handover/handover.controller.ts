import type { Request, Response } from "express";
import type { ParamsDictionary } from "express-serve-static-core";
import {
  acknowledgeScmReceipt,
  fetchHandoverWorkspace,
  submitFinishedGoodsHandover,
} from "./handover.repository.js";
import type { SubmitHandoverInput, UpdateScmReceiptInput } from "./handover.validation.js";

export async function handleGetHandoverWorkspace(_req: Request, res: Response): Promise<void> {
  const data = await fetchHandoverWorkspace();
  res.json({ data });
}

export async function handleSubmitHandover(
  req: Request<ParamsDictionary, unknown, SubmitHandoverInput>,
  res: Response,
): Promise<void> {
  const created = await submitFinishedGoodsHandover(req.body, req.user!);
  res.status(201).json({ data: created });
}

export async function handleAcknowledgeScmReceipt(
  req: Request<{ handoverId: string }, unknown, UpdateScmReceiptInput>,
  res: Response,
): Promise<void> {
  const updated = await acknowledgeScmReceipt(req.params.handoverId, req.body, req.user!);
  res.json({ data: updated });
}
