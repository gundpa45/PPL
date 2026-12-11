import { pool } from "../../db/pool.js";
import { withTransaction } from "../../db/transaction.js";
import { NotFoundError, UnprocessableEntityError } from "../../errors/app-error.js";
import type {
  AuthenticatedUser,
  InspectionStatus,
  QualityInspection,
  ReworkStatus,
} from "../../types/domain.js";
import { nextDocumentCode } from "../../utils/sequence.js";
import {
  listDefectReasonMasters,
  listQualityParameterMasters,
} from "../masters/masters.repository.js";
import {
  mapOperationRow,
  mapOrderRow,
  type ProductionOrderRow,
} from "../orders/orders.repository.js";
import { appendOrderHistory } from "../shared/order-aggregates.js";
import {
  assertOrderQualityCapacity,
  assertValidReworkTransition,
  deriveInspectionOutcome,
} from "./quality.rules.js";
import type { CreateInspectionInput, UpdateReworkInput } from "./quality.validation.js";

interface QualityInspectionRow {
  id: string;
  inspection_number: string;
  order_id: string;
  order_number: string;
  product_code: string;
  product_name: string;
  operation_code: string;
  operation_name: string;
  parameter_summary: string;
  inspected_qty: number;
  accepted_qty: number;
  rejected_qty: number;
  rework_qty: number;
  defect_category: string;
  remarks: string;
  inspector: string;
  inspection_date: string;
  status: InspectionStatus;
  rework_status: ReworkStatus;
  rework_remarks: string | null;
  reinspected_by: string | null;
  reinspection_date: string | null;
}

export function mapInspectionRow(row: QualityInspectionRow): QualityInspection {
  const item: QualityInspection = {
    id: row.id,
    inspectionNumber: row.inspection_number,
    orderId: row.order_id,
    orderNumber: row.order_number,
    productCode: row.product_code,
    productName: row.product_name,
    operationCode: row.operation_code,
    operationName: row.operation_name,
    parameterSummary: row.parameter_summary,
    inspectedQty: row.inspected_qty,
    acceptedQty: row.accepted_qty,
    rejectedQty: row.rejected_qty,
    reworkQty: row.rework_qty,
    defectCategory: row.defect_category,
    remarks: row.remarks,
    inspector: row.inspector,
    inspectionDate: row.inspection_date,
    status: row.status,
    reworkStatus: row.rework_status,
  };
  if (row.rework_remarks !== null) item.reworkRemarks = row.rework_remarks;
  if (row.reinspected_by !== null) item.reinspectedBy = row.reinspected_by;
  if (row.reinspection_date !== null) item.reinspectionDate = row.reinspection_date;
  return item;
}

const INSPECTION_SELECT = `
  SELECT
    qi.id,
    qi.inspection_number,
    qi.order_id,
    po.order_number,
    po.product_code,
    po.product_name,
    qi.operation_code,
    qi.operation_name,
    qi.parameter_summary,
    qi.inspected_qty,
    qi.accepted_qty,
    qi.rejected_qty,
    qi.rework_qty,
    qi.defect_category,
    qi.remarks,
    qi.inspector,
    qi.inspection_date::text AS inspection_date,
    qi.status,
    qi.rework_status,
    qi.rework_remarks,
    qi.reinspected_by,
    qi.reinspection_date::text AS reinspection_date
  FROM quality_inspections qi
  JOIN production_orders po ON po.id = qi.order_id
`;

export async function fetchQualityWorkspace() {
  const [inspectionsRes, ordersRes, opsRes, qualityParameters, defectReasons] = await Promise.all([
    pool.query<QualityInspectionRow>(
      `${INSPECTION_SELECT} ORDER BY qi.created_at DESC, qi.inspection_number DESC`,
    ),
    pool.query<ProductionOrderRow>(
      `SELECT
         id, order_number, sales_order_ref, customer_name, product_code, product_name,
         uom, approved_bom_ref, bom_revision, specifications, origin, target_qty,
         produced_qty, accepted_qty, rejected_qty, rework_qty, handed_over_qty,
         start_date::text AS start_date, due_date::text AS due_date, priority, status,
         material_readiness, assigned_supervisor, notes
       FROM production_orders
       ORDER BY due_date ASC, order_number ASC`,
    ),
    pool.query<Parameters<typeof mapOperationRow>[0]>(
      `SELECT id, order_id, sequence, operation_code, operation_name, work_centre_code,
              work_centre_name, target_qty, produced_qty, status, last_updated_at,
              last_updated_by, pause_reason
       FROM order_operations
       ORDER BY order_id, sequence ASC`,
    ),
    listQualityParameterMasters(true),
    listDefectReasonMasters(true),
  ]);

  return {
    inspections: inspectionsRes.rows.map(mapInspectionRow),
    orders: ordersRes.rows.map(mapOrderRow),
    operations: opsRes.rows.map(mapOperationRow),
    qualityParameters,
    defectReasons,
  };
}

export async function createQualityInspection(
  input: CreateInspectionInput,
  actor: AuthenticatedUser,
): Promise<QualityInspection> {
  return withTransaction(async (client) => {
    const orderRes = await client.query<{
      id: string;
      order_number: string;
      product_code: string;
      product_name: string;
      produced_qty: number;
      accepted_qty: number;
      rejected_qty: number;
      rework_qty: number;
    }>(
      `SELECT id, order_number, product_code, product_name, produced_qty,
              accepted_qty, rejected_qty, rework_qty
       FROM production_orders
       WHERE id = $1
       FOR UPDATE`,
      [input.orderId],
    );
    const order = orderRes.rows[0];
    if (!order) {
      throw new NotFoundError("Selected Production Order was not found.");
    }

    const opRes = await client.query<{ operation_code: string; operation_name: string }>(
      `SELECT operation_code, operation_name
       FROM order_operations
       WHERE order_id = $1 AND operation_code = $2
       LIMIT 1`,
      [order.id, input.operationCode],
    );
    const op = opRes.rows[0];
    if (!op) {
      throw new UnprocessableEntityError(
        `Operation '${input.operationCode}' is not configured on order ${order.order_number}.`,
      );
    }

    assertOrderQualityCapacity(
      order.order_number,
      order.produced_qty,
      order.accepted_qty,
      order.rejected_qty,
      input.acceptedQty,
      input.rejectedQty,
    );

    const { status, reworkStatus } = deriveInspectionOutcome(
      input.acceptedQty,
      input.rejectedQty,
      input.reworkQty,
    );

    const inspectionNumber = await nextDocumentCode(client, "INSPECTION");
    const defectCategory = input.rejectedQty > 0 ? input.defectCategory : "None";
    const reworkRemarks =
      input.reworkQty > 0 ? `Marked ${input.reworkQty} units for rework.` : null;
    const inspectionDate = input.inspectionDate ?? new Date().toISOString().slice(0, 10);

    const insertedRes = await client.query<{ id: string }>(
      `INSERT INTO quality_inspections (
        inspection_number, order_id, operation_code, operation_name, parameter_summary,
        inspected_qty, accepted_qty, rejected_qty, rework_qty, defect_category, remarks,
        inspector_id, inspector, inspection_date, status, rework_status, rework_remarks
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
      RETURNING id`,
      [
        inspectionNumber,
        order.id,
        op.operation_code,
        op.operation_name,
        input.parameterSummary,
        input.inspectedQty,
        input.acceptedQty,
        input.rejectedQty,
        input.reworkQty,
        defectCategory,
        input.remarks.trim(),
        actor.id,
        actor.name,
        inspectionDate,
        status,
        reworkStatus,
        reworkRemarks,
      ],
    );

    await client.query(
      `UPDATE production_orders
       SET accepted_qty = accepted_qty + $2,
           rejected_qty = rejected_qty + $3,
           rework_qty = rework_qty + $4,
           version = version + 1
       WHERE id = $1`,
      [order.id, input.acceptedQty, input.rejectedQty, input.reworkQty],
    );

    await appendOrderHistory(client, {
      orderId: order.id,
      orderNumber: order.order_number,
      operationCode: op.operation_code,
      operationName: op.operation_name,
      action: "Quality Inspection Recorded",
      quantityUpdated: input.inspectedQty,
      actorId: actor.id,
      updatedBy: actor.name,
      remarks: `${inspectionNumber}: ${input.acceptedQty} accepted, ${input.rejectedQty} rejected (${input.reworkQty} rework).`,
    });

    const fullRes = await client.query<QualityInspectionRow>(
      `${INSPECTION_SELECT} WHERE qi.id = $1`,
      [insertedRes.rows[0]!.id],
    );
    return mapInspectionRow(fullRes.rows[0]!);
  });
}

export async function updateReworkAndReinspect(
  inspectionId: string,
  input: UpdateReworkInput,
  actor: AuthenticatedUser,
): Promise<QualityInspection> {
  return withTransaction(async (client) => {
    const qiRes = await client.query<{
      id: string;
      inspection_number: string;
      order_id: string;
      order_number: string;
      operation_code: string;
      operation_name: string;
      rework_qty: number;
      rework_status: ReworkStatus;
    }>(
      `SELECT qi.id, qi.inspection_number, qi.order_id, po.order_number,
              qi.operation_code, qi.operation_name, qi.rework_qty, qi.rework_status
       FROM quality_inspections qi
       JOIN production_orders po ON po.id = qi.order_id
       WHERE qi.id = $1
       FOR UPDATE OF qi`,
      [inspectionId],
    );
    const inspection = qiRes.rows[0];
    if (!inspection) {
      throw new NotFoundError("Inspection record not found.");
    }

    const isFinalReinspection = assertValidReworkTransition(
      inspection.rework_status,
      input.reworkStatus,
    );

    if (isFinalReinspection) {
      await client.query(
        `SELECT id FROM production_orders WHERE id = $1 FOR UPDATE`,
        [inspection.order_id],
      );

      await client.query(
        `UPDATE quality_inspections
         SET rework_status = $2,
             rework_remarks = $3,
             status = 'Reinspected',
             reinspected_by_id = $4,
             reinspected_by = $5,
             reinspection_date = CURRENT_DATE
         WHERE id = $1`,
        [inspection.id, input.reworkStatus, input.reworkRemarks.trim(), actor.id, actor.name],
      );

      if (input.reworkStatus === "Reinspected - Accepted") {
        await client.query(
          `UPDATE production_orders
           SET rework_qty = GREATEST(0, rework_qty - $2),
               accepted_qty = LEAST(produced_qty, accepted_qty + $2),
               rejected_qty = GREATEST(0, rejected_qty - $2),
               version = version + 1
           WHERE id = $1`,
          [inspection.order_id, inspection.rework_qty],
        );
      } else {
        await client.query(
          `UPDATE production_orders
           SET rework_qty = GREATEST(0, rework_qty - $2),
               version = version + 1
           WHERE id = $1`,
          [inspection.order_id, inspection.rework_qty],
        );
      }
    } else {
      await client.query(
        `UPDATE quality_inspections
         SET rework_status = $2,
             rework_remarks = $3
         WHERE id = $1`,
        [inspection.id, input.reworkStatus, input.reworkRemarks.trim()],
      );
    }

    await appendOrderHistory(client, {
      orderId: inspection.order_id,
      orderNumber: inspection.order_number,
      operationCode: inspection.operation_code,
      operationName: inspection.operation_name,
      action: `Rework Updated (${input.reworkStatus})`,
      previousStatus: inspection.rework_status,
      newStatus: input.reworkStatus,
      actorId: actor.id,
      updatedBy: actor.name,
      remarks: input.reworkRemarks.trim(),
    });

    const fullRes = await client.query<QualityInspectionRow>(
      `${INSPECTION_SELECT} WHERE qi.id = $1`,
      [inspection.id],
    );
    return mapInspectionRow(fullRes.rows[0]!);
  });
}
