import type { Request, Response } from "express";
import {
  fetchExecutionWorkspace,
  recordOperationOutput,
  transitionOperation,
} from "./execution.repository.js";
import type { RecordOutputInput, TransitionOperationInput } from "./execution.validation.js";

export async function handleGetExecutionWorkspace(_req: Request, res: Response): Promise<void> {
  const data = await fetchExecutionWorkspace();
  res.json({ data });
}

export async function handleTransitionOperation(
  req: Request<{ operationId: string }, unknown, TransitionOperationInput>,
  res: Response,
): Promise<void> {
  const updated = await transitionOperation(req.params.operationId, req.body, req.user!);
  res.json({ data: updated });
}

export async function handleRecordOutput(
  req: Request<{ operationId: string }, unknown, RecordOutputInput>,
  res: Response,
): Promise<void> {
  const updated = await recordOperationOutput(req.params.operationId, req.body, req.user!);
  res.status(201).json({ data: updated });
}
