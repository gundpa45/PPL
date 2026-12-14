import { pool } from "../../db/pool.js";
import { withTransaction } from "../../db/transaction.js";
import { NotFoundError, UnprocessableEntityError } from "../../errors/app-error.js";
import type {
  AuthenticatedUser,
  MaterialReadinessState,
  SalesOrderBomFeasibilityLine,
  SalesOrderVerificationItem,
  SalesOrderVerificationLog,
  SalesOrderVerificationStatus,
} from "../../types/domain.js";
import {
  assertSalesOrderCanBeVerified,
  computeSalesOrderMaterialFeasibility,
} from "./sales-orders.rules.js";
import type {
  InboundSalesOrderInput,
  ListSalesOrdersQuery,
  VerifySalesOrderInput,
} from "./sales-orders.validation.js";

interface SalesOrderVerificationRow {
  sales_order_ref: string;
  customer_name: string;
  product_code: string;
  product_name: string;
  uom: string;
  approved_bom_ref: string;
  bom_revision: string;
  specifications: string;
  product_is_active: boolean;
  ordered_qty: number;
  promised_date: string;
  sales_status: string;
  source_module: string;
  sent_to_production_at: Date;
  verification_status: SalesOrderVerificationStatus;
  verified_by: string | null;
  verified_at: Date | null;
  verification_remarks: string | null;
  has_active_routing: boolean;
  allocated_production_qty: number;
  linked_orders_count: number;
}

const SALES_ORDER_SELECT = `
  SELECT
    so.sales_order_ref,
    so.customer_name,
    so.product_code,
    sp.product_name,
    sp.uom,
    sp.approved_bom_ref,
    sp.bom_revision,
    sp.specifications,
    sp.is_active AS product_is_active,
    so.ordered_qty,
    so.promised_date::text AS promised_date,
    so.status AS sales_status,
    so.source_module,
    so.sent_to_production_at,
    so.verification_status,
    so.verified_by,
    so.verified_at,
    so.verification_remarks,
    EXISTS (
      SELECT 1 FROM routing_masters rm
      WHERE rm.product_code = so.product_code AND rm.status = 'Active'
    ) AS has_active_routing,
    COALESCE((
      SELECT SUM(po.target_qty)::int
      FROM production_orders po
      WHERE po.sales_order_ref = so.sales_order_ref
    ), 0) AS allocated_production_qty,
    COALESCE((
      SELECT COUNT(*)::int
      FROM production_orders po
      WHERE po.sales_order_ref = so.sales_order_ref
    ), 0) AS linked_orders_count
  FROM shared_sales_orders so
  JOIN shared_products sp ON sp.product_code = so.product_code
`;

function computeBomLinesForOrder(
  bomRows: Array<{
    material_code: string;
    material_name: string;
    uom: string;
    qty_per_unit: string;
    available_in_scm: number;
  }>,
  orderedQty: number,
): SalesOrderBomFeasibilityLine[] {
  return bomRows.map((b) => {
    const requiredQty = Math.max(1, Math.ceil(orderedQty * Number(b.qty_per_unit)));
    const shortageQty = Math.max(0, requiredQty - b.available_in_scm);
    return {
      materialCode: b.material_code,
      materialName: b.material_name,
      uom: b.uom,
      requiredQty,
      availableInScm: b.available_in_scm,
      shortageQty,
    };
  });
}

function mapSalesOrderVerificationRow(
  row: SalesOrderVerificationRow,
  materialFeasibility: MaterialReadinessState,
): SalesOrderVerificationItem {
  const item: SalesOrderVerificationItem = {
    salesOrderRef: row.sales_order_ref,
    customerName: row.customer_name,
    productCode: row.product_code,
    productName: row.product_name,
    uom: row.uom,
    approvedBomRef: row.approved_bom_ref,
    bomRevision: row.bom_revision,
    specifications: row.specifications,
    orderedQty: row.ordered_qty,
    promisedDate: row.promised_date,
    salesStatus: row.sales_status,
    sourceModule: row.source_module,
    sentToProductionAt: row.sent_to_production_at.toISOString(),
    verificationStatus: row.verification_status,
    hasActiveProduct: row.product_is_active,
    hasActiveRouting: row.has_active_routing,
    materialFeasibility,
    allocatedProductionQty: row.allocated_production_qty,
    linkedOrdersCount: row.linked_orders_count,
  };
  if (row.verified_by !== null) item.verifiedBy = row.verified_by;
  if (row.verified_at !== null) item.verifiedAt = row.verified_at.toISOString();
  if (row.verification_remarks !== null) item.verificationRemarks = row.verification_remarks;
  return item;
}

export async function listSalesOrdersForVerification(
  query?: ListSalesOrdersQuery,
): Promise<SalesOrderVerificationItem[]> {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (query?.verificationStatus) {
    params.push(query.verificationStatus);
    conditions.push(`so.verification_status = $${params.length}`);
  }
  if (query?.search) {
    params.push(`%${query.search}%`);
    const idx = params.length;
    conditions.push(
      `(so.sales_order_ref ILIKE $${idx} OR so.customer_name ILIKE $${idx} OR so.product_code ILIKE $${idx} OR sp.product_name ILIKE $${idx})`,
    );
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const [ordersRes, bomRes] = await Promise.all([
    pool.query<SalesOrderVerificationRow>(
      `${SALES_ORDER_SELECT}
       ${whereClause}
       ORDER BY
         CASE so.verification_status
           WHEN 'Pending Verification' THEN 1
           WHEN 'Clarification Requested' THEN 2
           WHEN 'Verified' THEN 3
           ELSE 4
         END ASC,
         so.promised_date ASC,
         so.sales_order_ref ASC`,
      params,
    ),
    pool.query<{
      product_code: string;
      material_code: string;
      material_name: string;
      uom: string;
      qty_per_unit: string;
      available_in_scm: number;
    }>(
      `SELECT product_code, material_code, material_name, uom, qty_per_unit::text, available_in_scm
       FROM shared_bom_materials
       ORDER BY material_code ASC`,
    ),
  ]);

  const bomByProduct = new Map<string, typeof bomRes.rows>();
  for (const row of bomRes.rows) {
    const arr = bomByProduct.get(row.product_code) ?? [];
    arr.push(row);
    bomByProduct.set(row.product_code, arr);
  }

  return ordersRes.rows.map((row) => {
    const bomLines = computeBomLinesForOrder(
      bomByProduct.get(row.product_code) ?? [],
      row.ordered_qty,
    );
    const feasibility = computeSalesOrderMaterialFeasibility(bomLines);
    return mapSalesOrderVerificationRow(row, feasibility);
  });
}

export async function getSalesOrderVerificationDetails(salesOrderRef: string): Promise<{
  salesOrder: SalesOrderVerificationItem;
  bomLines: SalesOrderBomFeasibilityLine[];
  linkedOrders: Array<{
    id: string;
    orderNumber: string;
    targetQty: number;
    producedQty: number;
    status: string;
    dueDate: string;
  }>;
  history: SalesOrderVerificationLog[];
}> {
  const orderRes = await pool.query<SalesOrderVerificationRow>(
    `${SALES_ORDER_SELECT} WHERE so.sales_order_ref = $1`,
    [salesOrderRef],
  );
  const row = orderRes.rows[0];
  if (!row) {
    throw new NotFoundError(`Sales Order '${salesOrderRef}' was not found.`);
  }

  const [bomRes, linkedRes, logsRes] = await Promise.all([
    pool.query<{
      material_code: string;
      material_name: string;
      uom: string;
      qty_per_unit: string;
      available_in_scm: number;
    }>(
      `SELECT material_code, material_name, uom, qty_per_unit::text, available_in_scm
       FROM shared_bom_materials
       WHERE product_code = $1
       ORDER BY material_code ASC`,
      [row.product_code],
    ),
    pool.query<{
      id: string;
      order_number: string;
      target_qty: number;
      produced_qty: number;
      status: string;
      due_date: string;
    }>(
      `SELECT id, order_number, target_qty, produced_qty, status, due_date::text AS due_date
       FROM production_orders
       WHERE sales_order_ref = $1
       ORDER BY created_at DESC`,
      [salesOrderRef],
    ),
    pool.query<{
      id: string;
      sales_order_ref: string;
      action: string;
      previous_status: string | null;
      new_status: string;
      actor_name: string;
      remarks: string;
      created_at: Date;
    }>(
      `SELECT id, sales_order_ref, action, previous_status, new_status, actor_name, remarks, created_at
       FROM sales_order_verification_logs
       WHERE sales_order_ref = $1
       ORDER BY created_at DESC`,
      [salesOrderRef],
    ),
  ]);

  const bomLines = computeBomLinesForOrder(bomRes.rows, row.ordered_qty);
  const feasibility = computeSalesOrderMaterialFeasibility(bomLines);

  return {
    salesOrder: mapSalesOrderVerificationRow(row, feasibility),
    bomLines,
    linkedOrders: linkedRes.rows.map((o) => ({
      id: o.id,
      orderNumber: o.order_number,
      targetQty: o.target_qty,
      producedQty: o.produced_qty,
      status: o.status,
      dueDate: o.due_date,
    })),
    history: logsRes.rows.map((l) => {
      const log: SalesOrderVerificationLog = {
        id: l.id,
        salesOrderRef: l.sales_order_ref,
        action: l.action,
        newStatus: l.new_status,
        actorName: l.actor_name,
        remarks: l.remarks,
        timestamp: l.created_at.toISOString(),
      };
      if (l.previous_status !== null) log.previousStatus = l.previous_status;
      return log;
    }),
  };
}

export async function verifySalesOrder(
  salesOrderRef: string,
  input: VerifySalesOrderInput,
  actor: AuthenticatedUser,
): Promise<SalesOrderVerificationItem> {
  return withTransaction(async (client) => {
    const lockedRes = await client.query<{
      sales_order_ref: string;
      product_code: string;
      ordered_qty: number;
      status: string;
      verification_status: SalesOrderVerificationStatus;
      product_is_active: boolean;
    }>(
      `SELECT so.sales_order_ref, so.product_code, so.ordered_qty, so.status,
              so.verification_status, sp.is_active AS product_is_active
       FROM shared_sales_orders so
       JOIN shared_products sp ON sp.product_code = so.product_code
       WHERE so.sales_order_ref = $1
       FOR UPDATE OF so`,
      [salesOrderRef],
    );
    const existing = lockedRes.rows[0];
    if (!existing) {
      throw new NotFoundError(`Sales Order '${salesOrderRef}' was not found.`);
    }

    assertSalesOrderCanBeVerified({
      salesOrderRef: existing.sales_order_ref,
      salesStatus: existing.status,
      productIsActive: existing.product_is_active,
      decision: input.decision,
      remarks: input.remarks,
    });

    const resolvedRemarks =
      input.remarks.trim() ||
      (input.decision === "Verified"
        ? "Verified BOM, routing, and schedule feasibility for Production."
        : "");

    await client.query(
      `UPDATE shared_sales_orders
       SET verification_status = $2,
           verified_by_id = $3,
           verified_by = $4,
           verified_at = NOW(),
           verification_remarks = $5
       WHERE sales_order_ref = $1`,
      [salesOrderRef, input.decision, actor.id, actor.name, resolvedRemarks],
    );

    const bomRes = await client.query<{
      material_code: string;
      material_name: string;
      uom: string;
      qty_per_unit: string;
      available_in_scm: number;
    }>(
      `SELECT material_code, material_name, uom, qty_per_unit::text, available_in_scm
       FROM shared_bom_materials
       WHERE product_code = $1`,
      [existing.product_code],
    );
    const bomLines = computeBomLinesForOrder(bomRes.rows, existing.ordered_qty);
    const feasibility = computeSalesOrderMaterialFeasibility(bomLines);

    await client.query(
      `INSERT INTO sales_order_verification_logs (
        sales_order_ref, action, previous_status, new_status, actor_id, actor_name,
        remarks, readiness_snapshot
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)`,
      [
        salesOrderRef,
        input.decision,
        existing.verification_status,
        input.decision,
        actor.id,
        actor.name,
        resolvedRemarks,
        JSON.stringify({
          productIsActive: existing.product_is_active,
          materialFeasibility: feasibility,
          orderedQty: existing.ordered_qty,
        }),
      ],
    );

    const refreshed = await client.query<SalesOrderVerificationRow>(
      `${SALES_ORDER_SELECT} WHERE so.sales_order_ref = $1`,
      [salesOrderRef],
    );
    return mapSalesOrderVerificationRow(refreshed.rows[0]!, feasibility);
  });
}

export async function receiveInboundSalesOrder(
  input: InboundSalesOrderInput,
  actor: AuthenticatedUser,
): Promise<SalesOrderVerificationItem> {
  return withTransaction(async (client) => {
    const prodRes = await client.query<{ product_code: string; is_active: boolean }>(
      "SELECT product_code, is_active FROM shared_products WHERE product_code = $1",
      [input.productCode],
    );
    const product = prodRes.rows[0];
    if (!product || !product.is_active) {
      throw new UnprocessableEntityError(
        `Shared ERP Product '${input.productCode}' was not found or is inactive.`,
      );
    }

    const existingRes = await client.query<{
      sales_order_ref: string;
      verification_status: SalesOrderVerificationStatus;
      status: string;
    }>(
      `SELECT sales_order_ref, verification_status, status
       FROM shared_sales_orders
       WHERE sales_order_ref = $1
       FOR UPDATE`,
      [input.salesOrderRef],
    );
    const existing = existingRes.rows[0];

    const remarksText =
      input.remarks?.trim() || "Sent from Sales & CRM module for Production feasibility verification.";

    if (existing) {
      if (existing.status === "In Production" || existing.status === "Fulfilled") {
        throw new UnprocessableEntityError(
          `Sales Order '${input.salesOrderRef}' is already '${existing.status}' and cannot be re-submitted.`,
        );
      }

      await client.query(
        `UPDATE shared_sales_orders
         SET customer_name = $2,
             product_code = $3,
             ordered_qty = $4,
             promised_date = $5::date,
             status = 'Confirmed',
             sent_to_production_at = NOW(),
             verification_status = 'Pending Verification',
             verified_by_id = NULL,
             verified_by = NULL,
             verified_at = NULL,
             verification_remarks = NULL
         WHERE sales_order_ref = $1`,
        [
          input.salesOrderRef,
          input.customerName,
          input.productCode,
          input.orderedQty,
          input.promisedDate,
        ],
      );

      await client.query(
        `INSERT INTO sales_order_verification_logs (
          sales_order_ref, action, previous_status, new_status, actor_id, actor_name, remarks
        ) VALUES ($1,'Re-submitted for Verification',$2,'Pending Verification',$3,$4,$5)`,
        [
          input.salesOrderRef,
          existing.verification_status,
          actor.id,
          actor.name,
          remarksText,
        ],
      );
    } else {
      await client.query(
        `INSERT INTO shared_sales_orders (
          sales_order_ref, customer_name, product_code, ordered_qty, promised_date,
          status, source_module, verification_status
        ) VALUES ($1,$2,$3,$4,$5::date,'Confirmed','Sales & CRM','Pending Verification')`,
        [
          input.salesOrderRef,
          input.customerName,
          input.productCode,
          input.orderedQty,
          input.promisedDate,
        ],
      );

      await client.query(
        `INSERT INTO sales_order_verification_logs (
          sales_order_ref, action, previous_status, new_status, actor_id, actor_name, remarks
        ) VALUES ($1,'Received from Sales & CRM',NULL,'Pending Verification',$2,$3,$4)`,
        [input.salesOrderRef, actor.id, actor.name, remarksText],
      );
    }

    const bomRes = await client.query<{
      material_code: string;
      material_name: string;
      uom: string;
      qty_per_unit: string;
      available_in_scm: number;
    }>(
      `SELECT material_code, material_name, uom, qty_per_unit::text, available_in_scm
       FROM shared_bom_materials
       WHERE product_code = $1`,
      [input.productCode],
    );
    const bomLines = computeBomLinesForOrder(bomRes.rows, input.orderedQty);
    const feasibility = computeSalesOrderMaterialFeasibility(bomLines);

    const refreshed = await client.query<SalesOrderVerificationRow>(
      `${SALES_ORDER_SELECT} WHERE so.sales_order_ref = $1`,
      [input.salesOrderRef],
    );
    return mapSalesOrderVerificationRow(refreshed.rows[0]!, feasibility);
  });
}
