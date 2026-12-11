import { z } from "zod";
import { DOWNTIME_CATEGORIES, MASTER_STATUSES } from "../../config/constants.js";

const codeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9][A-Z0-9_-]{1,31}$/, "Code must be 2-32 uppercase alphanumeric/hyphen/underscore characters");

const statusSchema = z.enum(MASTER_STATUSES).default("Active");

export const uuidParamSchema = z.object({
  id: z.string().uuid("Invalid record ID format"),
});

export const masterTypeParamSchema = z.object({
  masterType: z.enum([
    "operations",
    "workCentres",
    "routings",
    "qualityParameters",
    "defectReasons",
    "downtimeReasons",
  ]),
  id: z.string().uuid("Invalid master record ID"),
});

export const toggleStatusSchema = z.object({
  status: z.enum(MASTER_STATUSES),
});

export const operationMasterSchema = z.object({
  code: codeSchema,
  name: z.string().trim().min(2, "Operation name must be at least 2 characters").max(120),
  description: z.string().trim().max(500).default(""),
  status: statusSchema,
});

export const workCentreMasterSchema = z.object({
  code: codeSchema,
  name: z.string().trim().min(2, "Work Centre name must be at least 2 characters").max(120),
  location: z.string().trim().min(2, "Location is required").max(120),
  description: z.string().trim().max(500).default(""),
  status: statusSchema,
});

export const routingStepSchema = z.object({
  sequence: z.coerce.number().int().positive().optional(),
  operationCode: codeSchema,
  workCentreCode: codeSchema,
});

export const routingMasterSchema = z.object({
  code: codeSchema,
  productCode: codeSchema,
  name: z.string().trim().min(2, "Routing name must be at least 2 characters").max(140),
  steps: z.array(routingStepSchema).min(1, "At least one routing step is required").max(30),
  status: statusSchema,
});

export const qualityParameterMasterSchema = z.object({
  code: codeSchema,
  name: z.string().trim().min(2).max(140),
  applicableTo: z.string().trim().min(2, "Applicable scope is required").max(160),
  inspectionCriteria: z.string().trim().min(2, "Inspection criteria is required").max(500),
  acceptanceCriteria: z.string().trim().min(2, "Acceptance criteria is required").max(500),
  status: statusSchema,
});

export const defectReasonMasterSchema = z.object({
  code: codeSchema,
  name: z.string().trim().min(2).max(140),
  description: z.string().trim().max(500).default(""),
  status: statusSchema,
});

export const downtimeReasonMasterSchema = z.object({
  code: codeSchema,
  name: z.string().trim().min(2).max(140),
  category: z.enum(DOWNTIME_CATEGORIES),
  description: z.string().trim().max(500).default(""),
  status: statusSchema,
});

export type OperationMasterInput = z.infer<typeof operationMasterSchema>;
export type WorkCentreMasterInput = z.infer<typeof workCentreMasterSchema>;
export type RoutingMasterInput = z.infer<typeof routingMasterSchema>;
export type QualityParameterMasterInput = z.infer<typeof qualityParameterMasterSchema>;
export type DefectReasonMasterInput = z.infer<typeof defectReasonMasterSchema>;
export type DowntimeReasonMasterInput = z.infer<typeof downtimeReasonMasterSchema>;
export type MasterTypeKey = z.infer<typeof masterTypeParamSchema>["masterType"];
