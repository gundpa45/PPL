import { pool } from "../../db/pool.js";
import type {
  DashboardSnapshot,
  OrderStatus,
  OutputTrendPoint,
  ProductionAlert,
  ProductionOrder,
} from "../../types/domain.js";
import { mapIssueRow } from "../issues/issues.repository.js";
import {
  mapHistoryRow,
  mapOrderRow,
  type ProductionOrderRow,
} from "../orders/orders.repository.js";
import { mapInspectionRow } from "../quality/quality.repository.js";

export async function fetchDashboardSnapshot(): Promise<DashboardSnapshot> {
  const [
    refDateRes,
    ordersRes,
    trendRes,
    todaysOutputRes,
    recentHistoryRes,
    qualityAlertsRes,
    openIssuesRes,
    shortageMaterialsRes,
    pendingSalesOrdersRes,
  ] = await Promise.all([
    pool.query<{ today: string }>("SELECT CURRENT_DATE::text AS today"),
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
    pool.query<{ date_label: string; planned_units: number; actual_units: number }>(
      `SELECT date_label, planned_units, actual_units
       FROM v_daily_output_trend
       ORDER BY trend_date ASC
       LIMIT 14`,
    ),
    pool.query<{ total: number }>(
      `SELECT COALESCE(SUM(output_qty), 0)::int AS total
       FROM production_output_logs
       WHERE recorded_date = CURRENT_DATE`,
    ),
    pool.query<Parameters<typeof mapHistoryRow>[0]>(
      `SELECT id, order_id, order_number, operation_code, operation_name, action,
              previous_status, new_status, quantity_updated, updated_by, event_timestamp, remarks
       FROM order_history_events
       ORDER BY event_timestamp DESC
       LIMIT 6`,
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
       WHERE qi.status IN ('Partial Hold', 'Rejected')
          OR qi.rework_status IN ('Pending Rework', 'In Rework')
       ORDER BY qi.created_at DESC`,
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
       WHERE pi.status <> 'Resolved'
       ORDER BY pi.reported_at DESC`,
    ),
    pool.query<{
      order_id: string;
      order_number: string;
      material_name: string;
      uom: string;
      shortage_qty: number;
      pending_request_ref: string | null;
    }>(
      `SELECT om.order_id, po.order_number, om.material_name, om.uom,
              om.shortage_qty, om.pending_request_ref
       FROM order_materials om
       JOIN production_orders po ON po.id = om.order_id
       WHERE om.shortage_qty > 0 AND po.status <> 'Completed'
       ORDER BY om.shortage_qty DESC
       LIMIT 3`,
    ),
    pool.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt
       FROM shared_sales_orders
       WHERE verification_status IN ('Pending Verification', 'Clarification Requested')
         AND status <> 'Cancelled'`,
    ),
  ]);

  const referenceDate = refDateRes.rows[0]!.today;
  const orders: ProductionOrder[] = ordersRes.rows.map(mapOrderRow);

  const activeOrders = orders.filter(
    (o) => o.status === "Active" || o.status === "Paused" || o.status === "Delayed",
  );
  const ordersDueToday = orders.filter(
    (o) => o.dueDate === referenceDate && o.status !== "Completed",
  );
  const overdueOrders = orders.filter(
    (o) => o.dueDate < referenceDate && o.status !== "Completed",
  );
  const completedOrders = orders.filter((o) => o.status === "Completed");
  const pendingInspections = orders.filter(
    (o) => o.producedQty > o.acceptedQty + o.rejectedQty,
  );
  const openIssues = openIssuesRes.rows.map(mapIssueRow);
  const qualityAlerts = qualityAlertsRes.rows.map(mapInspectionRow);

  const statusOrder: OrderStatus[] = ["Active", "Pending", "Paused", "Delayed", "Completed"];
  const statusBreakdown = statusOrder.map((status) => ({
    status,
    count: orders.filter((o) => o.status === status).length,
  }));

  const attentionOrders = orders.filter(
    (o) =>
      o.status === "Delayed" ||
      o.status === "Paused" ||
      o.materialReadiness === "Shortage",
  );

  const upcomingDueOrders = orders
    .filter((o) => o.status !== "Completed")
    .slice(0, 5);

  const outputTrend: OutputTrendPoint[] = trendRes.rows.map((r) => ({
    dateLabel: r.date_label,
    plannedUnits: r.planned_units,
    actualUnits: r.actual_units,
  }));

  const alerts: ProductionAlert[] = [];

  const pendingSalesVerificationCount = pendingSalesOrdersRes.rows[0]?.cnt ?? 0;
  if (pendingSalesVerificationCount > 0) {
    alerts.push({
      id: "alt-so-verification",
      title: "Sales Orders Awaiting Production Verification",
      description: `${pendingSalesVerificationCount} confirmed Sales Order(s) from Sales & CRM require feasibility check and Production verification before order release.`,
      sourceModule: "Sales & CRM",
      severity: "warning",
      timestamp: "Pending Review",
      targetPath: "/orders?tab=verification",
    });
  }

  for (const ov of overdueOrders.slice(0, 2)) {
    const remaining = Math.max(0, ov.targetQty - ov.producedQty);
    alerts.push({
      id: `alt-ov-${ov.id}`,
      title: "Overdue Order Requires Attention",
      description: `${ov.orderNumber} (${ov.productName}) passed its ${ov.dueDate} due date with ${remaining} ${ov.uom} remaining.`,
      sourceModule: "Production",
      severity: "critical",
      timestamp: "Active",
      targetPath: `/orders/${ov.id}`,
    });
  }

  for (const sh of shortageMaterialsRes.rows) {
    alerts.push({
      id: `alt-scm-${sh.order_id}-${sh.material_name}`,
      title: "SCM Material Shortage Reported",
      description: `${sh.material_name} short by ${sh.shortage_qty} ${sh.uom} on ${sh.order_number}${sh.pending_request_ref ? ` (${sh.pending_request_ref})` : ""}.`,
      sourceModule: "SCM",
      severity: "critical",
      timestamp: "Active",
      targetPath: `/orders/${sh.order_id}`,
    });
  }

  const pendingReworkUnits = qualityAlerts.reduce((acc, q) => acc + q.reworkQty, 0);
  if (pendingReworkUnits > 0) {
    alerts.push({
      id: "alt-rework",
      title: "Pending Rework Verification",
      description: `${pendingReworkUnits} units across ${qualityAlerts.length} inspection record(s) await rework & reinspection.`,
      sourceModule: "Quality",
      severity: "warning",
      timestamp: "Active",
      targetPath: "/quality",
    });
  }

  for (const due of ordersDueToday.slice(0, 2)) {
    const remaining = Math.max(0, due.targetQty - due.producedQty);
    alerts.push({
      id: `alt-due-${due.id}`,
      title: "Sales Order Due Today",
      description: `${due.orderNumber} for ${due.customerName} (${due.salesOrderRef}) is due today with ${remaining} ${due.uom} remaining.`,
      sourceModule: "Sales & CRM",
      severity: "info",
      timestamp: "Today",
      targetPath: "/execution",
    });
  }

  return {
    isMockMode: false,
    referenceDate,
    kpis: {
      totalActiveOrders: activeOrders.length,
      ordersDueToday: ordersDueToday.length,
      overdueOrders: overdueOrders.length,
      completedOrders: completedOrders.length,
      todaysProductionOutput: todaysOutputRes.rows[0]?.total ?? 0,
      pendingQualityInspections: pendingInspections.length,
      openProductionIssues: openIssues.length,
    },
    statusBreakdown,
    outputTrend,
    activeOrders,
    attentionOrders,
    upcomingDueOrders,
    recentActivities: recentHistoryRes.rows.map(mapHistoryRow),
    qualityAlerts,
    openIssues,
    alerts,
  };
}
