import type { Request, Response } from "express";
import type { ParamsDictionary } from "express-serve-static-core";
import {
  createQualityInspection,
  fetchQualityWorkspace,
  updateReworkAndReinspect,
} from "./quality.repository.js";
import type { CreateInspectionInput, UpdateReworkInput } from "./quality.validation.js";

export async function handleGetQualityWorkspace(_req: Request, res: Response): Promise<void> {
  const data = await fetchQualityWorkspace();
  res.json({ data });
}

export async function handleCreateInspection(
  req: Request<ParamsDictionary, unknown, CreateInspectionInput>,
  res: Response,
): Promise<void> {
  const created = await createQualityInspection(req.body, req.user!);
  res.status(201).json({ data: created });
}

export async function handleUpdateRework(
  req: Request<{ inspectionId: string }, unknown, UpdateReworkInput>,
  res: Response,
): Promise<void> {
  const updated = await updateReworkAndReinspect(req.params.inspectionId, req.body, req.user!);
  res.json({ data: updated });
}
