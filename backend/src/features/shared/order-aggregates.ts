import type { PoolClient } from "pg";
import type { OrderStatus } from "../../types/domain.js";

export interface AppendHistoryParams {
  orderId: string;
  orderNumber: string;
  operationCode?: string;
  operationName?: string;
  action: string;
  previousStatus?: string;
  newStatus?: string;
  quantityUpdated?: number;
  actorId?: string;
  updatedBy: string;
  timestamp?: string;
  remarks: string;
  metadata?: Record<string, unknown>;
}

export async function appendOrderHistory(
  client: PoolClient,
  params: AppendHistoryParams,
): Promise<void> {
  await client.query(
    `INSERT INTO order_history_events (
      order_id, order_number, operation_code, operation_name, action,
      previous_status, new_status, quantity_updated, actor_id, updated_by,
      event_timestamp, remarks, metadata
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,COALESCE($11::timestamptz, NOW()),$12,$13::jsonb)`,
    [
      params.orderId,
      params.orderNumber,
      params.operationCode ?? null,
      params.operationName ?? null,
      params.action,
      params.previousStatus ?? null,
      params.newStatus ?? null,
      params.quantityUpdated ?? null,
      params.actorId ?? null,
      params.updatedBy,
      params.timestamp ?? null,
      params.remarks,
      JSON.stringify(params.metadata ?? {}),
    ],
  );
}

/**
 * Recomputes parent production_orders.produced_qty and status atomically
 * inside the active transaction from locked order_operations rows.
 */
export async function recalculateOrderExecutionState(
  client: PoolClient,
  orderId: string,
): Promise<{ producedQty: number; status: OrderStatus }> {
  const orderResult = await client.query<{
    target_qty: number;
    due_date: string;
    status: OrderStatus;
    is_overdue: boolean;
  }>(
    `SELECT target_qty, due_date::text AS due_date, status, (due_date < CURRENT_DATE) AS is_overdue
     FROM production_orders
     WHERE id = $1
     FOR UPDATE`,
    [orderId],
  );
  const order = orderResult.rows[0];
  if (!order) {
    throw new Error(`Production order ${orderId} not found during recalculation`);
  }

  const opsResult = await client.query<{
    sequence: number;
    produced_qty: number;
    status: "Not Started" | "In Progress" | "Paused" | "Completed";
  }>(
    `SELECT sequence, produced_qty, status
     FROM order_operations
     WHERE order_id = $1
     ORDER BY sequence ASC
     FOR UPDATE`,
    [orderId],
  );

  const ops = opsResult.rows;
  let producedQty = 0;
  if (ops.length > 0) {
    producedQty = Math.min(order.target_qty, ops[0]!.produced_qty);
  }

  const allCompleted = ops.length > 0 && ops.every((op) => op.status === "Completed");
  const anyPaused = ops.some((op) => op.status === "Paused");
  const anyInProgress = ops.some((op) => op.status === "In Progress");

  let nextStatus: OrderStatus = order.status;
  if (allCompleted && producedQty >= order.target_qty) {
    nextStatus = "Completed";
  } else if (order.is_overdue && order.status !== "Completed") {
    nextStatus = "Delayed";
  } else if (anyInProgress) {
    nextStatus = "Active";
  } else if (anyPaused) {
    nextStatus = "Paused";
  } else if (order.status !== "Completed") {
    nextStatus = "Pending";
  }

  await client.query(
    `UPDATE production_orders
     SET produced_qty = $2,
         status = $3,
         version = version + 1
     WHERE id = $1`,
    [orderId, producedQty, nextStatus],
  );

  return { producedQty, status: nextStatus };
}
