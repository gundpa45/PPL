import { pool } from "../../db/pool.js";
import type {
  SalesOrderVerificationStatus,
  SharedProductReference,
  SharedSalesOrderReference,
} from "../../types/domain.js";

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
    status: string;
    verification_status: SalesOrderVerificationStatus;
    verified_by: string | null;
    verified_at: Date | null;
    verification_remarks: string | null;
  }>(
    `SELECT
       sales_order_ref,
       customer_name,
       product_code,
       ordered_qty,
       promised_date::text AS promised_date,
       status,
       verification_status,
       verified_by,
       verified_at,
       verification_remarks
     FROM shared_sales_orders
     WHERE status <> 'Cancelled'
     ORDER BY promised_date ASC, sales_order_ref ASC`,
  );

  return result.rows.map((row) => {
    const item: SharedSalesOrderReference = {
      salesOrderRef: row.sales_order_ref,
      customerName: row.customer_name,
      productCode: row.product_code,
      orderedQty: row.ordered_qty,
      promisedDate: row.promised_date,
      salesStatus: row.status,
      verificationStatus: row.verification_status,
    };
    if (row.verified_by !== null) item.verifiedBy = row.verified_by;
    if (row.verified_at !== null) item.verifiedAt = row.verified_at.toISOString();
    if (row.verification_remarks !== null) item.verificationRemarks = row.verification_remarks;
    return item;
  });
}
