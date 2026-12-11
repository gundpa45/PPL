import { z } from "zod";
import { ORDER_ORIGINS, ORDER_PRIORITIES, ORDER_STATUSES } from "../../config/constants.js";

export const orderIdParamSchema = z.object({
  orderId: z.string().uuid("Invalid production order ID"),
});

export const materialRequestParamSchema = z.object({
  orderId: z.string().uuid("Invalid production order ID"),
  materialId: z.string().uuid("Invalid material line ID"),
});

export const listOrdersQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(ORDER_STATUSES).optional(),
  priority: z.enum(ORDER_PRIORITIES).optional(),
  origin: z.enum(ORDER_ORIGINS).optional(),
  sortBy: z.enum(["orderNumber", "productName", "targetQty", "dueDate", "createdAt"]).default("dueDate"),
  sortDir: z.enum(["asc", "desc"]).default("asc"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(200).default(50),
});

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const createManualOrderSchema = z
  .object({
    salesOrderRef: z.string().trim().min(3, "Confirmed Sales Order reference is required").max(40),
    productCode: z.string().trim().toUpperCase().min(2, "Product code is required").max(32),
    targetQty: z.coerce
      .number()
      .int("Target quantity must be a whole number")
      .positive("Target quantity must be greater than zero")
      .max(1_000_000),
    startDate: z.string().regex(isoDateRegex, "Start date must be YYYY-MM-DD"),
    dueDate: z.string().regex(isoDateRegex, "Due date must be YYYY-MM-DD"),
    priority: z.enum(ORDER_PRIORITIES).default("Normal"),
    assignedSupervisor: z.string().trim().min(2, "Assigned supervisor is required").max(120),
    notes: z.string().trim().max(1000).optional(),
  })
  .refine((val) => val.dueDate >= val.startDate, {
    message: "Due date cannot be earlier than start date",
    path: ["dueDate"],
  });

export const submitMaterialRequestSchema = z.object({
  requestedQty: z.coerce
    .number()
    .int("Requested quantity must be a whole number")
    .positive("Requested quantity must be greater than zero")
    .max(1_000_000),
  remarks: z.string().trim().max(500).optional(),
});

export type ListOrdersQuery = z.infer<typeof listOrdersQuerySchema>;
export type CreateManualOrderInput = z.infer<typeof createManualOrderSchema>;
export type SubmitMaterialRequestInput = z.infer<typeof submitMaterialRequestSchema>;
