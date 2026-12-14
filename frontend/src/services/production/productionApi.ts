import { apiClient, isApiConfigured } from '@/services/apiClient';
import type {
  DashboardSnapshot,
  DefectReasonMaster,
  DowntimeReasonMaster,
  FinishedGoodsHandover,
  InspectionStatus,
  IssueImpact,
  IssueStatus,
  MasterStatus,
  OperationMaster,
  OperationStatus,
  OrderHistoryEvent,
  OrderMaterialItem,
  OrderOperation,
  OrderPriority,
  OrderStatus,
  PendingHomeTask,
  ProductionIssue,
  ProductionOrder,
  QualityInspection,
  QualityParameterMaster,
  ReworkStatus,
  RoutingMaster,
  RoutingStep,
  SalesOrderBomFeasibilityLine,
  SalesOrderVerificationItem,
  SalesOrderVerificationLog,
  SalesOrderVerificationStatus,
  SalesOrderVerificationSummary,
  SharedProductReference,
  SharedSalesOrderReference,
  WorkCentreMaster,
} from '@/types';
import {
  computeOrderQuantitySnapshot,
  computeSequentialOperationSummaries,
} from '@/utils/productionQuantities';
import {
  INITIAL_ALERTS,
  INITIAL_DEFECT_REASONS,
  INITIAL_DOWNTIME_REASONS,
  INITIAL_HANDOVERS,
  INITIAL_HISTORY_EVENTS,
  INITIAL_OPERATION_MASTERS,
  INITIAL_ORDERS,
  INITIAL_ORDER_MATERIALS,
  INITIAL_ORDER_OPERATIONS,
  INITIAL_OUTPUT_TREND,
  INITIAL_PRODUCTION_ISSUES,
  INITIAL_QUALITY_INSPECTIONS,
  INITIAL_QUALITY_PARAMETERS,
  INITIAL_ROUTING_MASTERS,
  INITIAL_SALES_ORDER_VERIFICATION_LOGS,
  INITIAL_WORK_CENTRE_MASTERS,
  SHARED_BOM_MATERIALS,
  SHARED_ERP_PRODUCTS,
  SHARED_SALES_ORDERS,
} from './mockDataStore';

const USE_MOCK_STORE = !isApiConfigured();
const REFERENCE_TODAY = '2026-12-09';
const REPAIR_COMPLETED_PREFIX = '[Repair Completed] ';

// In-memory session state (fallback when VITE_API_BASE_URL is not configured)
let salesOrdersState: SharedSalesOrderReference[] =
  structuredClone(SHARED_SALES_ORDERS);
let salesOrderLogsState: SalesOrderVerificationLog[] = structuredClone(
  INITIAL_SALES_ORDER_VERIFICATION_LOGS,
);
let ordersState: ProductionOrder[] = structuredClone(INITIAL_ORDERS);
let materialsState: Record<string, OrderMaterialItem[]> = structuredClone(
  INITIAL_ORDER_MATERIALS,
);
let operationsState: OrderOperation[] = structuredClone(INITIAL_ORDER_OPERATIONS);
let historyState: OrderHistoryEvent[] = structuredClone(INITIAL_HISTORY_EVENTS);
let inspectionsState: QualityInspection[] = structuredClone(
  INITIAL_QUALITY_INSPECTIONS,
);
let issuesState: ProductionIssue[] = structuredClone(INITIAL_PRODUCTION_ISSUES);
let handoversState: FinishedGoodsHandover[] = structuredClone(INITIAL_HANDOVERS);

let operationMastersState: OperationMaster[] = structuredClone(
  INITIAL_OPERATION_MASTERS,
);
let workCentreMastersState: WorkCentreMaster[] = structuredClone(
  INITIAL_WORK_CENTRE_MASTERS,
);
let routingMastersState: RoutingMaster[] = structuredClone(
  INITIAL_ROUTING_MASTERS,
);
let qualityParametersState: QualityParameterMaster[] = structuredClone(
  INITIAL_QUALITY_PARAMETERS,
);
let defectReasonsState: DefectReasonMaster[] = structuredClone(
  INITIAL_DEFECT_REASONS,
);
let downtimeReasonsState: DowntimeReasonMaster[] = structuredClone(
  INITIAL_DOWNTIME_REASONS,
);

function simulateDelay(ms = 110): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function nextSequenceCode(prefix: string, count: number, pad = 4): string {
  return `${prefix}-${String(count).padStart(pad, '0')}`;
}

function nowTimestamp(): string {
  return new Date().toISOString();
}

function normalizeApiInspection(q: QualityInspection): QualityInspection {
  const isMarkerRepairCompleted =
    q.reworkStatus === 'In Rework' &&
    typeof q.reworkRemarks === 'string' &&
    q.reworkRemarks.startsWith(REPAIR_COMPLETED_PREFIX);

  return {
    ...q,
    reworkStatus: isMarkerRepairCompleted ? 'Repair Completed' : q.reworkStatus,
    reworkRemarks: isMarkerRepairCompleted
      ? q.reworkRemarks?.slice(REPAIR_COMPLETED_PREFIX.length)
      : q.reworkRemarks,
    originalRejectedQty: q.originalRejectedQty ?? q.rejectedQty,
    repairedQty:
      q.repairedQty ??
      (isMarkerRepairCompleted || q.reworkStatus === 'Reinspected - Accepted'
        ? q.reworkQty
        : 0),
    reworkHistory: q.reworkHistory ?? [],
  };
}

function buildPendingTasksAndHomeSummary(snapshot: {
  activeOrders: ProductionOrder[];
  attentionOrders: ProductionOrder[];
  upcomingDueOrders: ProductionOrder[];
  qualityAlerts: QualityInspection[];
  kpis: DashboardSnapshot['kpis'];
  alerts: DashboardSnapshot['alerts'];
}): {
  homeSummary: DashboardSnapshot['homeSummary'];
  pendingTasks: PendingHomeTask[];
} {
  const allVisibleOrders = Array.from(
    new Map(
      [
        ...snapshot.activeOrders,
        ...snapshot.attentionOrders,
        ...snapshot.upcomingDueOrders,
      ].map((o) => [o.id, o]),
    ).values(),
  );

  const productsReadyForStore = allVisibleOrders.reduce(
    (sum, o) => sum + Math.max(0, o.acceptedQty - o.handedOverQty),
    0,
  );

  const pendingTasks: PendingHomeTask[] = [];

  const soAlert = snapshot.alerts.find((a) => a.id === 'alt-so-verification');
  if (soAlert) {
    pendingTasks.push({
      id: 'task-so-verify',
      title: soAlert.title,
      subtitle: soAlert.description,
      actionLabel: 'Verify Sales Orders',
      targetPath: '/orders?tab=verification',
      category: 'attention',
    });
  }

  snapshot.activeOrders.slice(0, 2).forEach((o) => {
    const rem = Math.max(0, o.targetQty - o.producedQty);
    pendingTasks.push({
      id: `task-prod-${o.id}`,
      title: `Update production for Order ${o.orderNumber}`,
      subtitle: `${o.productName} — ${rem} ${o.uom} still to complete`,
      actionLabel: 'Update Production',
      targetPath: `/execution?orderId=${o.id}`,
      category: o.status === 'Delayed' ? 'attention' : 'production',
    });
  });

  snapshot.qualityAlerts.slice(0, 2).forEach((q) => {
    const isReadyCheck = q.reworkStatus === 'Repair Completed';
    pendingTasks.push({
      id: `task-rep-${q.id}`,
      title: isReadyCheck
        ? `Check repaired products again for Order ${q.orderNumber}`
        : `Review rework for Order ${q.orderNumber}`,
      subtitle: `${q.reworkQty} units (${q.defectCategory})`,
      actionLabel: isReadyCheck ? 'Check Again' : 'Quality Check',
      targetPath: `/quality?tab=${isReadyCheck ? 'check-again' : 'repair'}`,
      category: 'repair',
    });
  });

  if (productsReadyForStore > 0) {
    pendingTasks.push({
      id: 'task-store-ready',
      title: `Send ${productsReadyForStore} accepted products to Store`,
      subtitle: 'Good products passed Quality Check and ready for Store handover',
      actionLabel: 'Send to Store',
      targetPath: '/handover',
      category: 'store',
    });
  }

  return {
    homeSummary: {
      ongoingOrders: Math.max(snapshot.kpis.totalActiveOrders, allVisibleOrders.filter((o) => o.status !== 'Completed').length),
      ordersRequiringAttention: snapshot.attentionOrders.length,
      pendingQualityChecks:
        snapshot.kpis.pendingQualityInspections + snapshot.qualityAlerts.length,
      productsReadyForStore,
    },
    pendingTasks,
  };
}

function recalculateOrderAggregates(orderId: string): void {
  const order = ordersState.find((o) => o.id === orderId);
  if (!order) return;

  const ops = operationsState
    .filter((op) => op.orderId === orderId)
    .sort((a, b) => a.sequence - b.sequence);
  const orderInspections = inspectionsState.filter((q) => q.orderId === orderId);
  const orderHandovers = handoversState.filter((h) => h.orderId === orderId);

  const snapshot = computeOrderQuantitySnapshot(order, ops, orderInspections);
  order.producedQty = snapshot.fullyCompletedUnits;
  order.acceptedQty = Math.min(order.producedQty, snapshot.passedQualityCheck);
  order.rejectedQty = Math.min(
    Math.max(0, order.producedQty - order.acceptedQty),
    snapshot.failedQualityCheck,
  );
  order.reworkQty = snapshot.activeRepairUnits;
  order.handedOverQty = Math.min(
    order.acceptedQty,
    orderHandovers.reduce((sum, h) => sum + h.currentHandoverQty, 0),
  );

  const allCompleted =
    ops.length > 0 && ops.every((op) => op.status === 'Completed');
  const anyPaused = ops.some((op) => op.status === 'Paused');
  const anyInProgress = ops.some((op) => op.status === 'In Progress');

  if (allCompleted && order.producedQty >= order.targetQty) {
    order.status = 'Completed';
  } else if (order.dueDate < REFERENCE_TODAY) {
    order.status = 'Delayed';
  } else if (anyInProgress) {
    order.status = 'Active';
  } else if (anyPaused) {
    order.status = 'Paused';
  } else {
    order.status = 'Pending';
  }
}

ordersState.forEach((o) => recalculateOrderAggregates(o.id));

function computeMockBomLines(
  productCode: string,
  orderedQty: number,
): SalesOrderBomFeasibilityLine[] {
  const bom = SHARED_BOM_MATERIALS.filter((m) => m.productCode === productCode);
  return bom.map((b) => {
    const requiredQty = Math.max(1, Math.ceil(orderedQty * b.qtyPerUnit));
    const shortageQty = Math.max(0, requiredQty - b.availableInScm);
    return {
      materialCode: b.materialCode,
      materialName: b.materialName,
      uom: b.uom,
      requiredQty,
      availableInScm: b.availableInScm,
      shortageQty,
    };
  });
}

function buildMockSalesOrderItem(
  so: SharedSalesOrderReference,
): SalesOrderVerificationItem {
  const product = SHARED_ERP_PRODUCTS.find(
    (p) => p.productCode === so.productCode,
  );
  const bomLines = computeMockBomLines(so.productCode, so.orderedQty);
  const hasFullShortage = bomLines.some(
    (l) => l.shortageQty > 0 && l.availableInScm === 0,
  );
  const hasAnyShortage = bomLines.some((l) => l.shortageQty > 0);
  const materialFeasibility = hasFullShortage
    ? 'Shortage'
    : hasAnyShortage
      ? 'Partial'
      : 'Ready';

  const linkedOrders = ordersState.filter(
    (o) => o.salesOrderRef === so.salesOrderRef,
  );

  return {
    salesOrderRef: so.salesOrderRef,
    customerName: so.customerName,
    productCode: so.productCode,
    productName: product?.productName ?? so.productCode,
    uom: product?.uom ?? 'Units',
    approvedBomRef: product?.approvedBomRef ?? 'BOM-STD',
    bomRevision: product?.bomRevision ?? 'Rev A',
    specifications: product?.specifications ?? '',
    orderedQty: so.orderedQty,
    promisedDate: so.promisedDate,
    salesStatus: so.salesStatus ?? 'Confirmed',
    sourceModule: 'Sales & CRM',
    sentToProductionAt: so.verifiedAt ?? nowTimestamp(),
    verificationStatus: so.verificationStatus ?? 'Pending Verification',
    verifiedBy: so.verifiedBy,
    verifiedAt: so.verifiedAt,
    verificationRemarks: so.verificationRemarks,
    hasActiveProduct: Boolean(product),
    hasActiveRouting: routingMastersState.some(
      (r) => r.productCode === so.productCode && r.status === 'Active',
    ),
    materialFeasibility,
    allocatedProductionQty: linkedOrders.reduce((s, o) => s + o.targetQty, 0),
    linkedOrdersCount: linkedOrders.length,
  };
}

/* =========================== SHARED REFERENCES =========================== */

export async function getSharedReferences(): Promise<{
  products: SharedProductReference[];
  salesOrders: SharedSalesOrderReference[];
}> {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.get<{
      data: {
        products: SharedProductReference[];
        salesOrders: SharedSalesOrderReference[];
      };
    }>('/references');
    return res.data.data;
  }

  await simulateDelay(50);
  return {
    products: [...SHARED_ERP_PRODUCTS],
    salesOrders: [...salesOrdersState],
  };
}

/* ==================== SALES ORDER VERIFICATION (CRM -> PROD) =================== */

export async function fetchSalesOrdersForVerification(filters?: {
  search?: string;
  verificationStatus?: string;
}): Promise<SalesOrderVerificationItem[]> {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.get<{ data: SalesOrderVerificationItem[] }>(
      '/sales-orders',
      {
        params: {
          ...(filters?.search?.trim() ? { search: filters.search.trim() } : {}),
          ...(filters?.verificationStatus && filters.verificationStatus !== 'ALL'
            ? { verificationStatus: filters.verificationStatus }
            : {}),
        },
      },
    );
    return res.data.data;
  }

  await simulateDelay(90);
  const search = (filters?.search ?? '').trim().toLowerCase();
  return salesOrdersState
    .map(buildMockSalesOrderItem)
    .filter((item) => {
      if (
        filters?.verificationStatus &&
        filters.verificationStatus !== 'ALL' &&
        item.verificationStatus !== filters.verificationStatus
      ) {
        return false;
      }
      if (!search) return true;
      return (
        item.salesOrderRef.toLowerCase().includes(search) ||
        item.customerName.toLowerCase().includes(search) ||
        item.productCode.toLowerCase().includes(search) ||
        item.productName.toLowerCase().includes(search)
      );
    });
}

export async function fetchSalesOrderVerificationDetails(
  salesOrderRef: string,
): Promise<{
  salesOrder: SalesOrderVerificationItem;
  bomLines: SalesOrderBomFeasibilityLine[];
  linkedOrders: ProductionOrder[];
  history: SalesOrderVerificationLog[];
}> {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.get<{
      data: {
        salesOrder: SalesOrderVerificationItem;
        bomLines: SalesOrderBomFeasibilityLine[];
        linkedOrders: ProductionOrder[];
        history: SalesOrderVerificationLog[];
      };
    }>(`/sales-orders/${encodeURIComponent(salesOrderRef)}`);
    return res.data.data;
  }

  await simulateDelay(80);
  const so = salesOrdersState.find((s) => s.salesOrderRef === salesOrderRef);
  if (!so) {
    throw new Error(`Sales Order '${salesOrderRef}' was not found.`);
  }
  return {
    salesOrder: buildMockSalesOrderItem(so),
    bomLines: computeMockBomLines(so.productCode, so.orderedQty),
    linkedOrders: ordersState.filter((o) => o.salesOrderRef === salesOrderRef),
    history: salesOrderLogsState.filter(
      (l) => l.salesOrderRef === salesOrderRef,
    ),
  };
}

export async function verifySalesOrderDecision(params: {
  salesOrderRef: string;
  decision: Exclude<SalesOrderVerificationStatus, 'Pending Verification'>;
  remarks: string;
  verifiedBy?: string;
}): Promise<SalesOrderVerificationItem> {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.post<{ data: SalesOrderVerificationItem }>(
      `/sales-orders/${encodeURIComponent(params.salesOrderRef)}/verify`,
      {
        decision: params.decision,
        remarks: params.remarks,
      },
    );
    return res.data.data;
  }

  await simulateDelay(130);
  const so = salesOrdersState.find(
    (s) => s.salesOrderRef === params.salesOrderRef,
  );
  if (!so) {
    throw new Error(`Sales Order '${params.salesOrderRef}' was not found.`);
  }
  if (
    (params.decision === 'Clarification Requested' ||
      params.decision === 'Rejected') &&
    !params.remarks.trim()
  ) {
    throw new Error(
      `Verification remarks are required when marking as '${params.decision}'.`,
    );
  }

  const prev = so.verificationStatus ?? 'Pending Verification';
  const ts = nowTimestamp();
  const actorName = params.verifiedBy || 'Rohan Deshmukh';

  so.verificationStatus = params.decision;
  so.verifiedBy = actorName;
  so.verifiedAt = ts;
  so.verificationRemarks =
    params.remarks.trim() ||
    (params.decision === 'Verified'
      ? 'BOM, routing, and schedule verified by Production.'
      : '');

  salesOrderLogsState = [
    {
      id: `sov-log-${Date.now()}`,
      salesOrderRef: so.salesOrderRef,
      action: params.decision,
      previousStatus: prev,
      newStatus: params.decision,
      actorName,
      remarks: so.verificationRemarks || `Status updated to ${params.decision}.`,
      timestamp: ts,
    },
    ...salesOrderLogsState,
  ];

  return buildMockSalesOrderItem(so);
}

export async function submitInboundSalesOrder(payload: {
  salesOrderRef: string;
  customerName: string;
  productCode: string;
  orderedQty: number;
  promisedDate: string;
  remarks?: string;
}): Promise<SalesOrderVerificationItem> {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.post<{ data: SalesOrderVerificationItem }>(
      '/sales-orders/inbound',
      payload,
    );
    return res.data.data;
  }

  await simulateDelay(140);
  const ref = payload.salesOrderRef.trim().toUpperCase();
  const productCode = payload.productCode.trim().toUpperCase();
  const existing = salesOrdersState.find((s) => s.salesOrderRef === ref);
  if (existing) {
    existing.customerName = payload.customerName.trim();
    existing.productCode = productCode;
    existing.orderedQty = payload.orderedQty;
    existing.promisedDate = payload.promisedDate;
    existing.salesStatus = 'Confirmed';
    existing.verificationStatus = 'Pending Verification';
  } else {
    salesOrdersState = [
      {
        salesOrderRef: ref,
        customerName: payload.customerName.trim(),
        productCode,
        orderedQty: payload.orderedQty,
        promisedDate: payload.promisedDate,
        salesStatus: 'Confirmed',
        verificationStatus: 'Pending Verification',
      },
      ...salesOrdersState,
    ];
  }

  salesOrderLogsState = [
    {
      id: `sov-log-${Date.now()}`,
      salesOrderRef: ref,
      action: existing
        ? 'Re-submitted for Verification'
        : 'Received from Sales & CRM',
      newStatus: 'Pending Verification',
      actorName: 'Sales & CRM Sync',
      remarks:
        payload.remarks?.trim() ||
        'Confirmed Sales Order received from Sales & CRM for Production verification.',
      timestamp: nowTimestamp(),
    },
    ...salesOrderLogsState,
  ];

  const saved = salesOrdersState.find((s) => s.salesOrderRef === ref)!;
  return buildMockSalesOrderItem(saved);
}

/* =============================== DASHBOARD =============================== */

export async function fetchDashboardSnapshot(): Promise<DashboardSnapshot> {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.get<{ data: DashboardSnapshot }>(
      '/dashboard/snapshot',
    );
    const data = res.data.data;
    const normalizedAlerts = (data.qualityAlerts ?? []).map(
      normalizeApiInspection,
    );
    const adapted = buildPendingTasksAndHomeSummary({
      activeOrders: data.activeOrders ?? [],
      attentionOrders: data.attentionOrders ?? [],
      upcomingDueOrders: data.upcomingDueOrders ?? [],
      qualityAlerts: normalizedAlerts,
      kpis: data.kpis,
      alerts: data.alerts ?? [],
    });

    return {
      ...data,
      isMockMode: false,
      qualityAlerts: normalizedAlerts,
      homeSummary: data.homeSummary ?? adapted.homeSummary,
      pendingTasks: data.pendingTasks ?? adapted.pendingTasks,
    };
  }

  await simulateDelay(120);

  const activeOrders = ordersState.filter(
    (o) => o.status === 'Active' || o.status === 'Paused' || o.status === 'Delayed',
  );
  const ordersDueToday = ordersState.filter(
    (o) => o.dueDate === REFERENCE_TODAY && o.status !== 'Completed',
  );
  const overdueOrders = ordersState.filter(
    (o) => o.dueDate < REFERENCE_TODAY && o.status !== 'Completed',
  );
  const completedOrders = ordersState.filter((o) => o.status === 'Completed');
  const pendingInspections = ordersState.filter((o) => {
    const ops = operationsState.filter((op) => op.orderId === o.id);
    const qis = inspectionsState.filter((q) => q.orderId === o.id);
    return computeOrderQuantitySnapshot(o, ops, qis).awaitingFirstInspection > 0;
  });
  const openIssues = issuesState.filter((i) => i.status !== 'Resolved');

  const statusOrder: OrderStatus[] = [
    'Active',
    'Pending',
    'Paused',
    'Delayed',
    'Completed',
  ];
  const statusBreakdown = statusOrder.map((status) => ({
    status,
    count: ordersState.filter((o) => o.status === status).length,
  }));

  const attentionOrders = ordersState.filter(
    (o) =>
      o.status === 'Delayed' ||
      o.status === 'Paused' ||
      o.materialReadiness === 'Shortage',
  );

  const upcomingDueOrders = [...ordersState]
    .filter((o) => o.status !== 'Completed')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 5);

  const qualityAlerts = inspectionsState.filter(
    (q) =>
      q.status === 'Partial Hold' ||
      q.status === 'Rejected' ||
      q.reworkStatus === 'Pending Rework' ||
      q.reworkStatus === 'In Rework' ||
      q.reworkStatus === 'Repair Completed',
  );

  const pendingSalesOrdersCount = salesOrdersState.filter(
    (so) =>
      (so.verificationStatus === 'Pending Verification' ||
        so.verificationStatus === 'Clarification Requested') &&
      so.salesStatus !== 'Cancelled',
  ).length;

  const alerts =
    pendingSalesOrdersCount > 0
      ? [
          {
            id: 'alt-so-verification',
            title: 'Sales Orders Awaiting Production Verification',
            description: `${pendingSalesOrdersCount} confirmed Sales Order(s) from Sales & CRM require feasibility check before Production release.`,
            sourceModule: 'Sales & CRM' as const,
            severity: 'warning' as const,
            timestamp: 'Pending Review',
            targetPath: '/orders?tab=verification',
          },
          ...INITIAL_ALERTS,
        ]
      : INITIAL_ALERTS;

  const derived = buildPendingTasksAndHomeSummary({
    activeOrders,
    attentionOrders,
    upcomingDueOrders,
    qualityAlerts,
    kpis: {
      totalActiveOrders: activeOrders.length,
      ordersDueToday: ordersDueToday.length,
      overdueOrders: overdueOrders.length,
      completedOrders: completedOrders.length,
      todaysProductionOutput:
        INITIAL_OUTPUT_TREND[INITIAL_OUTPUT_TREND.length - 1]?.actualUnits ?? 0,
      pendingQualityInspections: pendingInspections.length,
      openProductionIssues: openIssues.length,
    },
    alerts,
  });

  return {
    isMockMode: USE_MOCK_STORE,
    referenceDate: REFERENCE_TODAY,
    kpis: {
      totalActiveOrders: activeOrders.length,
      ordersDueToday: ordersDueToday.length,
      overdueOrders: overdueOrders.length,
      completedOrders: completedOrders.length,
      todaysProductionOutput:
        INITIAL_OUTPUT_TREND[INITIAL_OUTPUT_TREND.length - 1]?.actualUnits ?? 0,
      pendingQualityInspections: pendingInspections.length,
      openProductionIssues: openIssues.length,
    },
    homeSummary: derived.homeSummary,
    pendingTasks: derived.pendingTasks,
    statusBreakdown,
    outputTrend: INITIAL_OUTPUT_TREND,
    activeOrders,
    attentionOrders,
    upcomingDueOrders,
    recentActivities: [...historyState].slice(0, 6),
    qualityAlerts,
    openIssues,
    alerts,
  };
}

/* =========================== PRODUCTION ORDERS =========================== */

export async function fetchProductionOrders(): Promise<ProductionOrder[]> {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.get<{ data: ProductionOrder[] }>('/orders', {
      params: { page: 1, pageSize: 100 },
    });
    return res.data.data;
  }

  await simulateDelay(100);
  return [...ordersState];
}

export async function fetchProductionOrderDetails(orderId: string): Promise<{
  order: ProductionOrder;
  materials: OrderMaterialItem[];
  operations: OrderOperation[];
  inspections: QualityInspection[];
  issues: ProductionIssue[];
  handovers: FinishedGoodsHandover[];
  history: OrderHistoryEvent[];
  salesOrderVerification?: SalesOrderVerificationSummary;
} | null> {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.get<{
      data: {
        order: ProductionOrder;
        materials: OrderMaterialItem[];
        operations: OrderOperation[];
        inspections: QualityInspection[];
        issues: ProductionIssue[];
        handovers: FinishedGoodsHandover[];
        history: OrderHistoryEvent[];
        salesOrderVerification?: SalesOrderVerificationSummary;
      };
    }>(`/orders/${encodeURIComponent(orderId)}`);
    return {
      ...res.data.data,
      inspections: res.data.data.inspections.map(normalizeApiInspection),
    };
  }

  await simulateDelay(100);
  const order = ordersState.find((o) => o.id === orderId);
  if (!order) return null;

  const so = salesOrdersState.find(
    (s) => s.salesOrderRef === order.salesOrderRef,
  );
  const salesOrderVerification: SalesOrderVerificationSummary | undefined = so
    ? {
        salesOrderRef: so.salesOrderRef,
        salesStatus: so.salesStatus ?? 'Confirmed',
        verificationStatus: so.verificationStatus ?? 'Pending Verification',
        verifiedBy: so.verifiedBy,
        verifiedAt: so.verifiedAt,
        verificationRemarks: so.verificationRemarks,
      }
    : undefined;

  return {
    order: { ...order },
    materials: [...(materialsState[orderId] ?? [])],
    operations: operationsState
      .filter((op) => op.orderId === orderId)
      .sort((a, b) => a.sequence - b.sequence),
    inspections: inspectionsState.filter((q) => q.orderId === orderId),
    issues: issuesState.filter((i) => i.orderId === orderId),
    handovers: handoversState.filter((h) => h.orderId === orderId),
    history: historyState.filter((h) => h.orderId === orderId),
    salesOrderVerification,
  };
}

export interface CreateManualOrderPayload {
  salesOrderRef: string;
  productCode: string;
  targetQty: number;
  startDate: string;
  dueDate: string;
  priority: OrderPriority;
  assignedSupervisor: string;
  notes?: string;
}

export async function createManualProductionOrder(
  payload: CreateManualOrderPayload,
  createdBy: string,
): Promise<ProductionOrder> {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.post<{ data: ProductionOrder }>(
      '/orders/manual',
      payload,
    );
    return res.data.data;
  }

  await simulateDelay(180);

  if (payload.targetQty <= 0 || !Number.isInteger(payload.targetQty)) {
    throw new Error('Target quantity must be a positive whole number.');
  }
  if (payload.dueDate < payload.startDate) {
    throw new Error('Due date cannot be earlier than start date.');
  }

  const product = SHARED_ERP_PRODUCTS.find(
    (p) => p.productCode === payload.productCode,
  );
  if (!product) {
    throw new Error('Selected product reference was not found.');
  }

  const salesOrder = salesOrdersState.find(
    (so) => so.salesOrderRef === payload.salesOrderRef,
  );
  if (!salesOrder) {
    throw new Error('Confirmed Sales Order was not found in Sales & CRM references.');
  }
  if (salesOrder.verificationStatus !== 'Verified') {
    throw new Error(
      `Sales Order '${salesOrder.salesOrderRef}' has status '${salesOrder.verificationStatus ?? 'Pending Verification'}' and must be Verified before releasing a production order.`,
    );
  }
  if (salesOrder.salesStatus === 'Confirmed') {
    salesOrder.salesStatus = 'In Production';
  }

  const id = `ord-${Date.now()}`;
  const orderNumber = nextSequenceCode('PO-2026', 101 + ordersState.length);

  const newOrder: ProductionOrder = {
    id,
    orderNumber,
    salesOrderRef: payload.salesOrderRef,
    customerName: salesOrder.customerName,
    productCode: product.productCode,
    productName: product.productName,
    uom: product.uom,
    approvedBomRef: product.approvedBomRef,
    bomRevision: product.bomRevision,
    specifications: product.specifications,
    origin: 'Manual',
    targetQty: payload.targetQty,
    producedQty: 0,
    acceptedQty: 0,
    rejectedQty: 0,
    reworkQty: 0,
    handedOverQty: 0,
    startDate: payload.startDate,
    dueDate: payload.dueDate,
    priority: payload.priority,
    status: 'Pending',
    materialReadiness: 'Partial',
    assignedSupervisor: payload.assignedSupervisor,
    notes:
      payload.notes?.trim() ||
      'Manually released via Production controlled fallback workflow (pre-Planning).',
  };

  ordersState = [newOrder, ...ordersState];

  const matchingRouting = routingMastersState.find(
    (r) => r.productCode === product.productCode && r.status === 'Active',
  );

  const defaultSteps: RoutingStep[] = matchingRouting?.steps.length
    ? matchingRouting.steps
    : [
        {
          sequence: 10,
          operationCode: 'OP-MCH',
          operationName: 'CNC Machining',
          workCentreCode: 'WC-CNC-02',
          workCentreName: 'CNC Machining Cell 2',
        },
      ];

  const createdOps: OrderOperation[] = defaultSteps.map((step, idx) => ({
    id: `op-${Date.now()}-${idx}`,
    orderId: id,
    sequence: step.sequence,
    operationCode: step.operationCode,
    operationName: step.operationName,
    workCentreCode: step.workCentreCode,
    workCentreName: step.workCentreName,
    targetQty: payload.targetQty,
    producedQty: 0,
    status: 'Not Started',
    lastUpdatedAt: nowTimestamp(),
    lastUpdatedBy: createdBy,
  }));

  operationsState = [...operationsState, ...createdOps];

  materialsState[id] = [
    {
      id: `mat-${Date.now()}`,
      materialCode: 'RM-GEN-01',
      materialName: `Primary Material Kit (${product.approvedBomRef})`,
      uom: 'Sets',
      requiredQty: payload.targetQty,
      availableInScm: payload.targetQty,
      reservedQty: 0,
      issuedQty: 0,
      shortageQty: 0,
      pendingRequestRef: `SCM-REQ-${105 + ordersState.length}`,
    },
  ];

  historyState = [
    {
      id: `hist-${Date.now()}`,
      orderId: id,
      orderNumber,
      action: 'Manual Order Created & Released',
      previousStatus: 'Draft',
      newStatus: 'Pending',
      updatedBy: createdBy,
      timestamp: nowTimestamp(),
      remarks: newOrder.notes ?? 'Manual order released.',
    },
    ...historyState,
  ];

  return newOrder;
}

export async function submitMaterialRequestToScm(
  orderId: string,
  materialId: string,
  requestedQty: number,
  requestedBy: string,
): Promise<OrderMaterialItem> {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.post<{ data: OrderMaterialItem }>(
      `/orders/${encodeURIComponent(orderId)}/materials/${encodeURIComponent(materialId)}/requests`,
      { requestedQty },
    );
    return res.data.data;
  }

  await simulateDelay(150);
  if (requestedQty <= 0) {
    throw new Error('Requested quantity must be greater than zero.');
  }

  const order = ordersState.find((o) => o.id === orderId);
  const items = materialsState[orderId] ?? [];
  const item = items.find((m) => m.id === materialId);
  if (!order || !item) {
    throw new Error('Material line not found for this Production Order.');
  }

  const ref = `SCM-REQ-${Math.floor(110 + Math.random() * 80)}`;
  item.pendingRequestRef = ref;

  historyState = [
    {
      id: `hist-${Date.now()}`,
      orderId,
      orderNumber: order.orderNumber,
      action: 'SCM Material Request Submitted',
      updatedBy: requestedBy,
      timestamp: nowTimestamp(),
      remarks: `Submitted request ${ref} for ${requestedQty} ${item.uom} of ${item.materialName}. SCM remains inventory owner.`,
    },
    ...historyState,
  ];

  return { ...item };
}

/* ========================= PRODUCTION EXECUTION ========================== */

export async function fetchExecutionWorkspaceData() {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.get<{
      data: {
        orders: ProductionOrder[];
        operations: OrderOperation[];
        history: OrderHistoryEvent[];
        downtimeReasons: DowntimeReasonMaster[];
      };
    }>('/execution/workspace');
    return res.data.data;
  }

  await simulateDelay(100);
  return {
    orders: [...ordersState],
    operations: [...operationsState],
    history: [...historyState],
    downtimeReasons: downtimeReasonsState.filter((d) => d.status === 'Active'),
  };
}

export async function transitionOperationStatus(params: {
  operationId: string;
  action: 'START' | 'PAUSE' | 'RESUME' | 'COMPLETE';
  reason?: string;
  remarks: string;
  updatedBy: string;
}): Promise<OrderOperation> {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.post<{ data: OrderOperation }>(
      `/execution/operations/${encodeURIComponent(params.operationId)}/transition`,
      {
        action: params.action,
        reason: params.reason,
        remarks: params.remarks,
      },
    );
    return res.data.data;
  }

  await simulateDelay(150);

  const op = operationsState.find((item) => item.id === params.operationId);
  if (!op) throw new Error('Selected operation could not be found.');

  const order = ordersState.find((o) => o.id === op.orderId);
  if (!order) throw new Error('Parent production order could not be found.');

  const orderOps = operationsState
    .filter((o) => o.orderId === order.id)
    .sort((a, b) => a.sequence - b.sequence);
  const opSummaries = computeSequentialOperationSummaries(
    order.targetQty,
    orderOps,
  );
  const currentSummary = opSummaries.find((s) => s.operation.id === op.id);

  const prevStatus = op.status;
  let nextStatus: OperationStatus = prevStatus;
  let actionLabel = '';

  if (params.action === 'START') {
    if (prevStatus !== 'Not Started') {
      throw new Error('Only steps not yet started can be started.');
    }
    nextStatus = 'In Progress';
    actionLabel = 'Work Started';
  } else if (params.action === 'PAUSE') {
    if (prevStatus !== 'In Progress') {
      throw new Error('Only in-progress work can be paused.');
    }
    if (!params.reason?.trim() || !params.remarks.trim()) {
      throw new Error('Please choose a reason and enter brief notes to pause work.');
    }
    nextStatus = 'Paused';
    op.pauseReason = params.reason;
    actionLabel = `Work Paused (${params.reason})`;
  } else if (params.action === 'RESUME') {
    if (prevStatus !== 'Paused') {
      throw new Error('Only paused work can be resumed.');
    }
    nextStatus = 'In Progress';
    op.pauseReason = undefined;
    actionLabel = 'Work Resumed';
  } else if (params.action === 'COMPLETE') {
    if (prevStatus !== 'In Progress' && prevStatus !== 'Paused') {
      throw new Error('Only in-progress or paused steps can be completed.');
    }
    if ((currentSummary?.eligibleInputQty ?? 0) < order.targetQty) {
      throw new Error(
        `Complete earlier steps up to ${order.targetQty} units before finishing this step.`,
      );
    }
    if (op.producedQty < order.targetQty) {
      throw new Error(
        `Step units (${op.producedQty}) have not reached ${order.targetQty} ${order.uom} yet.`,
      );
    }
    nextStatus = 'Completed';
    op.pauseReason = undefined;
    actionLabel = 'Step Finished';
  }

  op.status = nextStatus;
  op.lastUpdatedAt = nowTimestamp();
  op.lastUpdatedBy = params.updatedBy;

  recalculateOrderAggregates(order.id);

  historyState = [
    {
      id: `hist-${Date.now()}`,
      orderId: order.id,
      orderNumber: order.orderNumber,
      operationCode: op.operationCode,
      operationName: op.operationName,
      action: actionLabel,
      previousStatus: prevStatus,
      newStatus: nextStatus,
      updatedBy: params.updatedBy,
      timestamp: op.lastUpdatedAt,
      remarks: params.remarks.trim() || `${actionLabel} on ${op.operationName}.`,
    },
    ...historyState,
  ];

  return { ...op };
}

export async function recordOperationOutput(params: {
  operationId: string;
  outputQty: number;
  workerName?: string;
  remarks: string;
  timestamp: string;
  updatedBy: string;
}): Promise<OrderOperation> {
  if (!USE_MOCK_STORE) {
    const workerSuffix = params.workerName?.trim()
      ? ` (Worker: ${params.workerName.trim()})`
      : '';
    const res = await apiClient.post<{ data: OrderOperation }>(
      `/execution/operations/${encodeURIComponent(params.operationId)}/output`,
      {
        outputQty: params.outputQty,
        remarks: `${params.remarks.trim()}${workerSuffix}`.trim(),
        timestamp: params.timestamp,
      },
    );
    return res.data.data;
  }

  await simulateDelay(160);

  const op = operationsState.find((item) => item.id === params.operationId);
  if (!op) throw new Error('Operation not found.');
  if (op.status !== 'In Progress') {
    throw new Error('Work must be started ("In Progress") before saving units made.');
  }
  if (!Number.isInteger(params.outputQty) || params.outputQty <= 0) {
    throw new Error('Units made must be a positive whole number.');
  }

  const order = ordersState.find((o) => o.id === op.orderId);
  if (!order) throw new Error('Parent production order not found.');

  const orderOps = operationsState
    .filter((item) => item.orderId === order.id)
    .sort((a, b) => a.sequence - b.sequence);
  const opSummaries = computeSequentialOperationSummaries(
    order.targetQty,
    orderOps,
  );
  const summary = opSummaries.find((s) => s.operation.id === op.id);
  const remainingInStep =
    summary?.remainingInStep ?? Math.max(0, op.targetQty - op.producedQty);

  if (params.outputQty > remainingInStep) {
    throw new Error(
      `Units entered (${params.outputQty}) cannot exceed units left in this step (${remainingInStep}).`,
    );
  }

  op.producedQty += params.outputQty;
  op.lastUpdatedAt = params.timestamp || nowTimestamp();
  op.lastUpdatedBy = params.workerName?.trim() || params.updatedBy;

  recalculateOrderAggregates(order.id);

  const workerSuffix = params.workerName?.trim()
    ? ` (Worker: ${params.workerName.trim()})`
    : '';

  historyState = [
    {
      id: `hist-${Date.now()}`,
      orderId: order.id,
      orderNumber: order.orderNumber,
      operationCode: op.operationCode,
      operationName: op.operationName,
      action: 'Units Made Recorded',
      previousStatus: op.status,
      newStatus: op.status,
      quantityUpdated: params.outputQty,
      updatedBy: params.updatedBy,
      timestamp: op.lastUpdatedAt,
      remarks:
        (params.remarks.trim() ||
          `Recorded +${params.outputQty} units made (Total: ${op.producedQty}/${op.targetQty}).`) +
        workerSuffix,
    },
    ...historyState,
  ];

  return { ...op };
}

export async function finishProductionOrder(
  orderId: string,
  finishedBy: string,
): Promise<ProductionOrder> {
  if (!USE_MOCK_STORE) {
    const details = await fetchProductionOrderDetails(orderId);
    if (!details) throw new Error('Production Order not found.');
    const { order, operations } = details;
    if (order.status === 'Completed') {
      throw new Error('Production is already finished for this order.');
    }
    const sortedOps = [...operations].sort((a, b) => a.sequence - b.sequence);
    const unfinished = sortedOps.filter((op) => op.producedQty < order.targetQty);
    if (order.producedQty < order.targetQty || unfinished.length > 0) {
      throw new Error(
        `Cannot finish production yet: ${Math.max(0, order.targetQty - order.producedQty)} ${order.uom} still remaining to complete all steps.`,
      );
    }

    for (const op of sortedOps) {
      if (op.status !== 'Completed') {
        if (op.status === 'Paused') {
          await transitionOperationStatus({
            operationId: op.id,
            action: 'RESUME',
            remarks: 'Resuming to finalize order completion.',
            updatedBy: finishedBy,
          });
        }
        await transitionOperationStatus({
          operationId: op.id,
          action: 'COMPLETE',
          remarks: `Finished production (${order.producedQty}/${order.targetQty} ${order.uom}).`,
          updatedBy: finishedBy,
        });
      }
    }

    const updated = await fetchProductionOrderDetails(orderId);
    return updated?.order ?? order;
  }

  await simulateDelay(160);
  const order = ordersState.find((o) => o.id === orderId);
  if (!order) throw new Error('Production Order not found.');
  if (order.status === 'Completed') {
    throw new Error('Production is already finished for this order.');
  }
  const orderOps = operationsState
    .filter((o) => o.orderId === orderId)
    .sort((a, b) => a.sequence - b.sequence);
  const anyUnfinishedOp = orderOps.some(
    (op) => op.producedQty < order.targetQty,
  );
  if (order.producedQty < order.targetQty || anyUnfinishedOp) {
    throw new Error(
      `Cannot finish production yet: ${order.targetQty - order.producedQty} ${order.uom} still remaining to complete all steps.`,
    );
  }

  operationsState = operationsState.map((op) =>
    op.orderId === orderId
      ? {
          ...op,
          status: 'Completed',
          lastUpdatedAt: nowTimestamp(),
          lastUpdatedBy: finishedBy,
        }
      : op,
  );

  const prevStatus = order.status;
  recalculateOrderAggregates(order.id);

  historyState = [
    {
      id: `hist-${Date.now()}`,
      orderId: order.id,
      orderNumber: order.orderNumber,
      action: 'Production Finished',
      previousStatus: prevStatus,
      newStatus: 'Completed',
      updatedBy: finishedBy,
      timestamp: nowTimestamp(),
      remarks: `Production marked finished (${order.producedQty}/${order.targetQty} ${order.uom}).`,
    },
    ...historyState,
  ];

  return { ...order };
}

/* =========================== QUALITY & REWORK ============================ */

export async function fetchQualityWorkspaceData() {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.get<{
      data: {
        inspections: QualityInspection[];
        orders: ProductionOrder[];
        operations: OrderOperation[];
        qualityParameters: QualityParameterMaster[];
        defectReasons: DefectReasonMaster[];
      };
    }>('/quality/workspace');
    return {
      ...res.data.data,
      inspections: res.data.data.inspections.map(normalizeApiInspection),
    };
  }

  await simulateDelay(100);
  return {
    inspections: [...inspectionsState],
    orders: [...ordersState],
    operations: [...operationsState],
    qualityParameters: qualityParametersState.filter((p) => p.status === 'Active'),
    defectReasons: defectReasonsState.filter((d) => d.status === 'Active'),
  };
}

export async function createQualityInspection(params: {
  orderId: string;
  operationCode: string;
  parameterSummary: string;
  inspectedQty: number;
  acceptedQty: number;
  rejectedQty: number;
  reworkQty: number;
  defectCategory: string;
  remarks: string;
  inspector: string;
  inspectionDate: string;
}): Promise<QualityInspection> {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.post<{ data: QualityInspection }>(
      '/quality/inspections',
      {
        orderId: params.orderId,
        operationCode: params.operationCode,
        parameterSummary: params.parameterSummary,
        inspectedQty: params.inspectedQty,
        acceptedQty: params.acceptedQty,
        rejectedQty: params.rejectedQty,
        reworkQty: params.reworkQty,
        defectCategory: params.defectCategory,
        remarks: params.remarks,
        inspectionDate: params.inspectionDate,
      },
    );
    return normalizeApiInspection(res.data.data);
  }

  await simulateDelay(160);

  if (params.inspectedQty <= 0 || !Number.isInteger(params.inspectedQty)) {
    throw new Error('Inspection quantity must be a positive whole number.');
  }
  if (params.acceptedQty < 0 || params.rejectedQty < 0 || params.reworkQty < 0) {
    throw new Error('Accepted, rejected, and rework quantities cannot be negative.');
  }
  if (params.acceptedQty + params.rejectedQty !== params.inspectedQty) {
    throw new Error(
      'Units Checked must equal Passed Quality Check + Failed Quality Check.',
    );
  }
  if (params.reworkQty > params.rejectedQty) {
    throw new Error('Units to repair cannot exceed Failed Quality Check quantity.');
  }
  if (params.rejectedQty > 0 && !params.defectCategory.trim()) {
    throw new Error('Please select a Defect Reason when units fail Quality Check.');
  }
  if (!params.remarks.trim()) {
    throw new Error('Please enter inspection notes.');
  }

  const order = ordersState.find((o) => o.id === params.orderId);
  if (!order) throw new Error('Selected Production Order was not found.');

  const orderOps = operationsState.filter((o) => o.orderId === order.id);
  const existingInspections = inspectionsState.filter(
    (q) => q.orderId === order.id,
  );
  const orderSnap = computeOrderQuantitySnapshot(
    order,
    orderOps,
    existingInspections,
  );

  if (params.inspectedQty > orderSnap.awaitingFirstInspection) {
    throw new Error(
      `Units Checked (${params.inspectedQty}) cannot exceed units awaiting Quality Check (${orderSnap.awaitingFirstInspection}).`,
    );
  }

  const op = orderOps.find((o) => o.operationCode === params.operationCode);

  const status: InspectionStatus =
    params.rejectedQty === 0
      ? 'Passed'
      : params.acceptedQty > 0
        ? 'Partial Hold'
        : 'Rejected';

  const reworkStatus: ReworkStatus =
    params.reworkQty > 0 ? 'Pending Rework' : 'None';

  const inspectionNumber = nextSequenceCode(
    'QC-2026',
    101 + inspectionsState.length,
  );

  const ts = nowTimestamp();
  const record: QualityInspection = {
    id: `qi-${Date.now()}`,
    inspectionNumber,
    orderId: order.id,
    orderNumber: order.orderNumber,
    productCode: order.productCode,
    productName: order.productName,
    operationCode: params.operationCode,
    operationName: op?.operationName ?? params.operationCode,
    parameterSummary: params.parameterSummary.trim() || 'Quality Check',
    inspectedQty: params.inspectedQty,
    acceptedQty: params.acceptedQty,
    rejectedQty: params.rejectedQty,
    originalRejectedQty: params.rejectedQty,
    reworkQty: params.reworkQty,
    repairedQty: 0,
    defectCategory: params.rejectedQty > 0 ? params.defectCategory : 'None',
    remarks: params.remarks.trim(),
    inspector: params.inspector,
    inspectionDate: params.inspectionDate,
    status,
    reworkStatus,
    reworkHistory:
      params.reworkQty > 0
        ? [
            {
              id: `rh-${Date.now()}`,
              action: 'Marked for Repair',
              statusAfter: 'Pending Rework',
              notes: `${params.reworkQty} failed units sent for repair.`,
              performedBy: params.inspector,
              timestamp: ts,
            },
          ]
        : [],
  };

  inspectionsState = [record, ...inspectionsState];
  recalculateOrderAggregates(order.id);

  historyState = [
    {
      id: `hist-${Date.now()}`,
      orderId: order.id,
      orderNumber: order.orderNumber,
      operationCode: params.operationCode,
      operationName: record.operationName,
      action: `Quality Check (${inspectionNumber})`,
      newStatus: status,
      quantityUpdated: params.inspectedQty,
      updatedBy: params.inspector,
      timestamp: ts,
      remarks: `${params.acceptedQty} passed, ${params.rejectedQty} failed (${params.reworkQty} marked for repair).`,
    },
    ...historyState,
  ];

  return record;
}

export async function updateReworkAndReinspect(params: {
  inspectionId: string;
  reworkStatus: ReworkStatus;
  reworkRemarks: string;
  reinspectedBy: string;
}): Promise<QualityInspection> {
  if (!USE_MOCK_STORE) {
    const apiStatus =
      params.reworkStatus === 'Repair Completed'
        ? 'In Rework'
        : params.reworkStatus;
    const apiRemarks =
      params.reworkStatus === 'Repair Completed'
        ? `${REPAIR_COMPLETED_PREFIX}${params.reworkRemarks.trim()}`
        : params.reworkRemarks;

    const res = await apiClient.patch<{ data: QualityInspection }>(
      `/quality/inspections/${encodeURIComponent(params.inspectionId)}/rework`,
      {
        reworkStatus: apiStatus,
        reworkRemarks: apiRemarks,
      },
    );
    return normalizeApiInspection(res.data.data);
  }

  await simulateDelay(150);

  const inspection = inspectionsState.find((q) => q.id === params.inspectionId);
  if (!inspection) throw new Error('Inspection record not found.');
  if (!params.reworkRemarks.trim()) {
    throw new Error('Please enter repair or inspection notes.');
  }

  if (
    (params.reworkStatus === 'Reinspected - Accepted' ||
      params.reworkStatus === 'Reinspected - Scrapped') &&
    inspection.reworkStatus !== 'Repair Completed'
  ) {
    throw new Error(
      'Repair must be marked completed before recording the Check Again result.',
    );
  }

  const order = ordersState.find((o) => o.id === inspection.orderId);
  const ts = nowTimestamp();

  inspection.reworkStatus = params.reworkStatus;
  inspection.reworkRemarks = params.reworkRemarks.trim();

  let actionLabel = `Repair Status Updated (${params.reworkStatus})`;

  if (params.reworkStatus === 'Repair Completed') {
    inspection.repairedBy = params.reinspectedBy;
    inspection.repairCompletedAt = ts;
    inspection.repairedQty = inspection.reworkQty;
    actionLabel = 'Repair Completed (Awaiting Check Again)';
  } else if (
    params.reworkStatus === 'Reinspected - Accepted' ||
    params.reworkStatus === 'Reinspected - Scrapped'
  ) {
    inspection.reinspectedBy = params.reinspectedBy;
    inspection.reinspectionDate = REFERENCE_TODAY;
    inspection.status = 'Reinspected';
    actionLabel =
      params.reworkStatus === 'Reinspected - Accepted'
        ? 'Check Again Passed (Accepted)'
        : 'Check Again Failed (Scrapped)';

    if (params.reworkStatus === 'Reinspected - Accepted') {
      inspection.acceptedQty += inspection.reworkQty;
      inspection.rejectedQty = Math.max(
        0,
        inspection.rejectedQty - inspection.reworkQty,
      );
    }
  } else if (params.reworkStatus === 'In Rework') {
    actionLabel = 'Repair Started';
  }

  inspection.reworkHistory = [
    ...(inspection.reworkHistory ?? []),
    {
      id: `rh-${Date.now()}`,
      action: actionLabel,
      statusAfter: params.reworkStatus,
      notes: params.reworkRemarks.trim(),
      performedBy: params.reinspectedBy,
      timestamp: ts,
    },
  ];

  if (order) {
    recalculateOrderAggregates(order.id);
    historyState = [
      {
        id: `hist-${Date.now()}`,
        orderId: order.id,
        orderNumber: order.orderNumber,
        operationCode: inspection.operationCode,
        operationName: inspection.operationName,
        action: `${actionLabel} (${inspection.inspectionNumber})`,
        newStatus: params.reworkStatus,
        quantityUpdated: inspection.reworkQty,
        updatedBy: params.reinspectedBy,
        timestamp: ts,
        remarks: params.reworkRemarks.trim(),
      },
      ...historyState,
    ];
  }

  return { ...inspection };
}

/* =========================== PRODUCTION ISSUES =========================== */

export async function fetchProductionIssues(): Promise<{
  issues: ProductionIssue[];
  orders: ProductionOrder[];
  operations: OrderOperation[];
  downtimeReasons: DowntimeReasonMaster[];
}> {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.get<{
      data: {
        issues: ProductionIssue[];
        orders: ProductionOrder[];
        operations: OrderOperation[];
        downtimeReasons: DowntimeReasonMaster[];
      };
    }>('/issues/workspace');
    return res.data.data;
  }

  await simulateDelay(100);
  return {
    issues: [...issuesState],
    orders: [...ordersState],
    operations: [...operationsState],
    downtimeReasons: downtimeReasonsState.filter((d) => d.status === 'Active'),
  };
}

export async function createProductionIssue(params: {
  orderId: string;
  operationCode: string;
  category: string;
  downtimeReason: string;
  description: string;
  impact: IssueImpact;
  assignedOwner: string;
  reportedBy: string;
}): Promise<ProductionIssue> {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.post<{ data: ProductionIssue }>('/issues', {
      orderId: params.orderId,
      operationCode: params.operationCode,
      category: params.category,
      downtimeReason: params.downtimeReason,
      description: params.description,
      impact: params.impact,
      assignedOwner: params.assignedOwner,
    });
    return res.data.data;
  }

  await simulateDelay(150);

  if (!params.description.trim()) {
    throw new Error('Issue description is required.');
  }

  const order = ordersState.find((o) => o.id === params.orderId);
  if (!order) throw new Error('Production Order not found.');

  const op = operationsState.find(
    (o) => o.orderId === order.id && o.operationCode === params.operationCode,
  );

  const issueNumber = nextSequenceCode('ISS-2026', 101 + issuesState.length);

  const issue: ProductionIssue = {
    id: `iss-${Date.now()}`,
    issueNumber,
    orderId: order.id,
    orderNumber: order.orderNumber,
    productCode: order.productCode,
    productName: order.productName,
    operationCode: params.operationCode,
    operationName: op?.operationName ?? params.operationCode,
    workCentreName: op?.workCentreName ?? 'Shop Floor General',
    category: params.category,
    downtimeReason: params.downtimeReason,
    description: params.description.trim(),
    reportedBy: params.reportedBy,
    reportedAt: nowTimestamp(),
    impact: params.impact,
    assignedOwner: params.assignedOwner.trim() || 'Production Supervisor',
    status: 'Open',
  };

  issuesState = [issue, ...issuesState];

  historyState = [
    {
      id: `hist-${Date.now()}`,
      orderId: order.id,
      orderNumber: order.orderNumber,
      operationCode: params.operationCode,
      operationName: issue.operationName,
      action: `Issue Reported (${issueNumber})`,
      newStatus: 'Open',
      updatedBy: params.reportedBy,
      timestamp: issue.reportedAt,
      remarks: `${params.category} [${params.impact}] — ${params.description.trim()}`,
    },
    ...historyState,
  ];

  return issue;
}

export async function updateProductionIssueStatus(params: {
  issueId: string;
  status: IssueStatus;
  resolutionRemarks?: string;
  updatedBy: string;
}): Promise<ProductionIssue> {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.patch<{ data: ProductionIssue }>(
      `/issues/${encodeURIComponent(params.issueId)}/status`,
      {
        status: params.status,
        resolutionRemarks: params.resolutionRemarks,
      },
    );
    return res.data.data;
  }

  await simulateDelay(140);

  const issue = issuesState.find((i) => i.id === params.issueId);
  if (!issue) throw new Error('Production issue not found.');

  if (params.status === 'Resolved' && !params.resolutionRemarks?.trim()) {
    throw new Error('Resolution remarks are required to resolve an issue.');
  }

  const prevStatus = issue.status;
  issue.status = params.status;
  if (params.resolutionRemarks?.trim()) {
    issue.resolutionRemarks = params.resolutionRemarks.trim();
  }
  if (params.status === 'Resolved') {
    issue.resolvedAt = nowTimestamp();
  }

  historyState = [
    {
      id: `hist-${Date.now()}`,
      orderId: issue.orderId,
      orderNumber: issue.orderNumber,
      operationCode: issue.operationCode,
      operationName: issue.operationName,
      action: `Issue Status Updated (${issue.issueNumber})`,
      previousStatus: prevStatus,
      newStatus: params.status,
      updatedBy: params.updatedBy,
      timestamp: nowTimestamp(),
      remarks:
        params.resolutionRemarks?.trim() ||
        `Issue ${issue.issueNumber} moved to ${params.status}.`,
    },
    ...historyState,
  ];

  return { ...issue };
}

/* ======================== FINISHED GOODS HANDOVER ======================== */

export async function fetchHandoverWorkspaceData() {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.get<{
      data: {
        handovers: FinishedGoodsHandover[];
        orders: ProductionOrder[];
      };
    }>('/handover/workspace');
    return res.data.data;
  }

  await simulateDelay(100);
  return {
    handovers: [...handoversState],
    orders: [...ordersState],
  };
}

export async function submitFinishedGoodsHandover(params: {
  orderId: string;
  handoverQty: number;
  remarks: string;
  submittedBy: string;
}): Promise<FinishedGoodsHandover> {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.post<{ data: FinishedGoodsHandover }>(
      '/handover',
      {
        orderId: params.orderId,
        handoverQty: params.handoverQty,
        remarks: params.remarks,
      },
    );
    return res.data.data;
  }

  await simulateDelay(170);

  if (!Number.isInteger(params.handoverQty) || params.handoverQty <= 0) {
    throw new Error('Quantity to hand over must be a positive whole number.');
  }

  const order = ordersState.find((o) => o.id === params.orderId);
  if (!order) throw new Error('Production Order not found.');

  const availableToHandOver = Math.max(
    0,
    order.acceptedQty - order.handedOverQty,
  );
  if (params.handoverQty > availableToHandOver) {
    throw new Error(
      `Quantity to send (${params.handoverQty}) cannot exceed Passed Quality Check units available (${availableToHandOver}).`,
    );
  }

  const handoverRef = nextSequenceCode('FGH-2026', 101 + handoversState.length);

  const record: FinishedGoodsHandover = {
    id: `ho-${Date.now()}`,
    handoverRef,
    orderId: order.id,
    orderNumber: order.orderNumber,
    productCode: order.productCode,
    productName: order.productName,
    uom: order.uom,
    acceptedQty: order.acceptedQty,
    previouslyHandedOverQty: order.handedOverQty,
    currentHandoverQty: params.handoverQty,
    handoverDate: REFERENCE_TODAY,
    submittedBy: params.submittedBy,
    scmReceiptStatus: 'Pending SCM Receipt',
    remarks:
      params.remarks.trim() ||
      'Submitted passed finished goods to Store (SCM) for stock receipt.',
  };

  handoversState = [record, ...handoversState];
  recalculateOrderAggregates(order.id);

  historyState = [
    {
      id: `hist-${Date.now()}`,
      orderId: order.id,
      orderNumber: order.orderNumber,
      action: `Finished Goods Handover (${handoverRef})`,
      quantityUpdated: params.handoverQty,
      updatedBy: params.submittedBy,
      timestamp: nowTimestamp(),
      remarks: `Submitted ${params.handoverQty} ${order.uom} to SCM (Pending SCM Receipt).`,
    },
    ...historyState,
  ];

  return record;
}

/* ========================== PRODUCTION MASTERS =========================== */

export async function fetchAllProductionMasters() {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.get<{
      data: {
        operations: OperationMaster[];
        workCentres: WorkCentreMaster[];
        routings: RoutingMaster[];
        qualityParameters: QualityParameterMaster[];
        defectReasons: DefectReasonMaster[];
        downtimeReasons: DowntimeReasonMaster[];
        sharedProducts: SharedProductReference[];
      };
    }>('/masters');
    return res.data.data;
  }

  await simulateDelay(90);
  return {
    operations: [...operationMastersState],
    workCentres: [...workCentreMastersState],
    routings: [...routingMastersState],
    qualityParameters: [...qualityParametersState],
    defectReasons: [...defectReasonsState],
    downtimeReasons: [...downtimeReasonsState],
    sharedProducts: SHARED_ERP_PRODUCTS,
  };
}

async function saveMasterApi<T extends { id: string }>(
  endpoint: string,
  id: string | undefined,
  body: unknown,
): Promise<T> {
  const res = id
    ? await apiClient.put<{ data: T }>(`${endpoint}/${id}`, body)
    : await apiClient.post<{ data: T }>(endpoint, body);
  return res.data.data;
}

export async function saveOperationMaster(
  item: Omit<OperationMaster, 'id'> & { id?: string },
): Promise<OperationMaster> {
  if (!USE_MOCK_STORE) {
    return saveMasterApi<OperationMaster>('/masters/operations', item.id, {
      code: item.code,
      name: item.name,
      description: item.description,
      status: item.status,
    });
  }

  await simulateDelay(120);
  if (!item.code.trim() || !item.name.trim()) {
    throw new Error('Operation Code and Name are required.');
  }
  if (item.id) {
    operationMastersState = operationMastersState.map((existing) =>
      existing.id === item.id ? { ...existing, ...item, id: item.id } : existing,
    );
    return operationMastersState.find((x) => x.id === item.id)!;
  }
  const created: OperationMaster = { ...item, id: `opm-${Date.now()}` };
  operationMastersState = [created, ...operationMastersState];
  return created;
}

export async function saveWorkCentreMaster(
  item: Omit<WorkCentreMaster, 'id'> & { id?: string },
): Promise<WorkCentreMaster> {
  if (!USE_MOCK_STORE) {
    return saveMasterApi<WorkCentreMaster>('/masters/work-centres', item.id, {
      code: item.code,
      name: item.name,
      location: item.location,
      description: item.description,
      status: item.status,
    });
  }

  await simulateDelay(120);
  if (!item.code.trim() || !item.name.trim()) {
    throw new Error('Work Centre Code and Name are required.');
  }
  if (item.id) {
    workCentreMastersState = workCentreMastersState.map((existing) =>
      existing.id === item.id ? { ...existing, ...item, id: item.id } : existing,
    );
    return workCentreMastersState.find((x) => x.id === item.id)!;
  }
  const created: WorkCentreMaster = { ...item, id: `wc-${Date.now()}` };
  workCentreMastersState = [created, ...workCentreMastersState];
  return created;
}

export async function saveRoutingMaster(
  item: Omit<RoutingMaster, 'id'> & { id?: string },
): Promise<RoutingMaster> {
  if (!USE_MOCK_STORE) {
    return saveMasterApi<RoutingMaster>('/masters/routings', item.id, {
      code: item.code,
      productCode: item.productCode,
      name: item.name,
      status: item.status,
      steps: item.steps.map((s) => ({
        sequence: s.sequence,
        operationCode: s.operationCode,
        workCentreCode: s.workCentreCode,
      })),
    });
  }

  await simulateDelay(120);
  if (!item.code.trim() || !item.name.trim() || item.steps.length === 0) {
    throw new Error(
      'Routing Code, Name, and at least one operation step are required.',
    );
  }
  if (item.id) {
    routingMastersState = routingMastersState.map((existing) =>
      existing.id === item.id ? { ...existing, ...item, id: item.id } : existing,
    );
    return routingMastersState.find((x) => x.id === item.id)!;
  }
  const created: RoutingMaster = { ...item, id: `rt-${Date.now()}` };
  routingMastersState = [created, ...routingMastersState];
  return created;
}

export async function saveQualityParameterMaster(
  item: Omit<QualityParameterMaster, 'id'> & { id?: string },
): Promise<QualityParameterMaster> {
  if (!USE_MOCK_STORE) {
    return saveMasterApi<QualityParameterMaster>(
      '/masters/quality-parameters',
      item.id,
      {
        code: item.code,
        name: item.name,
        applicableTo: item.applicableTo,
        inspectionCriteria: item.inspectionCriteria,
        acceptanceCriteria: item.acceptanceCriteria,
        status: item.status,
      },
    );
  }

  await simulateDelay(120);
  if (!item.code.trim() || !item.name.trim()) {
    throw new Error('Parameter Code and Name are required.');
  }
  if (item.id) {
    qualityParametersState = qualityParametersState.map((existing) =>
      existing.id === item.id ? { ...existing, ...item, id: item.id } : existing,
    );
    return qualityParametersState.find((x) => x.id === item.id)!;
  }
  const created: QualityParameterMaster = { ...item, id: `qp-${Date.now()}` };
  qualityParametersState = [created, ...qualityParametersState];
  return created;
}

export async function saveDefectReasonMaster(
  item: Omit<DefectReasonMaster, 'id'> & { id?: string },
): Promise<DefectReasonMaster> {
  if (!USE_MOCK_STORE) {
    return saveMasterApi<DefectReasonMaster>(
      '/masters/defect-reasons',
      item.id,
      {
        code: item.code,
        name: item.name,
        description: item.description,
        status: item.status,
      },
    );
  }

  await simulateDelay(120);
  if (!item.code.trim() || !item.name.trim()) {
    throw new Error('Reason Code and Name are required.');
  }
  if (item.id) {
    defectReasonsState = defectReasonsState.map((existing) =>
      existing.id === item.id ? { ...existing, ...item, id: item.id } : existing,
    );
    return defectReasonsState.find((x) => x.id === item.id)!;
  }
  const created: DefectReasonMaster = { ...item, id: `dr-${Date.now()}` };
  defectReasonsState = [created, ...defectReasonsState];
  return created;
}

export async function saveDowntimeReasonMaster(
  item: Omit<DowntimeReasonMaster, 'id'> & { id?: string },
): Promise<DowntimeReasonMaster> {
  if (!USE_MOCK_STORE) {
    return saveMasterApi<DowntimeReasonMaster>(
      '/masters/downtime-reasons',
      item.id,
      {
        code: item.code,
        name: item.name,
        category: item.category,
        description: item.description,
        status: item.status,
      },
    );
  }

  await simulateDelay(120);
  if (!item.code.trim() || !item.name.trim()) {
    throw new Error('Code and Name are required.');
  }
  if (item.id) {
    downtimeReasonsState = downtimeReasonsState.map((existing) =>
      existing.id === item.id ? { ...existing, ...item, id: item.id } : existing,
    );
    return downtimeReasonsState.find((x) => x.id === item.id)!;
  }
  const created: DowntimeReasonMaster = { ...item, id: `dt-${Date.now()}` };
  downtimeReasonsState = [created, ...downtimeReasonsState];
  return created;
}

export async function toggleMasterStatus(
  masterType:
    | 'operations'
    | 'workCentres'
    | 'routings'
    | 'qualityParameters'
    | 'defectReasons'
    | 'downtimeReasons',
  id: string,
  nextStatus: MasterStatus,
): Promise<void> {
  if (!USE_MOCK_STORE) {
    await apiClient.patch(
      `/masters/${encodeURIComponent(masterType)}/${encodeURIComponent(id)}/status`,
      { status: nextStatus },
    );
    return;
  }

  await simulateDelay(100);
  const toggle = <T extends { id: string; status: MasterStatus }>(list: T[]): T[] =>
    list.map((item) => (item.id === id ? { ...item, status: nextStatus } : item));

  if (masterType === 'operations') operationMastersState = toggle(operationMastersState);
  if (masterType === 'workCentres') workCentreMastersState = toggle(workCentreMastersState);
  if (masterType === 'routings') routingMastersState = toggle(routingMastersState);
  if (masterType === 'qualityParameters') qualityParametersState = toggle(qualityParametersState);
  if (masterType === 'defectReasons') defectReasonsState = toggle(defectReasonsState);
  if (masterType === 'downtimeReasons') downtimeReasonsState = toggle(downtimeReasonsState);
}

/* =========================== REPORTS WORKSPACE =========================== */

export async function fetchReportsDataset() {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.get<{
      data: {
        orders: ProductionOrder[];
        dailyTrend: typeof INITIAL_OUTPUT_TREND;
        inspections: QualityInspection[];
        issues: ProductionIssue[];
        handovers: FinishedGoodsHandover[];
      };
    }>('/reports/dataset');
    return {
      ...res.data.data,
      inspections: res.data.data.inspections.map(normalizeApiInspection),
    };
  }

  await simulateDelay(110);
  return {
    orders: [...ordersState],
    dailyTrend: INITIAL_OUTPUT_TREND,
    inspections: [...inspectionsState],
    issues: [...issuesState],
    handovers: [...handoversState],
  };
}
