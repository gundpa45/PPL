import type { Request, Response } from "express";
import type { ParamsDictionary } from "express-serve-static-core";
import { mastersService } from "./masters.service.js";
import type {
  DefectReasonMasterInput,
  DowntimeReasonMasterInput,
  MasterTypeKey,
  OperationMasterInput,
  QualityParameterMasterInput,
  RoutingMasterInput,
  WorkCentreMasterInput,
} from "./masters.validation.js";
import type { MasterStatus } from "../../types/domain.js";

function extractIdParam(raw: string | string[] | undefined): string | undefined {
  return typeof raw === "string" ? raw : undefined;
}

export async function handleGetAllMasters(_req: Request, res: Response): Promise<void> {
  const data = await mastersService.getAllProductionMasters();
  res.json({ data });
}

export async function handleSaveOperation(
  req: Request<ParamsDictionary, unknown, OperationMasterInput>,
  res: Response,
): Promise<void> {
  const id = extractIdParam(req.params.id);
  const saved = await mastersService.saveOperation(req.body, req.user!.id, id);
  res.status(id ? 200 : 201).json({ data: saved });
}

export async function handleSaveWorkCentre(
  req: Request<ParamsDictionary, unknown, WorkCentreMasterInput>,
  res: Response,
): Promise<void> {
  const id = extractIdParam(req.params.id);
  const saved = await mastersService.saveWorkCentre(req.body, req.user!.id, id);
  res.status(id ? 200 : 201).json({ data: saved });
}

export async function handleSaveRouting(
  req: Request<ParamsDictionary, unknown, RoutingMasterInput>,
  res: Response,
): Promise<void> {
  const id = extractIdParam(req.params.id);
  const saved = await mastersService.saveRouting(req.body, req.user!.id, id);
  res.status(id ? 200 : 201).json({ data: saved });
}

export async function handleSaveQualityParameter(
  req: Request<ParamsDictionary, unknown, QualityParameterMasterInput>,
  res: Response,
): Promise<void> {
  const id = extractIdParam(req.params.id);
  const saved = await mastersService.saveQualityParameter(req.body, req.user!.id, id);
  res.status(id ? 200 : 201).json({ data: saved });
}

export async function handleSaveDefectReason(
  req: Request<ParamsDictionary, unknown, DefectReasonMasterInput>,
  res: Response,
): Promise<void> {
  const id = extractIdParam(req.params.id);
  const saved = await mastersService.saveDefectReason(req.body, req.user!.id, id);
  res.status(id ? 200 : 201).json({ data: saved });
}

export async function handleSaveDowntimeReason(
  req: Request<ParamsDictionary, unknown, DowntimeReasonMasterInput>,
  res: Response,
): Promise<void> {
  const id = extractIdParam(req.params.id);
  const saved = await mastersService.saveDowntimeReason(req.body, req.user!.id, id);
  res.status(id ? 200 : 201).json({ data: saved });
}

export async function handleToggleMasterStatus(
  req: Request<{ masterType: MasterTypeKey; id: string }, unknown, { status: MasterStatus }>,
  res: Response,
): Promise<void> {
  const updated = await mastersService.toggleStatus(
    req.params.masterType,
    req.params.id,
    req.body.status,
    req.user!.id,
  );
  res.json({ data: updated });
}
