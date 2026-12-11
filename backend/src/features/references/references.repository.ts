import { pool } from "../../db/pool.js";
import type { SharedProductReference, SharedSalesOrderReference } from "../../types/domain.js";

export async function listSharedProducts(): Promise<SharedProductReference[]> {
  const result = await pool.query<{
    product_code: string;
    product_name: string;
    uom: string;
    approved_bom_ref: string;
    bom_revision: string;
    specifications: string;
  }>(
    `SELECT product_code, product_name, uom, approved_bom_ref, bom_revision, specifications
     FROM shared_products
     WHERE is_active = TRUE
     ORDER BY product_code ASC`,
  );

  return result.rows.map((row) => ({
    productCode: row.product_code,
    productName: row.product_name,
    uom: row.uom,
    approvedBomRef: row.approved_bom_ref,
    bomRevision: row.bom_revision,
    specifications: row.specifications,
  }));
}

export async function listSharedSalesOrders(): Promise<SharedSalesOrderReference[]> {
  const result = await pool.query<{
    sales_order_ref: string;
    customer_name: string;
    product_code: string;
    ordered_qty: number;
    promised_date: string;
  }>(
    `SELECT
       sales_order_ref,
       customer_name,
       product_code,
       ordered_qty,
       promised_date::text AS promised_date
     FROM shared_sales_orders
     WHERE status <> 'Cancelled'
     ORDER BY promised_date ASC, sales_order_ref ASC`,
  );

  return result.rows.map((row) => ({
    salesOrderRef: row.sales_order_ref,
    customerName: row.customer_name,
    productCode: row.product_code,
    orderedQty: row.ordered_qty,
    promisedDate: row.promised_date,
  }));
}
