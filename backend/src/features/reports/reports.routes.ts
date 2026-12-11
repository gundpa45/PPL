import type { Request, Response } from "express";
import { Router } from "express";
import { asyncHandler } from "../../middleware/async-handler.js";
import { validateParams, validateQuery } from "../../middleware/validate.js";
import type { ReportType } from "../../types/domain.js";
import { requireAuth, requirePermission } from "../auth/auth.middleware.js";
import { fetchReportsDataset, serializeReportToCsv } from "./reports.repository.js";
import {
  reportFilterQuerySchema,
  reportTypeParamSchema,
  type ReportFilterQuery,
} from "./reports.validation.js";

async function handleGetReportsDataset(_req: Request, res: Response): Promise<void> {
  const filters = res.locals.validatedQuery as ReportFilterQuery;
  const dataset = await fetchReportsDataset(filters);
  res.json({ data: dataset });
}

async function handleGetSpecificReport(
  req: Request<{ reportType: ReportType }>,
  res: Response,
): Promise<void> {
  const filters = res.locals.validatedQuery as ReportFilterQuery;
  const dataset = await fetchReportsDataset(filters);
  const { reportType } = req.params;

  if (filters.format === "csv") {
    const { filename, csv } = serializeReportToCsv(reportType, dataset);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.send(csv);
    return;
  }

  const rowsByReport: Record<ReportType, unknown> = {
    "order-wise": dataset.orders,
    "daily-output": dataset.dailyTrend,
    "accepted-rejected": dataset.orders,
    completion: dataset.orders.filter((o) => o.status === "Completed"),
    "pending-orders": dataset.orders.filter((o) => o.status !== "Completed"),
    "issues-downtime": dataset.issues,
    "quality-inspection": dataset.inspections,
    "rework-summary": dataset.inspections.filter((q) => q.reworkStatus !== "None"),
  };

  res.json({
    data: {
      reportType,
      rows: rowsByReport[reportType],
    },
  });
}

export const reportsRouter = Router();

reportsRouter.use(requireAuth, requirePermission("reports:view"));

reportsRouter.get(
  "/dataset",
  validateQuery(reportFilterQuerySchema),
  asyncHandler(handleGetReportsDataset),
);

reportsRouter.get(
  "/:reportType",
  validateParams(reportTypeParamSchema),
  validateQuery(reportFilterQuerySchema),
  asyncHandler(handleGetSpecificReport),
);
