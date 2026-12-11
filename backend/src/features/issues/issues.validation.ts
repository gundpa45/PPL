import { z } from "zod";
import { ISSUE_CATEGORIES, ISSUE_IMPACTS, ISSUE_STATUSES } from "../../config/constants.js";

export const issueIdParamSchema = z.object({
  issueId: z.string().uuid("Invalid issue ID"),
});

export const createIssueSchema = z.object({
  orderId: z.string().uuid("Invalid production order ID"),
  operationCode: z.string().trim().toUpperCase().min(2).max(32),
  category: z.enum(ISSUE_CATEGORIES),
  downtimeReason: z.string().trim().min(2, "Downtime reason is required").max(200),
  description: z.string().trim().min(1, "Issue description is required.").max(2000),
  impact: z.enum(ISSUE_IMPACTS),
  assignedOwner: z.string().trim().min(2).max(120).default("Production Supervisor"),
});

export const updateIssueStatusSchema = z
  .object({
    status: z.enum(ISSUE_STATUSES).refine((s) => s !== "Open", {
      message: "Issue status can only be updated to 'In Progress' or 'Resolved'.",
    }),
    resolutionRemarks: z.string().trim().max(2000).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.status === "Resolved" && (!val.resolutionRemarks || val.resolutionRemarks.trim().length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["resolutionRemarks"],
        message: "Resolution remarks are required to resolve an issue.",
      });
    }
  });

export type CreateIssueInput = z.infer<typeof createIssueSchema>;
export type UpdateIssueStatusInput = z.infer<typeof updateIssueStatusSchema>;
