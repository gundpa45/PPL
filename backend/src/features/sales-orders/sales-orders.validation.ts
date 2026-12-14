import { z } from "zod";
import { SALES_ORDER_VERIFICATION_STATUSES } from "../../config/constants.js";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const salesOrderRefParamSchema = z.object({
  salesOrderRef: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9_-]{2,40}$/, "Invalid Sales Order reference format"),
});

export const listSalesOrdersQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  verificationStatus: z.enum(SALES_ORDER_VERIFICATION_STATUSES).optional(),
});

export const verifySalesOrderSchema = z
  .object({
    decision: z.enum(["Verified", "Clarification Requested", "Rejected"]),
    remarks: z.string().trim().max(1000).default(""),
  })
  .superRefine((val, ctx) => {
    if (
      (val.decision === "Clarification Requested" || val.decision === "Rejected") &&
      val.remarks.trim().length === 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["remarks"],
        message: `Remarks are required when marking a Sales Order as '${val.decision}'.`,
      });
    }
  });

export const inboundSalesOrderSchema = z.object({
  salesOrderRef: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9_-]{2,40}$/, "Sales Order reference must be 3-41 uppercase alphanumeric/hyphen/underscore characters"),
  customerName: z.string().trim().min(2, "Customer name is required").max(160),
  productCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9_-]{1,31}$/, "Invalid product code format"),
  orderedQty: z.coerce
    .number()
    .int("Ordered quantity must be a whole number")
    .positive("Ordered quantity must be greater than zero")
    .max(1_000_000),
  promisedDate: z.string().regex(isoDateRegex, "Promised date must be YYYY-MM-DD"),
  remarks: z.string().trim().max(500).optional(),
});

export type ListSalesOrdersQuery = z.infer<typeof listSalesOrdersQuerySchema>;
export type VerifySalesOrderInput = z.infer<typeof verifySalesOrderSchema>;
export type InboundSalesOrderInput = z.infer<typeof inboundSalesOrderSchema>;
