import { pool } from "../../db/pool.js";
import type { OutputTrendPoint, ReportType } from "../../types/domain.js";
import { mapHandoverRow } from "../handover/handover.repository.js";
import { mapIssueRow } from "../issues/issues.repository.js";
import { mapOrderRow, type ProductionOrderRow } from "../orders/orders.repository.js";
import { mapInspectionRow } from "../quality/quality.repository.js";
import type { ReportFilterQuery } from "./reports.validation.js";

export async function fetchReportsDataset(filters?: ReportFilterQuery) {
  const orderConds: string[] = [];
  const orderParams: unknown[] = [];

  if (filters?.orderId) {
    orderParams.push(filters.orderId);
    orderConds.push(`id = $${orderParams.length}`);
  }
  if (filters?.productCode) {
    orderParams.push(filters.productCode);
    orderConds.push(`product_code = $${orderParams.length}`);
  }
  if (filters?.status) {
    orderParams.push(filters.status);
    orderConds.push(`status = $${orderParams.length}`);
  }
  if (filters?.dateFrom) {
    orderParams.push(filters.dateFrom);
    orderConds.push(`due_date >= $${orderParams.length}::date`);
  }
  if (filters?.dateTo) {
    orderParams.push(filters.dateTo);
    orderConds.push(`due_date <= $${orderParams.length}::date`);
  }

  const orderWhere = orderConds.length > 0 ? `WHERE ${orderConds.join(" AND ")}` : "";

  const trendConds: string[] = [];
  const trendParams: unknown[] = [];
  if (filters?.dateFrom) {
    trendParams.push(filters.dateFrom);
    trendConds.push(`trend_date >= $${trendParams.length}::date`);
  }
  if (filters?.dateTo) {
    trendParams.push(filters.dateTo);
    trendConds.push(`trend_date <= $${trendParams.length}::date`);
  }
  const trendWhere = trendConds.length > 0 ? `WHERE ${trendConds.join(" AND ")}` : "";

  const inspConds: string[] = [];
  const inspParams: unknown[] = [];
  if (filters?.orderId) {
    inspParams.push(filters.orderId);
    inspConds.push(`qi.order_id = $${inspParams.length}`);
  }
  if (filters?.productCode) {
    inspParams.push(filters.productCode);
    inspConds.push(`po.product_code = $${inspParams.length}`);
  }
  if (filters?.dateFrom) {
    inspParams.push(filters.dateFrom);
    inspConds.push(`qi.inspection_date >= $${inspParams.length}::date`);
  }
  if (filters?.dateTo) {
    inspParams.push(filters.dateTo);
    inspConds.push(`qi.inspection_date <= $${inspParams.length}::date`);
  }
  const inspWhere = inspConds.length > 0 ? `WHERE ${inspConds.join(" AND ")}` : "";

  const issueConds: string[] = [];
  const issueParams: unknown[] = [];
  if (filters?.orderId) {
    issueParams.push(filters.orderId);
    issueConds.push(`pi.order_id = $${issueParams.length}`);
  }
  if (filters?.productCode) {
    issueParams.push(filters.productCode);
    issueConds.push(`po.product_code = $${issueParams.length}`);
  }
  if (filters?.dateFrom) {
    issueParams.push(filters.dateFrom);
    issueConds.push(`pi.reported_at::date >= $${issueParams.length}::date`);
  }
  if (filters?.dateTo) {
    issueParams.push(filters.dateTo);
    issueConds.push(`pi.reported_at::date <= $${issueParams.length}::date`);
  }
  const issueWhere = issueConds.length > 0 ? `WHERE ${issueConds.join(" AND ")}` : "";

  const [ordersRes, trendRes, inspectionsRes, issuesRes, handoversRes] = await Promise.all([
    pool.query<ProductionOrderRow>(
      `SELECT
         id, order_number, sales_order_ref, customer_name, product_code, product_name,
         uom, approved_bom_ref, bom_revision, specifications, origin, target_qty,
         produced_qty, accepted_qty, rejected_qty, rework_qty, handed_over_qty,
         start_date::text AS start_date, due_date::text AS due_date, priority, status,
         material_readiness, assigned_supervisor, notes
       FROM production_orders
       ${orderWhere}
       ORDER BY due_date ASC, order_number ASC`,
      orderParams,
    ),
    pool.query<{ date_label: string; planned_units: number; actual_units: number }>(
      `SELECT date_label, planned_units, actual_units
       FROM v_daily_output_trend
       ${trendWhere}
       ORDER BY trend_date ASC`,
      trendParams,
    ),
    pool.query<Parameters<typeof mapInspectionRow>[0]>(
      `SELECT
         qi.id, qi.inspection_number, qi.order_id, po.order_number,
         po.product_code, po.product_name, qi.operation_code, qi.operation_name,
         qi.parameter_summary, qi.inspected_qty, qi.accepted_qty, qi.rejected_qty,
         qi.rework_qty, qi.defect_category, qi.remarks, qi.inspector,
         qi.inspection_date::text AS inspection_date, qi.status, qi.rework_status,
         qi.rework_remarks, qi.reinspected_by, qi.reinspection_date::text AS reinspection_date
       FROM quality_inspections qi
       JOIN production_orders po ON po.id = qi.order_id
       ${inspWhere}
       ORDER BY qi.inspection_date DESC, qi.inspection_number DESC`,
      inspParams,
    ),
    pool.query<Parameters<typeof mapIssueRow>[0]>(
      `SELECT
         pi.id, pi.issue_number, pi.order_id, po.order_number, po.product_code,
         po.product_name, pi.operation_code, pi.operation_name, pi.work_centre_name,
         pi.category, pi.downtime_reason, pi.description, pi.reported_by,
         pi.reported_at, pi.impact, pi.assigned_owner, pi.status,
         pi.resolution_remarks, pi.resolved_at
       FROM production_issues pi
       JOIN production_orders po ON po.id = pi.order_id
       ${issueWhere}
       ORDER BY pi.reported_at DESC`,
      issueParams,
    ),
    pool.query<Parameters<typeof mapHandoverRow>[0]>(
      `SELECT
         fg.id, fg.handover_ref, fg.order_id, po.order_number,
         fg.product_code, fg.product_name, fg.uom, fg.accepted_qty_snapshot,
         fg.previously_handed_over_qty, fg.current_handover_qty,
         fg.handover_date::text AS handover_date, fg.submitted_by,
         fg.scm_receipt_status, fg.scm_receipt_ref, fg.remarks
       FROM finished_goods_handovers fg
       JOIN production_orders po ON po.id = fg.order_id
       ORDER BY fg.created_at DESC`,
    ),
  ]);

  const dailyTrend: OutputTrendPoint[] = trendRes.rows.map((r) => ({
    dateLabel: r.date_label,
    plannedUnits: r.planned_units,
    actualUnits: r.actual_units,
  }));

  return {
    orders: ordersRes.rows.map(mapOrderRow),
    dailyTrend,
    inspections: inspectionsRes.rows.map(mapInspectionRow),
    issues: issuesRes.rows.map(mapIssueRow),
    handovers: handoversRes.rows.map(mapHandoverRow),
  };
}

export function serializeReportToCsv(
  reportType: ReportType,
  dataset: Awaited<ReturnType<typeof fetchReportsDataset>>,
): { filename: string; csv: string } {
  const toCsv = (headers: string[], rows: Array<Array<string | number>>) => {
    const esc = (v: string | number) => {
      const s = String(v ?? "");
      return s.includes('"') || s.includes(",") || s.includes("\n")
        ? `"${s.replace(/"/g, '""')}"`
        : s;
    };
    return [headers.map(esc).join(","), ...rows.map((r) => r.map(esc).join(","))].join("\r\n");
  };

  switch (reportType) {
    case "order-wise":
      return {
        filename: "order-wise-production-report.csv",
        csv: toCsv(
          ["Order #", "Sales Order", "Product Code", "Product Name", "Target", "Produced", "Remaining", "Due Date", "Status"],
          dataset.orders.map((o) => [
            o.orderNumber, o.salesOrderRef, o.productCode, o.productName,
            o.targetQty, o.producedQty, Math.max(0, o.targetQty - o.producedQty), o.dueDate, o.status,
          ]),
        ),
      };
    case "daily-output":
      return {
        filename: "daily-production-output-report.csv",
        csv: toCsv(
          ["Date", "Planned Target", "Actual Produced", "Variance"],
          dataset.dailyTrend.map((d) => [d.dateLabel, d.plannedUnits, d.actualUnits, d.actualUnits - d.plannedUnits]),
        ),
      };
    case "accepted-rejected":
      return {
        filename: "accepted-vs-rejected-report.csv",
        csv: toCsv(
          ["Order #", "Product", "Produced", "Accepted", "Rejected", "Yield %"],
          dataset.orders.map((o) => [
            o.orderNumber, o.productName, o.producedQty, o.acceptedQty, o.rejectedQty,
            o.producedQty > 0 ? `${Math.round((o.acceptedQty / o.producedQty) * 100)}%` : "0%",
          ]),
        ),
      };
    case "completion":
      return {
        filename: "production-completion-report.csv",
        csv: toCsv(
          ["Order #", "Product", "Target", "Produced", "Accepted", "Handed Over to SCM", "Due Date"],
          dataset.orders
            .filter((o) => o.status === "Completed")
            .map((o) => [o.orderNumber, o.productName, o.targetQty, o.producedQty, o.acceptedQty, o.handedOverQty, o.dueDate]),
        ),
      };
    case "pending-orders":
      return {
        filename: "pending-production-orders-report.csv",
        csv: toCsv(
          ["Order #", "Product", "Target", "Produced", "Remaining", "Due Date", "Status"],
          dataset.orders
            .filter((o) => o.status !== "Completed")
            .map((o) => [o.orderNumber, o.productName, o.targetQty, o.producedQty, Math.max(0, o.targetQty - o.producedQty), o.dueDate, o.status]),
        ),
      };
    case "issues-downtime":
      return {
        filename: "production-issues-downtime-report.csv",
        csv: toCsv(
          ["Issue #", "Order #", "Category", "Downtime Reason", "Impact", "Status"],
          dataset.issues.map((i) => [i.issueNumber, i.orderNumber, i.category, i.downtimeReason, i.impact, i.status]),
        ),
      };
    case "quality-inspection":
      return {
        filename: "quality-inspection-report.csv",
        csv: toCsv(
          ["Inspection #", "Order #", "Operation", "Inspected", "Accepted", "Rejected", "Inspector", "Date", "Status"],
          dataset.inspections.map((q) => [q.inspectionNumber, q.orderNumber, q.operationName, q.inspectedQty, q.acceptedQty, q.rejectedQty, q.inspector, q.inspectionDate, q.status]),
        ),
      };
    case "rework-summary":
      return {
        filename: "rework-summary-report.csv",
        csv: toCsv(
          ["Inspection #", "Order #", "Product", "Rework Qty", "Defect", "Rework Status"],
          dataset.inspections
            .filter((q) => q.reworkStatus !== "None")
            .map((q) => [q.inspectionNumber, q.orderNumber, q.productName, q.reworkQty, q.defectCategory, q.reworkStatus]),
        ),
      };
  }
}
