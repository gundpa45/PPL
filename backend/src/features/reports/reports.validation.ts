import { z } from "zod";
import { ORDER_STATUSES, REPORT_TYPES } from "../../config/constants.js";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const reportTypeParamSchema = z.object({
  reportType: z.enum(REPORT_TYPES),
});

export const reportFilterQuerySchema = z.object({
  dateFrom: z.string().regex(isoDateRegex, "dateFrom must be YYYY-MM-DD").optional(),
  dateTo: z.string().regex(isoDateRegex, "dateTo must be YYYY-MM-DD").optional(),
  orderId: z.string().uuid("Invalid orderId").optional(),
  productCode: z.string().trim().toUpperCase().max(32).optional(),
  status: z.enum(ORDER_STATUSES).optional(),
  format: z.enum(["json", "csv"]).default("json"),
});

export type ReportFilterQuery = z.infer<typeof reportFilterQuerySchema>;
