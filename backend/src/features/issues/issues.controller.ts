import type { Request, Response } from "express";
import type { ParamsDictionary } from "express-serve-static-core";
import {
  createProductionIssue,
  fetchIssuesWorkspace,
  updateProductionIssueStatus,
} from "./issues.repository.js";
import type { CreateIssueInput, UpdateIssueStatusInput } from "./issues.validation.js";

export async function handleGetIssuesWorkspace(_req: Request, res: Response): Promise<void> {
  const data = await fetchIssuesWorkspace();
  res.json({ data });
}

export async function handleCreateIssue(
  req: Request<ParamsDictionary, unknown, CreateIssueInput>,
  res: Response,
): Promise<void> {
  const created = await createProductionIssue(req.body, req.user!);
  res.status(201).json({ data: created });
}

export async function handleUpdateIssueStatus(
  req: Request<{ issueId: string }, unknown, UpdateIssueStatusInput>,
  res: Response,
): Promise<void> {
  const updated = await updateProductionIssueStatus(req.params.issueId, req.body, req.user!);
  res.json({ data: updated });
}
