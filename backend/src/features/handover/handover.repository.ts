import { pool } from "../../db/pool.js";
import { withTransaction } from "../../db/transaction.js";
import { NotFoundError, UnprocessableEntityError } from "../../errors/app-error.js";
import type {
  AuthenticatedUser,
  FinishedGoodsHandover,
  ScmReceiptStatus,
} from "../../types/domain.js";
import { nextDocumentCode } from "../../utils/sequence.js";
import { mapOrderRow, type ProductionOrderRow } from "../orders/orders.repository.js";
import { appendOrderHistory } from "../shared/order-aggregates.js";
import { assertHandoverWithinAcceptedBalance } from "./handover.rules.js";
import type { SubmitHandoverInput, UpdateScmReceiptInput } from "./handover.validation.js";

interface HandoverRow {
  id: string;
  handover_ref: string;
  order_id: string;
  order_number: string;
  product_code: string;
  product_name: string;
  uom: string;
  accepted_qty_snapshot: number;
  previously_handed_over_qty: number;
  current_handover_qty: number;
  handover_date: string;
  submitted_by: string;
  scm_receipt_status: ScmReceiptStatus;
  scm_receipt_ref: string | null;
  remarks: string;
}

export function mapHandoverRow(row: HandoverRow): FinishedGoodsHandover {
  const item: FinishedGoodsHandover = {
    id: row.id,
    handoverRef: row.handover_ref,
    orderId: row.order_id,
    orderNumber: row.order_number,
    productCode: row.product_code,
    productName: row.product_name,
    uom: row.uom,
    acceptedQty: row.accepted_qty_snapshot,
    previouslyHandedOverQty: row.previously_handed_over_qty,
    currentHandoverQty: row.current_handover_qty,
    handoverDate: row.handover_date,
    submittedBy: row.submitted_by,
    scmReceiptStatus: row.scm_receipt_status,
    remarks: row.remarks,
  };
  if (row.scm_receipt_ref !== null) item.scmReceiptRef = row.scm_receipt_ref;
  return item;
}

const HANDOVER_SELECT = `
  SELECT
    fg.id,
    fg.handover_ref,
    fg.order_id,
    po.order_number,
    fg.product_code,
    fg.product_name,
    fg.uom,
    fg.accepted_qty_snapshot,
    fg.previously_handed_over_qty,
    fg.current_handover_qty,
    fg.handover_date::text AS handover_date,
    fg.submitted_by,
    fg.scm_receipt_status,
    fg.scm_receipt_ref,
    fg.remarks
  FROM finished_goods_handovers fg
  JOIN production_orders po ON po.id = fg.order_id
`;

export async function fetchHandoverWorkspace() {
  const [handoversRes, ordersRes] = await Promise.all([
    pool.query<HandoverRow>(
      `${HANDOVER_SELECT} ORDER BY fg.created_at DESC, fg.handover_ref DESC`,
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
  ]);

  return {
    handovers: handoversRes.rows.map(mapHandoverRow),
    orders: ordersRes.rows.map(mapOrderRow),
  };
}

export async function submitFinishedGoodsHandover(
  input: SubmitHandoverInput,
  actor: AuthenticatedUser,
): Promise<FinishedGoodsHandover> {
  return withTransaction(async (client) => {
    const orderRes = await client.query<{
      id: string;
      order_number: string;
      product_code: string;
      product_name: string;
      uom: string;
      accepted_qty: number;
      handed_over_qty: number;
    }>(
      `SELECT id, order_number, product_code, product_name, uom, accepted_qty, handed_over_qty
       FROM production_orders
       WHERE id = $1
       FOR UPDATE`,
      [input.orderId],
    );
    const order = orderRes.rows[0];
    if (!order) {
      throw new NotFoundError("Production Order not found.");
    }

    assertHandoverWithinAcceptedBalance(
      order.accepted_qty,
      order.handed_over_qty,
      input.handoverQty,
    );

    const handoverRef = await nextDocumentCode(client, "HANDOVER");
    const remarksText =
      input.remarks.trim() ||
      "Submitted accepted finished goods to SCM staging for receipt.";

    const insertedRes = await client.query<{ id: string }>(
      `INSERT INTO finished_goods_handovers (
        handover_ref, order_id, product_code, product_name, uom,
        accepted_qty_snapshot, previously_handed_over_qty, current_handover_qty,
        handover_date, submitted_by_id, submitted_by, scm_receipt_status, remarks
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,CURRENT_DATE,$9,$10,'Pending SCM Receipt',$11)
      RETURNING id`,
      [
        handoverRef,
        order.id,
        order.product_code,
        order.product_name,
        order.uom,
        order.accepted_qty,
        order.handed_over_qty,
        input.handoverQty,
        actor.id,
        actor.name,
        remarksText,
      ],
    );

    await client.query(
      `UPDATE production_orders
       SET handed_over_qty = handed_over_qty + $2,
           version = version + 1
       WHERE id = $1`,
      [order.id, input.handoverQty],
    );

    await appendOrderHistory(client, {
      orderId: order.id,
      orderNumber: order.order_number,
      action: `Finished Goods Handover (${handoverRef})`,
      quantityUpdated: input.handoverQty,
      actorId: actor.id,
      updatedBy: actor.name,
      remarks: `Submitted ${input.handoverQty} ${order.uom} to SCM (Pending SCM Receipt).`,
    });

    const fullRes = await client.query<HandoverRow>(
      `${HANDOVER_SELECT} WHERE fg.id = $1`,
      [insertedRes.rows[0]!.id],
    );
    return mapHandoverRow(fullRes.rows[0]!);
  });
}

export async function acknowledgeScmReceipt(
  handoverId: string,
  input: UpdateScmReceiptInput,
  actor: AuthenticatedUser,
): Promise<FinishedGoodsHandover> {
  return withTransaction(async (client) => {
    const hoRes = await client.query<{
      id: string;
      handover_ref: string;
      order_id: string;
      order_number: string;
      scm_receipt_status: ScmReceiptStatus;
    }>(
      `SELECT fg.id, fg.handover_ref, fg.order_id, po.order_number, fg.scm_receipt_status
       FROM finished_goods_handovers fg
       JOIN production_orders po ON po.id = fg.order_id
       WHERE fg.id = $1
       FOR UPDATE OF fg`,
      [handoverId],
    );
    const existing = hoRes.rows[0];
    if (!existing) {
      throw new NotFoundError("Handover record not found.");
    }
    if (existing.scm_receipt_status === "Received by SCM") {
      throw new UnprocessableEntityError(
        "This handover has already been fully received by SCM.",
        "HANDOVER_ALREADY_RECEIVED",
      );
    }

    await client.query(
      `UPDATE finished_goods_handovers
       SET scm_receipt_status = $2,
           scm_receipt_ref = $3,
           scm_received_at = NOW()
       WHERE id = $1`,
      [handoverId, input.scmReceiptStatus, input.scmReceiptRef.trim()],
    );

    await appendOrderHistory(client, {
      orderId: existing.order_id,
      orderNumber: existing.order_number,
      action: `SCM Receipt Updated (${existing.handover_ref})`,
      previousStatus: existing.scm_receipt_status,
      newStatus: input.scmReceiptStatus,
      actorId: actor.id,
      updatedBy: actor.name,
      remarks: `SCM updated receipt status to '${input.scmReceiptStatus}' (Ref: ${input.scmReceiptRef.trim()}).`,
    });

    const fullRes = await client.query<HandoverRow>(
      `${HANDOVER_SELECT} WHERE fg.id = $1`,
      [handoverId],
    );
    return mapHandoverRow(fullRes.rows[0]!);
  });
}
