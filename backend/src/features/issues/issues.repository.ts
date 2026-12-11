import { pool } from "../../db/pool.js";
import { withTransaction } from "../../db/transaction.js";
import { NotFoundError, UnprocessableEntityError } from "../../errors/app-error.js";
import type {
  AuthenticatedUser,
  IssueImpact,
  IssueStatus,
  ProductionIssue,
} from "../../types/domain.js";
import { nextDocumentCode } from "../../utils/sequence.js";
import { listDowntimeReasonMasters } from "../masters/masters.repository.js";
import {
  mapOperationRow,
  mapOrderRow,
  type ProductionOrderRow,
} from "../orders/orders.repository.js";
import { appendOrderHistory } from "../shared/order-aggregates.js";
import { assertValidIssueTransition } from "./issues.rules.js";
import type { CreateIssueInput, UpdateIssueStatusInput } from "./issues.validation.js";

interface ProductionIssueRow {
  id: string;
  issue_number: string;
  order_id: string;
  order_number: string;
  product_code: string;
  product_name: string;
  operation_code: string;
  operation_name: string;
  work_centre_name: string;
  category: string;
  downtime_reason: string;
  description: string;
  reported_by: string;
  reported_at: Date;
  impact: IssueImpact;
  assigned_owner: string;
  status: IssueStatus;
  resolution_remarks: string | null;
  resolved_at: Date | null;
}

export function mapIssueRow(row: ProductionIssueRow): ProductionIssue {
  const item: ProductionIssue = {
    id: row.id,
    issueNumber: row.issue_number,
    orderId: row.order_id,
    orderNumber: row.order_number,
    productCode: row.product_code,
    productName: row.product_name,
    operationCode: row.operation_code,
    operationName: row.operation_name,
    workCentreName: row.work_centre_name,
    category: row.category,
    downtimeReason: row.downtime_reason,
    description: row.description,
    reportedBy: row.reported_by,
    reportedAt: row.reported_at.toISOString(),
    impact: row.impact,
    assignedOwner: row.assigned_owner,
    status: row.status,
  };
  if (row.resolution_remarks !== null) item.resolutionRemarks = row.resolution_remarks;
  if (row.resolved_at !== null) item.resolvedAt = row.resolved_at.toISOString();
  return item;
}

const ISSUE_SELECT = `
  SELECT
    pi.id,
    pi.issue_number,
    pi.order_id,
    po.order_number,
    po.product_code,
    po.product_name,
    pi.operation_code,
    pi.operation_name,
    pi.work_centre_name,
    pi.category,
    pi.downtime_reason,
    pi.description,
    pi.reported_by,
    pi.reported_at,
    pi.impact,
    pi.assigned_owner,
    pi.status,
    pi.resolution_remarks,
    pi.resolved_at
  FROM production_issues pi
  JOIN production_orders po ON po.id = pi.order_id
`;

export async function fetchIssuesWorkspace() {
  const [issuesRes, ordersRes, opsRes, downtimeReasons] = await Promise.all([
    pool.query<ProductionIssueRow>(
      `${ISSUE_SELECT} ORDER BY pi.reported_at DESC, pi.issue_number DESC`,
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
    listDowntimeReasonMasters(true),
  ]);

  return {
    issues: issuesRes.rows.map(mapIssueRow),
    orders: ordersRes.rows.map(mapOrderRow),
    operations: opsRes.rows.map(mapOperationRow),
    downtimeReasons,
  };
}

export async function createProductionIssue(
  input: CreateIssueInput,
  actor: AuthenticatedUser,
): Promise<ProductionIssue> {
  return withTransaction(async (client) => {
    const orderRes = await client.query<{ id: string; order_number: string }>(
      "SELECT id, order_number FROM production_orders WHERE id = $1",
      [input.orderId],
    );
    const order = orderRes.rows[0];
    if (!order) {
      throw new NotFoundError("Production Order not found.");
    }

    const opRes = await client.query<{
      operation_code: string;
      operation_name: string;
      work_centre_name: string;
    }>(
      `SELECT operation_code, operation_name, work_centre_name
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

    const issueNumber = await nextDocumentCode(client, "ISSUE");

    const insertedRes = await client.query<{ id: string; reported_at: Date }>(
      `INSERT INTO production_issues (
        issue_number, order_id, operation_code, operation_name, work_centre_name,
        category, downtime_reason, description, reported_by_id, reported_by,
        impact, assigned_owner, status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'Open')
      RETURNING id, reported_at`,
      [
        issueNumber,
        order.id,
        op.operation_code,
        op.operation_name,
        op.work_centre_name,
        input.category,
        input.downtimeReason.trim(),
        input.description.trim(),
        actor.id,
        actor.name,
        input.impact,
        input.assignedOwner.trim() || "Production Supervisor",
      ],
    );
    const inserted = insertedRes.rows[0]!;

    await appendOrderHistory(client, {
      orderId: order.id,
      orderNumber: order.order_number,
      operationCode: op.operation_code,
      operationName: op.operation_name,
      action: `Issue Reported (${issueNumber})`,
      actorId: actor.id,
      updatedBy: actor.name,
      timestamp: inserted.reported_at.toISOString(),
      remarks: `${input.category} · ${input.impact}: ${input.description.trim()}`,
    });

    const fullRes = await client.query<ProductionIssueRow>(
      `${ISSUE_SELECT} WHERE pi.id = $1`,
      [inserted.id],
    );
    return mapIssueRow(fullRes.rows[0]!);
  });
}

export async function updateProductionIssueStatus(
  issueId: string,
  input: UpdateIssueStatusInput,
  actor: AuthenticatedUser,
): Promise<ProductionIssue> {
  return withTransaction(async (client) => {
    const issueRes = await client.query<{
      id: string;
      issue_number: string;
      order_id: string;
      order_number: string;
      operation_code: string;
      operation_name: string;
      status: IssueStatus;
    }>(
      `SELECT pi.id, pi.issue_number, pi.order_id, po.order_number,
              pi.operation_code, pi.operation_name, pi.status
       FROM production_issues pi
       JOIN production_orders po ON po.id = pi.order_id
       WHERE pi.id = $1
       FOR UPDATE OF pi`,
      [issueId],
    );
    const existing = issueRes.rows[0];
    if (!existing) {
      throw new NotFoundError("Production issue not found.");
    }

    assertValidIssueTransition(existing.status, input.status);

    const remarks = input.resolutionRemarks?.trim() || null;
    await client.query(
      `UPDATE production_issues
       SET status = $2,
           resolution_remarks = COALESCE($3, resolution_remarks),
           resolved_by_id = CASE WHEN $2 = 'Resolved' THEN $4 ELSE resolved_by_id END,
           resolved_at = CASE WHEN $2 = 'Resolved' THEN NOW() ELSE resolved_at END
       WHERE id = $1`,
      [issueId, input.status, remarks, actor.id],
    );

    await appendOrderHistory(client, {
      orderId: existing.order_id,
      orderNumber: existing.order_number,
      operationCode: existing.operation_code,
      operationName: existing.operation_name,
      action: `Issue Status Updated (${existing.issue_number})`,
      previousStatus: existing.status,
      newStatus: input.status,
      actorId: actor.id,
      updatedBy: actor.name,
      remarks: remarks || `Issue ${existing.issue_number} moved to ${input.status}.`,
    });

    const fullRes = await client.query<ProductionIssueRow>(
      `${ISSUE_SELECT} WHERE pi.id = $1`,
      [issueId],
    );
    return mapIssueRow(fullRes.rows[0]!);
  });
}
