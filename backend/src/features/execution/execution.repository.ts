import { pool } from "../../db/pool.js";
import { withTransaction } from "../../db/transaction.js";
import { NotFoundError } from "../../errors/app-error.js";
import type { AuthenticatedUser, OperationStatus, OrderOperation } from "../../types/domain.js";
import { listDowntimeReasonMasters } from "../masters/masters.repository.js";
import {
  mapHistoryRow,
  mapOperationRow,
  mapOrderRow,
  type ProductionOrderRow,
} from "../orders/orders.repository.js";
import {
  appendOrderHistory,
  recalculateOrderExecutionState,
} from "../shared/order-aggregates.js";
import {
  assertOperationActionPermission,
  resolveOperationTransition,
  validateOutputEntry,
} from "./execution.rules.js";
import type { RecordOutputInput, TransitionOperationInput } from "./execution.validation.js";

export async function fetchExecutionWorkspace() {
  const [ordersRes, opsRes, historyRes, downtimeReasons] = await Promise.all([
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
    pool.query<Parameters<typeof mapHistoryRow>[0]>(
      `SELECT id, order_id, order_number, operation_code, operation_name, action,
              previous_status, new_status, quantity_updated, updated_by, event_timestamp, remarks
       FROM order_history_events
       ORDER BY event_timestamp DESC
       LIMIT 100`,
    ),
    listDowntimeReasonMasters(true),
  ]);

  return {
    orders: ordersRes.rows.map(mapOrderRow),
    operations: opsRes.rows.map(mapOperationRow),
    history: historyRes.rows.map(mapHistoryRow),
    downtimeReasons,
  };
}

export async function transitionOperation(
  operationId: string,
  input: TransitionOperationInput,
  actor: AuthenticatedUser,
): Promise<OrderOperation> {
  return withTransaction(async (client) => {
    const opRes = await client.query<{
      id: string;
      order_id: string;
      order_number: string;
      operation_code: string;
      operation_name: string;
      work_centre_name: string;
      status: OperationStatus;
    }>(
      `SELECT oo.id, oo.order_id, po.order_number, oo.operation_code, oo.operation_name,
              oo.work_centre_name, oo.status
       FROM order_operations oo
       JOIN production_orders po ON po.id = oo.order_id
       WHERE oo.id = $1
       FOR UPDATE OF oo`,
      [operationId],
    );
    const op = opRes.rows[0];
    if (!op) {
      throw new NotFoundError("Selected operation could not be found.");
    }

    const resolution = resolveOperationTransition(op.status, input);
    assertOperationActionPermission(
      actor.permissions,
      resolution.requiredPermission,
      actor.roleLabel,
    );

    const updatedRes = await client.query<Parameters<typeof mapOperationRow>[0]>(
      `UPDATE order_operations
       SET status = $2,
           pause_reason = $3,
           started_at = CASE WHEN $2 = 'In Progress' AND started_at IS NULL THEN NOW() ELSE started_at END,
           completed_at = CASE WHEN $2 = 'Completed' THEN NOW() ELSE completed_at END,
           last_updated_at = NOW(),
           last_updated_by_id = $4,
           last_updated_by = $5,
           version = version + 1
       WHERE id = $1
       RETURNING id, order_id, sequence, operation_code, operation_name, work_centre_code,
                 work_centre_name, target_qty, produced_qty, status, last_updated_at,
                 last_updated_by, pause_reason`,
      [operationId, resolution.nextStatus, resolution.pauseReason, actor.id, actor.name],
    );

    await recalculateOrderExecutionState(client, op.order_id);

    const remarksText =
      input.remarks.trim() ||
      `${resolution.actionLabel} for ${op.operation_name} (${op.work_centre_name}).`;

    await appendOrderHistory(client, {
      orderId: op.order_id,
      orderNumber: op.order_number,
      operationCode: op.operation_code,
      operationName: op.operation_name,
      action: resolution.actionLabel,
      previousStatus: op.status,
      newStatus: resolution.nextStatus,
      actorId: actor.id,
      updatedBy: actor.name,
      remarks: remarksText,
    });

    return mapOperationRow(updatedRes.rows[0]!);
  });
}

export async function recordOperationOutput(
  operationId: string,
  input: RecordOutputInput,
  actor: AuthenticatedUser,
): Promise<OrderOperation> {
  return withTransaction(async (client) => {
    const opRes = await client.query<{
      id: string;
      order_id: string;
      order_number: string;
      operation_code: string;
      operation_name: string;
      target_qty: number;
      produced_qty: number;
      status: OperationStatus;
    }>(
      `SELECT oo.id, oo.order_id, po.order_number, oo.operation_code, oo.operation_name,
              oo.target_qty, oo.produced_qty, oo.status
       FROM order_operations oo
       JOIN production_orders po ON po.id = oo.order_id
       WHERE oo.id = $1
       FOR UPDATE OF oo`,
      [operationId],
    );
    const op = opRes.rows[0];
    if (!op) {
      throw new NotFoundError("Operation not found.");
    }

    validateOutputEntry(op.status, op.target_qty, op.produced_qty, input.outputQty);

    const recordedAt = input.timestamp ? new Date(input.timestamp) : new Date();
    const recordedDate = recordedAt.toISOString().slice(0, 10);
    const nextProduced = op.produced_qty + input.outputQty;
    const remarksText =
      input.remarks.trim() ||
      `Recorded +${input.outputQty} units produced (Total: ${nextProduced}/${op.target_qty}).`;

    await client.query(
      `INSERT INTO production_output_logs (
        order_id, operation_id, output_qty, recorded_at, recorded_date,
        recorded_by_id, recorded_by, remarks
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        op.order_id,
        op.id,
        input.outputQty,
        recordedAt.toISOString(),
        recordedDate,
        actor.id,
        actor.name,
        remarksText,
      ],
    );

    const updatedRes = await client.query<Parameters<typeof mapOperationRow>[0]>(
      `UPDATE order_operations
       SET produced_qty = $2,
           last_updated_at = $3,
           last_updated_by_id = $4,
           last_updated_by = $5,
           version = version + 1
       WHERE id = $1
       RETURNING id, order_id, sequence, operation_code, operation_name, work_centre_code,
                 work_centre_name, target_qty, produced_qty, status, last_updated_at,
                 last_updated_by, pause_reason`,
      [operationId, nextProduced, recordedAt.toISOString(), actor.id, actor.name],
    );

    await recalculateOrderExecutionState(client, op.order_id);

    await appendOrderHistory(client, {
      orderId: op.order_id,
      orderNumber: op.order_number,
      operationCode: op.operation_code,
      operationName: op.operation_name,
      action: "Output Recorded",
      previousStatus: op.status,
      newStatus: op.status,
      quantityUpdated: input.outputQty,
      actorId: actor.id,
      updatedBy: actor.name,
      timestamp: recordedAt.toISOString(),
      remarks: remarksText,
    });

    return mapOperationRow(updatedRes.rows[0]!);
  });
}
