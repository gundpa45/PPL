import { z } from "zod";
import { SCM_RECEIPT_STATUSES } from "../../config/constants.js";

export const handoverIdParamSchema = z.object({
  handoverId: z.string().uuid("Invalid handover ID"),
});

export const submitHandoverSchema = z.object({
  orderId: z.string().uuid("Invalid production order ID"),
  handoverQty: z.coerce
    .number()
    .int("Quantity to hand over must be a whole number")
    .positive("Quantity to hand over must be greater than zero")
    .max(1_000_000),
  remarks: z.string().trim().max(1000).default(""),
});

export const updateScmReceiptSchema = z.object({
  scmReceiptStatus: z.enum(SCM_RECEIPT_STATUSES).refine(
    (s) => s !== "Pending SCM Receipt",
    { message: "Receipt status must be 'Partially Received' or 'Received by SCM'." },
  ),
  scmReceiptRef: z.string().trim().min(3, "SCM GRN/Receipt reference is required").max(60),
});

export type SubmitHandoverInput = z.infer<typeof submitHandoverSchema>;
export type UpdateScmReceiptInput = z.infer<typeof updateScmReceiptSchema>;
