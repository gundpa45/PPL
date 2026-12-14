import type { PoolClient } from "pg";
import { pool } from "../../db/pool.js";
import { withTransaction } from "../../db/transaction.js";
import { NotFoundError, UnprocessableEntityError } from "../../errors/app-error.js";
import type {
  AuthenticatedUser,
  FinishedGoodsHandover,
  MaterialReadinessState,
  OperationStatus,
  OrderHistoryEvent,
  OrderMaterialItem,
  OrderOperation,
  OrderOrigin,
  OrderPriority,
  OrderStatus,
  ProductionIssue,
  ProductionOrder,
  QualityInspection,
  SalesOrderVerificationStatus,
  SalesOrderVerificationSummary,
  ScmReceiptStatus,
  InspectionStatus,
  ReworkStatus,
  IssueImpact,
  IssueStatus,
} from "../../types/domain.js";
import { buildPaginationMeta, type PaginatedResult } from "../../utils/pagination.js";
import { nextDocumentCode } from "../../utils/sequence.js";
import { appendOrderHistory } from "../shared/order-aggregates.js";
import type { CreateManualOrderInput, ListOrdersQuery } from "./orders.validation.js";

export interface ProductionOrderRow {
  id: string;
  order_number: string;
  sales_order_ref: string;
  customer_name: string;
  product_code: string;
  product_name: string;
  uom: string;
  approved_bom_ref: string;
  bom_revision: string;
  specifications: string;
  origin: OrderOrigin;
  target_qty: number;
  produced_qty: number;
  accepted_qty: number;
  rejected_qty: number;
  rework_qty: number;
  handed_over_qty: number;
  start_date: string;
  due_date: string;
  priority: OrderPriority;
  status: OrderStatus;
  material_readiness: MaterialReadinessState;
  assigned_supervisor: string;
  notes: string | null;
}

export function mapOrderRow(row: ProductionOrderRow): ProductionOrder {
  const order: ProductionOrder = {
    id: row.id,
    orderNumber: row.order_number,
    salesOrderRef: row.sales_order_ref,
    customerName: row.customer_name,
    productCode: row.product_code,
    productName: row.product_name,
    uom: row.uom,
    approvedBomRef: row.approved_bom_ref,
    bomRevision: row.bom_revision,
    specifications: row.specifications,
    origin: row.origin,
    targetQty: row.target_qty,
    producedQty: row.produced_qty,
    acceptedQty: row.accepted_qty,
    rejectedQty: row.rejected_qty,
    reworkQty: row.rework_qty,
    handedOverQty: row.handed_over_qty,
    startDate: row.start_date,
    dueDate: row.due_date,
    priority: row.priority,
    status: row.status,
    materialReadiness: row.material_readiness,
    assignedSupervisor: row.assigned_supervisor,
  };
  if (row.notes !== null) order.notes = row.notes;
  return order;
}

export function mapMaterialRow(row: {
  id: string;
  material_code: string;
  material_name: string;
  uom: string;
  required_qty: number;
  available_in_scm: number;
  reserved_qty: number;
  issued_qty: number;
  shortage_qty: number;
  pending_request_ref: string | null;
  issue_reference: string | null;
}): OrderMaterialItem {
  const item: OrderMaterialItem = {
    id: row.id,
    materialCode: row.material_code,
    materialName: row.material_name,
    uom: row.uom,
    requiredQty: row.required_qty,
    availableInScm: row.available_in_scm,
    reservedQty: row.reserved_qty,
    issuedQty: row.issued_qty,
    shortageQty: row.shortage_qty,
  };
  if (row.pending_request_ref !== null) item.pendingRequestRef = row.pending_request_ref;
  if (row.issue_reference !== null) item.issueReference = row.issue_reference;
  return item;
}

export function mapOperationRow(row: {
  id: string;
  order_id: string;
  sequence: number;
  operation_code: string;
  operation_name: string;
  work_centre_code: string;
  work_centre_name: string;
  target_qty: number;
  produced_qty: number;
  status: OperationStatus;
  last_updated_at: Date;
  last_updated_by: string;
  pause_reason: string | null;
}): OrderOperation {
  const op: OrderOperation = {
    id: row.id,
    orderId: row.order_id,
    sequence: row.sequence,
    operationCode: row.operation_code,
    operationName: row.operation_name,
    workCentreCode: row.work_centre_code,
    workCentreName: row.work_centre_name,
    targetQty: row.target_qty,
    producedQty: row.produced_qty,
    status: row.status,
    lastUpdatedAt: row.last_updated_at.toISOString(),
    lastUpdatedBy: row.last_updated_by,
  };
  if (row.pause_reason !== null) op.pauseReason = row.pause_reason;
  return op;
}

export function mapHistoryRow(row: {
  id: string;
  order_id: string;
  order_number: string;
  operation_code: string | null;
  operation_name: string | null;
  action: string;
  previous_status: string | null;
  new_status: string | null;
  quantity_updated: number | null;
  updated_by: string;
  event_timestamp: Date;
  remarks: string;
}): OrderHistoryEvent {
  const evt: OrderHistoryEvent = {
    id: row.id,
    orderId: row.order_id,
    orderNumber: row.order_number,
    action: row.action,
    updatedBy: row.updated_by,
    timestamp: row.event_timestamp.toISOString(),
    remarks: row.remarks,
  };
  if (row.operation_code !== null) evt.operationCode = row.operation_code;
  if (row.operation_name !== null) evt.operationName = row.operation_name;
  if (row.previous_status !== null) evt.previousStatus = row.previous_status;
  if (row.new_status !== null) evt.newStatus = row.new_status;
  if (row.quantity_updated !== null) evt.quantityUpdated = row.quantity_updated;
  return evt;
}

const SORT_COLUMNS: Record<ListOrdersQuery["sortBy"], string> = {
  orderNumber: "order_number",
  productName: "product_name",
  targetQty: "target_qty",
  dueDate: "due_date",
  createdAt: "created_at",
};

export async function listOrders(query: ListOrdersQuery): Promise<PaginatedResult<ProductionOrder>> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (query.status) {
    params.push(query.status);
    conditions.push(`status = $${params.length}`);
  }
  if (query.priority) {
    params.push(query.priority);
    conditions.push(`priority = $${params.length}`);
  }
  if (query.origin) {
    params.push(query.origin);
    conditions.push(`origin = $${params.length}`);
  }
  if (query.search) {
    params.push(`%${query.search}%`);
    const idx = params.length;
    conditions.push(
      `(order_number ILIKE $${idx} OR sales_order_ref ILIKE $${idx} OR product_code ILIKE $${idx} OR product_name ILIKE $${idx} OR customer_name ILIKE $${idx})`,
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const sortCol = SORT_COLUMNS[query.sortBy];
  const sortDir = query.sortDir === "desc" ? "DESC" : "ASC";

  const countResult = await pool.query<{ total: string }>(
    `SELECT COUNT(*)::text AS total FROM production_orders ${whereClause}`,
    params,
  );
  const totalItems = Number(countResult.rows[0]?.total ?? 0);

  const offset = (query.page - 1) * query.pageSize;
  const dataParams = [...params, query.pageSize, offset];

  const rowsResult = await pool.query<ProductionOrderRow>(
    `SELECT
       id, order_number, sales_order_ref, customer_name, product_code, product_name,
       uom, approved_bom_ref, bom_revision, specifications, origin, target_qty,
       produced_qty, accepted_qty, rejected_qty, rework_qty, handed_over_qty,
       start_date::text AS start_date, due_date::text AS due_date, priority, status,
       material_readiness, assigned_supervisor, notes
     FROM production_orders
     ${whereClause}
     ORDER BY ${sortCol} ${sortDir}, created_at DESC
     LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
    dataParams,
  );

  return {
    items: rowsResult.rows.map(mapOrderRow),
    meta: buildPaginationMeta(query.page, query.pageSize, totalItems),
  };
}

export async function findOrderDetailsById(orderId: string) {
  const orderRes = await pool.query<ProductionOrderRow>(
    `SELECT
       id, order_number, sales_order_ref, customer_name, product_code, product_name,
       uom, approved_bom_ref, bom_revision, specifications, origin, target_qty,
       produced_qty, accepted_qty, rejected_qty, rework_qty, handed_over_qty,
       start_date::text AS start_date, due_date::text AS due_date, priority, status,
       material_readiness, assigned_supervisor, notes
     FROM production_orders
     WHERE id = $1`,
    [orderId],
  );
  const orderRow = orderRes.rows[0];
  if (!orderRow) return null;

  const [
    materialsRes,
    opsRes,
    inspRes,
    issuesRes,
    handoversRes,
    historyRes,
    salesOrderMetaRes,
  ] = await Promise.all([
    pool.query<Parameters<typeof mapMaterialRow>[0]>(
      `SELECT id, material_code, material_name, uom, required_qty, available_in_scm,
              reserved_qty, issued_qty, shortage_qty, pending_request_ref, issue_reference
       FROM order_materials
       WHERE order_id = $1
       ORDER BY material_code ASC`,
      [orderId],
    ),
    pool.query<Parameters<typeof mapOperationRow>[0]>(
      `SELECT id, order_id, sequence, operation_code, operation_name, work_centre_code,
              work_centre_name, target_qty, produced_qty, status, last_updated_at,
              last_updated_by, pause_reason
       FROM order_operations
       WHERE order_id = $1
       ORDER BY sequence ASC`,
      [orderId],
    ),
    pool.query<{
      id: string;
      inspection_number: string;
      order_id: string;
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
    }>(
      `SELECT id, inspection_number, order_id, operation_code, operation_name, parameter_summary,
              inspected_qty, accepted_qty, rejected_qty, rework_qty, defect_category, remarks,
              inspector, inspection_date::text AS inspection_date, status, rework_status,
              rework_remarks, reinspected_by, reinspection_date::text AS reinspection_date
       FROM quality_inspections
       WHERE order_id = $1
       ORDER BY created_at DESC`,
      [orderId],
    ),
    pool.query<{
      id: string;
      issue_number: string;
      order_id: string;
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
    }>(
      `SELECT id, issue_number, order_id, operation_code, operation_name, work_centre_name,
              category, downtime_reason, description, reported_by, reported_at, impact,
              assigned_owner, status, resolution_remarks, resolved_at
       FROM production_issues
       WHERE order_id = $1
       ORDER BY reported_at DESC`,
      [orderId],
    ),
    pool.query<{
      id: string;
      handover_ref: string;
      order_id: string;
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
    }>(
      `SELECT id, handover_ref, order_id, product_code, product_name, uom,
              accepted_qty_snapshot, previously_handed_over_qty, current_handover_qty,
              handover_date::text AS handover_date, submitted_by, scm_receipt_status,
              scm_receipt_ref, remarks
       FROM finished_goods_handovers
       WHERE order_id = $1
       ORDER BY created_at DESC`,
      [orderId],
    ),
    pool.query<Parameters<typeof mapHistoryRow>[0]>(
      `SELECT id, order_id, order_number, operation_code, operation_name, action,
              previous_status, new_status, quantity_updated, updated_by, event_timestamp, remarks
       FROM order_history_events
       WHERE order_id = $1
       ORDER BY event_timestamp DESC`,
      [orderId],
    ),
    pool.query<{
      sales_order_ref: string;
      status: string;
      verification_status: SalesOrderVerificationStatus;
      verified_by: string | null;
      verified_at: Date | null;
      verification_remarks: string | null;
    }>(
      `SELECT sales_order_ref, status, verification_status, verified_by, verified_at, verification_remarks
       FROM shared_sales_orders
       WHERE sales_order_ref = $1`,
      [orderRow.sales_order_ref],
    ),
  ]);

  const order = mapOrderRow(orderRow);

  const inspections: QualityInspection[] = inspRes.rows.map((r) => {
    const q: QualityInspection = {
      id: r.id,
      inspectionNumber: r.inspection_number,
      orderId: r.order_id,
      orderNumber: order.orderNumber,
      productCode: order.productCode,
      productName: order.productName,
      operationCode: r.operation_code,
      operationName: r.operation_name,
      parameterSummary: r.parameter_summary,
      inspectedQty: r.inspected_qty,
      acceptedQty: r.accepted_qty,
      rejectedQty: r.rejected_qty,
      reworkQty: r.rework_qty,
      defectCategory: r.defect_category,
      remarks: r.remarks,
      inspector: r.inspector,
      inspectionDate: r.inspection_date,
      status: r.status,
      reworkStatus: r.rework_status,
    };
    if (r.rework_remarks !== null) q.reworkRemarks = r.rework_remarks;
    if (r.reinspected_by !== null) q.reinspectedBy = r.reinspected_by;
    if (r.reinspection_date !== null) q.reinspectionDate = r.reinspection_date;
    return q;
  });

  const issues: ProductionIssue[] = issuesRes.rows.map((r) => {
    const iss: ProductionIssue = {
      id: r.id,
      issueNumber: r.issue_number,
      orderId: r.order_id,
      orderNumber: order.orderNumber,
      productCode: order.productCode,
      productName: order.productName,
      operationCode: r.operation_code,
      operationName: r.operation_name,
      workCentreName: r.work_centre_name,
      category: r.category,
      downtimeReason: r.downtime_reason,
      description: r.description,
      reportedBy: r.reported_by,
      reportedAt: r.reported_at.toISOString(),
      impact: r.impact,
      assignedOwner: r.assigned_owner,
      status: r.status,
    };
    if (r.resolution_remarks !== null) iss.resolutionRemarks = r.resolution_remarks;
    if (r.resolved_at !== null) iss.resolvedAt = r.resolved_at.toISOString();
    return iss;
  });

  const handovers: FinishedGoodsHandover[] = handoversRes.rows.map((r) => {
    const ho: FinishedGoodsHandover = {
      id: r.id,
      handoverRef: r.handover_ref,
      orderId: r.order_id,
      orderNumber: order.orderNumber,
      productCode: r.product_code,
      productName: r.product_name,
      uom: r.uom,
      acceptedQty: r.accepted_qty_snapshot,
      previouslyHandedOverQty: r.previously_handed_over_qty,
      currentHandoverQty: r.current_handover_qty,
      handoverDate: r.handover_date,
      submittedBy: r.submitted_by,
      scmReceiptStatus: r.scm_receipt_status,
      remarks: r.remarks,
    };
    if (r.scm_receipt_ref !== null) ho.scmReceiptRef = r.scm_receipt_ref;
    return ho;
  });

  const soMetaRow = salesOrderMetaRes.rows[0];
  let salesOrderVerification: SalesOrderVerificationSummary | undefined;
  if (soMetaRow) {
    salesOrderVerification = {
      salesOrderRef: soMetaRow.sales_order_ref,
      salesStatus: soMetaRow.status,
      verificationStatus: soMetaRow.verification_status,
    };
    if (soMetaRow.verified_by !== null) {
      salesOrderVerification.verifiedBy = soMetaRow.verified_by;
    }
    if (soMetaRow.verified_at !== null) {
      salesOrderVerification.verifiedAt = soMetaRow.verified_at.toISOString();
    }
    if (soMetaRow.verification_remarks !== null) {
      salesOrderVerification.verificationRemarks = soMetaRow.verification_remarks;
    }
  }

  return {
    order,
    materials: materialsRes.rows.map(mapMaterialRow),
    operations: opsRes.rows.map(mapOperationRow),
    inspections,
    issues,
    handovers,
    history: historyRes.rows.map(mapHistoryRow),
    ...(salesOrderVerification ? { salesOrderVerification } : {}),
  };
}

export async function createManualOrder(
  input: CreateManualOrderInput,
  actor: AuthenticatedUser,
): Promise<ProductionOrder> {
  return withTransaction(async (client) => {
    const soRes = await client.query<{
      sales_order_ref: string;
      customer_name: string;
      status: string;
      verification_status: SalesOrderVerificationStatus;
    }>(
      `SELECT sales_order_ref, customer_name, status, verification_status
       FROM shared_sales_orders
       WHERE sales_order_ref = $1`,
      [input.salesOrderRef],
    );
    const salesOrder = soRes.rows[0];
    if (!salesOrder) {
      throw new UnprocessableEntityError(
        `Confirmed Sales Order '${input.salesOrderRef}' was not found in Sales & CRM references.`,
      );
    }
    if (salesOrder.status === "Cancelled") {
      throw new UnprocessableEntityError(
        `Sales Order '${input.salesOrderRef}' is Cancelled and cannot release production orders.`,
      );
    }
    if (salesOrder.verification_status !== "Verified") {
      throw new UnprocessableEntityError(
        `Sales Order '${input.salesOrderRef}' has status '${salesOrder.verification_status}' and must be Verified in Production before releasing a production order.`,
      );
    }

    const prodRes = await client.query<{
      product_code: string;
      product_name: string;
      uom: string;
      approved_bom_ref: string;
      bom_revision: string;
      specifications: string;
    }>(
      `SELECT product_code, product_name, uom, approved_bom_ref, bom_revision, specifications
       FROM shared_products
       WHERE product_code = $1 AND is_active = TRUE`,
      [input.productCode],
    );
    const product = prodRes.rows[0];
    if (!product) {
      throw new UnprocessableEntityError(
        `Product '${input.productCode}' was not found or is inactive in shared ERP masters.`,
      );
    }

    const orderNumber = await nextDocumentCode(client, "ORDER");
    const releaseNotes =
      input.notes?.trim() ||
      "Manually released via Production controlled fallback workflow (pre-Planning).";

    const insertedOrderRes = await client.query<ProductionOrderRow>(
      `INSERT INTO production_orders (
        order_number, sales_order_ref, customer_name, product_code, product_name,
        uom, approved_bom_ref, bom_revision, specifications, origin, target_qty,
        start_date, due_date, priority, status, material_readiness,
        assigned_supervisor, notes, created_by
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,'Manual',$10,$11,$12,$13,'Pending','Partial',$14,$15,$16
      )
      RETURNING
        id, order_number, sales_order_ref, customer_name, product_code, product_name,
        uom, approved_bom_ref, bom_revision, specifications, origin, target_qty,
        produced_qty, accepted_qty, rejected_qty, rework_qty, handed_over_qty,
        start_date::text AS start_date, due_date::text AS due_date, priority, status,
        material_readiness, assigned_supervisor, notes`,
      [
        orderNumber,
        salesOrder.sales_order_ref,
        salesOrder.customer_name,
        product.product_code,
        product.product_name,
        product.uom,
        product.approved_bom_ref,
        product.bom_revision,
        product.specifications,
        input.targetQty,
        input.startDate,
        input.dueDate,
        input.priority,
        input.assignedSupervisor,
        releaseNotes,
        actor.id,
      ],
    );
    const createdOrder = insertedOrderRes.rows[0]!;

    // Resolve routing steps from active Routing Master, or fallback to active operation/work centre
    const routingSteps = await resolveDefaultRoutingSteps(client, product.product_code);
    for (const step of routingSteps) {
      await client.query(
        `INSERT INTO order_operations (
          order_id, sequence, operation_code, operation_name, work_centre_code,
          work_centre_name, target_qty, produced_qty, status, last_updated_by_id, last_updated_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,0,'Not Started',$8,$9)`,
        [
          createdOrder.id,
          step.sequence,
          step.operationCode,
          step.operationName,
          step.workCentreCode,
          step.workCentreName,
          input.targetQty,
          actor.id,
          actor.name,
        ],
      );
    }

    // Populate material lines from read-only Shared BOM
    const bomMaterialsRes = await client.query<{
      material_code: string;
      material_name: string;
      uom: string;
      qty_per_unit: string;
      available_in_scm: number;
    }>(
      `SELECT material_code, material_name, uom, qty_per_unit::text, available_in_scm
       FROM shared_bom_materials
       WHERE product_code = $1`,
      [product.product_code],
    );

    const bomLines =
      bomMaterialsRes.rows.length > 0
        ? bomMaterialsRes.rows
        : [
            {
              material_code: "RM-GEN-01",
              material_name: `Primary Material Kit (${product.approved_bom_ref})`,
              uom: "Sets",
              qty_per_unit: "1",
              available_in_scm: input.targetQty,
            },
          ];

    for (const line of bomLines) {
      const requiredQty = Math.max(1, Math.ceil(input.targetQty * Number(line.qty_per_unit)));
      const shortageQty = Math.max(0, requiredQty - line.available_in_scm);
      const reqRef = await nextDocumentCode(client, "SCM_REQUEST");

      const matRes = await client.query<{ id: string }>(
        `INSERT INTO order_materials (
          order_id, material_code, material_name, uom, required_qty,
          available_in_scm, reserved_qty, issued_qty, shortage_qty, pending_request_ref
        ) VALUES ($1,$2,$3,$4,$5,$6,0,0,$7,$8)
        RETURNING id`,
        [
          createdOrder.id,
          line.material_code,
          line.material_name,
          line.uom,
          requiredQty,
          line.available_in_scm,
          shortageQty,
          reqRef,
        ],
      );

      await client.query(
        `INSERT INTO scm_material_requests (
          request_number, order_id, order_material_id, requested_qty, status,
          requested_by_id, requested_by_name, remarks
        ) VALUES ($1,$2,$3,$4,'Submitted',$5,$6,$7)`,
        [
          reqRef,
          createdOrder.id,
          matRes.rows[0]!.id,
          requiredQty,
          actor.id,
          actor.name,
          "Initial material allocation request on manual order release.",
        ],
      );
    }

    await client.query(
      `UPDATE shared_sales_orders
       SET status = 'In Production', updated_at = NOW()
       WHERE sales_order_ref = $1 AND status = 'Confirmed'`,
      [salesOrder.sales_order_ref],
    );

    await appendOrderHistory(client, {
      orderId: createdOrder.id,
      orderNumber: createdOrder.order_number,
      action: "Manual Order Created & Released",
      previousStatus: "Draft",
      newStatus: "Pending",
      actorId: actor.id,
      updatedBy: actor.name,
      remarks: releaseNotes,
    });

    // Reload order after material readiness trigger
    const refreshed = await client.query<ProductionOrderRow>(
      `SELECT
         id, order_number, sales_order_ref, customer_name, product_code, product_name,
         uom, approved_bom_ref, bom_revision, specifications, origin, target_qty,
         produced_qty, accepted_qty, rejected_qty, rework_qty, handed_over_qty,
         start_date::text AS start_date, due_date::text AS due_date, priority, status,
         material_readiness, assigned_supervisor, notes
       FROM production_orders WHERE id = $1`,
      [createdOrder.id],
    );
    return mapOrderRow(refreshed.rows[0]!);
  });
}

async function resolveDefaultRoutingSteps(
  client: PoolClient,
  productCode: string,
): Promise<
  Array<{
    sequence: number;
    operationCode: string;
    operationName: string;
    workCentreCode: string;
    workCentreName: string;
  }>
> {
  const routingStepsRes = await client.query<{
    sequence: number;
    operation_code: string;
    operation_name: string;
    work_centre_code: string;
    work_centre_name: string;
  }>(
    `SELECT
       rs.sequence,
       om.code AS operation_code,
       om.name AS operation_name,
       wc.code AS work_centre_code,
       wc.name AS work_centre_name
     FROM routing_masters rm
     JOIN routing_steps rs ON rs.routing_id = rm.id
     JOIN operation_masters om ON om.id = rs.operation_id
     JOIN work_centre_masters wc ON wc.id = rs.work_centre_id
     WHERE rm.product_code = $1 AND rm.status = 'Active'
     ORDER BY rm.updated_at DESC, rs.sequence ASC`,
    [productCode],
  );

  if (routingStepsRes.rows.length > 0) {
    return routingStepsRes.rows.map((r) => ({
      sequence: r.sequence,
      operationCode: r.operation_code,
      operationName: r.operation_name,
      workCentreCode: r.work_centre_code,
      workCentreName: r.work_centre_name,
    }));
  }

  const fallbackOpRes = await client.query<{ code: string; name: string }>(
    `SELECT code, name FROM operation_masters
     WHERE status = 'Active'
     ORDER BY (code = 'OP-MCH') DESC, code ASC
     LIMIT 1`,
  );
  const fallbackWcRes = await client.query<{ code: string; name: string }>(
    `SELECT code, name FROM work_centre_masters
     WHERE status = 'Active'
     ORDER BY (code = 'WC-CNC-02') DESC, code ASC
     LIMIT 1`,
  );

  const fallbackOp = fallbackOpRes.rows[0];
  const fallbackWc = fallbackWcRes.rows[0];
  if (!fallbackOp || !fallbackWc) {
    throw new UnprocessableEntityError(
      "No active Operation Master and Work Centre Master exist to schedule this order.",
    );
  }

  return [
    {
      sequence: 10,
      operationCode: fallbackOp.code,
      operationName: fallbackOp.name,
      workCentreCode: fallbackWc.code,
      workCentreName: fallbackWc.name,
    },
  ];
}

export async function createScmMaterialRequest(params: {
  orderId: string;
  materialId: string;
  requestedQty: number;
  remarks?: string;
  actor: AuthenticatedUser;
}): Promise<OrderMaterialItem> {
  return withTransaction(async (client) => {
    const matRes = await client.query<
      Parameters<typeof mapMaterialRow>[0] & { order_number: string }
    >(
      `SELECT om.id, om.material_code, om.material_name, om.uom, om.required_qty,
              om.available_in_scm, om.reserved_qty, om.issued_qty, om.shortage_qty,
              om.pending_request_ref, om.issue_reference, po.order_number
       FROM order_materials om
       JOIN production_orders po ON po.id = om.order_id
       WHERE om.id = $1 AND om.order_id = $2
       FOR UPDATE OF om`,
      [params.materialId, params.orderId],
    );

    const row = matRes.rows[0];
    if (!row) {
      throw new NotFoundError("Material line not found for this Production Order.");
    }

    const requestRef = await nextDocumentCode(client, "SCM_REQUEST");

    await client.query(
      `INSERT INTO scm_material_requests (
        request_number, order_id, order_material_id, requested_qty, status,
        requested_by_id, requested_by_name, remarks
      ) VALUES ($1,$2,$3,$4,'Submitted',$5,$6,$7)`,
      [
        requestRef,
        params.orderId,
        params.materialId,
        params.requestedQty,
        params.actor.id,
        params.actor.name,
        params.remarks?.trim() || "Replenishment request submitted by Production.",
      ],
    );

    const updatedRes = await client.query<Parameters<typeof mapMaterialRow>[0]>(
      `UPDATE order_materials
       SET pending_request_ref = $2
       WHERE id = $1
       RETURNING id, material_code, material_name, uom, required_qty, available_in_scm,
                 reserved_qty, issued_qty, shortage_qty, pending_request_ref, issue_reference`,
      [params.materialId, requestRef],
    );

    await appendOrderHistory(client, {
      orderId: params.orderId,
      orderNumber: row.order_number,
      action: "SCM Material Request Submitted",
      actorId: params.actor.id,
      updatedBy: params.actor.name,
      remarks: `Submitted request ${requestRef} for ${params.requestedQty} ${row.uom} of ${row.material_name}. SCM remains inventory owner.`,
    });

    return mapMaterialRow(updatedRes.rows[0]!);
  });
}
