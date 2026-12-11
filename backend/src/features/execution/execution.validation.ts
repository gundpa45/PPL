import { z } from "zod";

export const operationIdParamSchema = z.object({
  operationId: z.string().uuid("Invalid operation ID"),
});

export const transitionOperationSchema = z
  .object({
    action: z.enum(["START", "PAUSE", "RESUME", "COMPLETE"]),
    reason: z.string().trim().max(240).optional(),
    remarks: z.string().trim().max(1000).default(""),
  })
  .superRefine((val, ctx) => {
    if (val.action === "PAUSE") {
      if (!val.reason || val.reason.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["reason"],
          message: "Please select a downtime / pause reason.",
        });
      }
      if (!val.remarks || val.remarks.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["remarks"],
          message: "Please enter pause remarks for the activity log.",
        });
      }
    }
  });

export const recordOutputSchema = z.object({
  outputQty: z.coerce
    .number()
    .int("Output quantity must be a positive whole number")
    .positive("Output quantity must be greater than zero")
    .max(1_000_000),
  remarks: z.string().trim().max(1000).default(""),
  timestamp: z
    .string()
    .datetime({ offset: true, message: "Timestamp must be a valid ISO-8601 datetime" })
    .optional(),
});

export type TransitionOperationInput = z.infer<typeof transitionOperationSchema>;
export type RecordOutputInput = z.infer<typeof recordOutputSchema>;
