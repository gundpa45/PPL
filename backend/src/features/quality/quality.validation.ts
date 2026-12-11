import { z } from "zod";
import { REWORK_STATUSES } from "../../config/constants.js";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const inspectionIdParamSchema = z.object({
  inspectionId: z.string().uuid("Invalid inspection ID"),
});

export const createInspectionSchema = z
  .object({
    orderId: z.string().uuid("Invalid production order ID"),
    operationCode: z.string().trim().toUpperCase().min(2).max(32),
    parameterSummary: z.string().trim().min(2, "Quality parameter is required").max(200),
    inspectedQty: z.coerce
      .number()
      .int("Inspection quantity must be a whole number")
      .positive("Inspection quantity must be greater than zero")
      .max(1_000_000),
    acceptedQty: z.coerce.number().int().min(0).max(1_000_000),
    rejectedQty: z.coerce.number().int().min(0).max(1_000_000),
    reworkQty: z.coerce.number().int().min(0).max(1_000_000).default(0),
    defectCategory: z.string().trim().max(160).default("None"),
    remarks: z.string().trim().min(1, "Please enter inspection remarks.").max(1000),
    inspectionDate: z
      .string()
      .regex(isoDateRegex, "Inspection date must be YYYY-MM-DD")
      .optional(),
  })
  .superRefine((val, ctx) => {
    if (val.acceptedQty + val.rejectedQty > val.inspectedQty) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["acceptedQty"],
        message: "Accepted quantity + Rejected quantity cannot exceed Inspected quantity.",
      });
    }
    if (val.reworkQty > val.rejectedQty) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["reworkQty"],
        message: "Rework quantity cannot exceed Rejected quantity.",
      });
    }
    if (val.rejectedQty > 0 && (!val.defectCategory || val.defectCategory === "None")) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["defectCategory"],
        message: "Please select a Defect Category when rejected units exist.",
      });
    }
  });

export const updateReworkSchema = z.object({
  reworkStatus: z.enum(REWORK_STATUSES).refine(
    (s) =>
      s === "In Rework" ||
      s === "Reinspected - Accepted" ||
      s === "Reinspected - Scrapped",
    { message: "Invalid rework transition status." },
  ),
  reworkRemarks: z
    .string()
    .trim()
    .min(1, "Please enter rework / reinspection remarks.")
    .max(1000),
});

export type CreateInspectionInput = z.infer<typeof createInspectionSchema>;
export type UpdateReworkInput = z.infer<typeof updateReworkSchema>;
