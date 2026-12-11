import { ApiRequestError, apiClient, isApiConfigured } from '@/services/apiClient';
import type {
  DashboardSnapshot,
  DefectReasonMaster,
  DowntimeReasonMaster,
  FinishedGoodsHandover,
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
  OutputTrendPoint,
  ProductionIssue,
  ProductionOrder,
  QualityInspection,
  QualityParameterMaster,
  ReworkStatus,
  RoutingMaster,
  RoutingStep,
  SharedProductReference,
  SharedSalesOrderReference,
  WorkCentreMaster,
} from '@/types';
import { computeRemainingQty } from '@/utils/formatters';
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
  INITIAL_WORK_CENTRE_MASTERS,
  SHARED_ERP_PRODUCTS,
  SHARED_SALES_ORDERS,
} from './mockDataStore';

/**
 * BACKEND INTEGRATION:
 * When VITE_API_BASE_URL is configured, all API calls target the live Express +
 * PostgreSQL backend (/api/v1). When unset, calls fall back to the separated
 * session mock store for standalone UI demos.
 */
const USE_MOCK_STORE = !isApiConfigured();
const REFERENCE_TODAY = '2026-12-09';

// In-memory session state (survives page navigation within the SPA session)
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

function simulateDelay(ms = 120): Promise<void> {
  void apiClient;
  void isApiConfigured;
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function nextSequenceCode(prefix: string, count: number, pad = 4): string {
  return `${prefix}-${String(count).padStart(pad, '0')}`;
}

function nowTimestamp(): string {
  return new Date().toISOString();
}

function recalculateOrderAggregates(orderId: string): void {
  const order = ordersState.find((o) => o.id === orderId);
  if (!order) return;

  const ops = operationsState
    .filter((op) => op.orderId === orderId)
    .sort((a, b) => a.sequence - b.sequence);

  if (ops.length > 0) {
    // Produced quantity of the order reflects the primary/completed flow without exceeding target
    const leadOp = ops[0];
    order.producedQty = Math.min(order.targetQty, leadOp.producedQty);
  }

  const orderInspections = inspectionsState.filter((q) => q.orderId === orderId);
  if (orderInspections.length > 0) {
    // Aggregate accepted/rejected from inspections safely bounded by producedQty
    const sumAccepted = orderInspections.reduce(
      (acc, q) => acc + q.acceptedQty,
      0,
    );
    const sumRejected = orderInspections.reduce(
      (acc, q) => acc + q.rejectedQty,
      0,
    );
    const sumRework = orderInspections
      .filter(
        (q) =>
          q.reworkStatus === 'Pending Rework' || q.reworkStatus === 'In Rework',
      )
      .reduce((acc, q) => acc + q.reworkQty, 0);

    order.acceptedQty = Math.max(order.acceptedQty, Math.min(order.producedQty, sumAccepted));
    order.rejectedQty = Math.max(
      0,
      Math.min(order.producedQty - order.acceptedQty, sumRejected),
    );
    order.reworkQty = sumRework;
  }

  const allCompleted = ops.length > 0 && ops.every((op) => op.status === 'Completed');
  const anyPaused = ops.some((op) => op.status === 'Paused');
  const anyInProgress = ops.some((op) => op.status === 'In Progress');

  if (allCompleted && order.producedQty >= order.targetQty) {
    order.status = 'Completed';
  } else if (order.dueDate < REFERENCE_TODAY && order.status !== 'Completed') {
    order.status = 'Delayed';
  } else if (anyInProgress) {
    order.status = 'Active';
  } else if (anyPaused) {
    order.status = 'Paused';
  }
}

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
    products: SHARED_ERP_PRODUCTS,
    salesOrders: SHARED_SALES_ORDERS,
  };
}

export async function fetchDashboardSnapshot(): Promise<DashboardSnapshot> {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.get<{ data: DashboardSnapshot }>(
      '/dashboard/snapshot',
    );
    return res.data.data;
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
  const pendingInspections = ordersState.filter(
    (o) => o.producedQty > o.acceptedQty + o.rejectedQty,
  );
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
      q.reworkStatus === 'In Rework',
  );

  const todaysOutput = INITIAL_OUTPUT_TREND[INITIAL_OUTPUT_TREND.length - 1]?.actualUnits ?? 0;

  return {
    isMockMode: USE_MOCK_STORE,
    referenceDate: REFERENCE_TODAY,
    kpis: {
      totalActiveOrders: activeOrders.length,
      ordersDueToday: ordersDueToday.length,
      overdueOrders: overdueOrders.length,
      completedOrders: completedOrders.length,
      todaysProductionOutput: todaysOutput,
      pendingQualityInspections: pendingInspections.length,
      openProductionIssues: openIssues.length,
    },
    statusBreakdown,
    outputTrend: INITIAL_OUTPUT_TREND,
    activeOrders,
    attentionOrders,
    upcomingDueOrders,
    recentActivities: [...historyState].slice(0, 6),
    qualityAlerts,
    openIssues,
    alerts: INITIAL_ALERTS,
  };
}

/* =========================== PRODUCTION ORDERS =========================== */

export async function fetchProductionOrders(): Promise<ProductionOrder[]> {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.get<{ data: ProductionOrder[] }>(
      '/orders?pageSize=200',
    );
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
} | null> {
  if (!USE_MOCK_STORE) {
    try {
      const res = await apiClient.get<{
        data: {
          order: ProductionOrder;
          materials: OrderMaterialItem[];
          operations: OrderOperation[];
          inspections: QualityInspection[];
          issues: ProductionIssue[];
          handovers: FinishedGoodsHandover[];
          history: OrderHistoryEvent[];
        };
      }>(`/orders/${orderId}`);
      return res.data.data;
    } catch (err) {
      if (err instanceof ApiRequestError && err.statusCode === 404) {
        return null;
      }
      throw err;
    }
  }
  await simulateDelay(100);
  const order = ordersState.find((o) => o.id === orderId);
  if (!order) return null;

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

  const salesOrder = SHARED_SALES_ORDERS.find(
    (so) => so.salesOrderRef === payload.salesOrderRef,
  );

  const id = `ord-${Date.now()}`;
  const orderNumber = nextSequenceCode('PO-2026', 119 + ordersState.length);

  const newOrder: ProductionOrder = {
    id,
    orderNumber,
    salesOrderRef: payload.salesOrderRef,
    customerName: salesOrder?.customerName ?? 'Manual Customer Reference',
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

  // Attach routing operations if a matching active Routing Master exists, else standard machining op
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
      pendingRequestRef: `SCM-REQ-${920 + ordersState.length}`,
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
      `/orders/${orderId}/materials/${materialId}/requests`,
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

  const ref = `SCM-REQ-${Math.floor(930 + Math.random() * 60)}`;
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
      `/execution/operations/${params.operationId}/transition`,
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

  const prevStatus = op.status;
  let nextStatus: OperationStatus = prevStatus;
  let actionLabel = '';

  if (params.action === 'START') {
    if (prevStatus !== 'Not Started') {
      throw new Error('Only operations in "Not Started" status can be started.');
    }
    nextStatus = 'In Progress';
    actionLabel = 'Production Started';
  } else if (params.action === 'PAUSE') {
    if (prevStatus !== 'In Progress') {
      throw new Error('Only an "In Progress" operation can be paused.');
    }
    if (!params.reason?.trim()) {
      throw new Error('Please select a downtime / pause reason.');
    }
    nextStatus = 'Paused';
    op.pauseReason = params.reason.trim();
    actionLabel = `Operation Paused (${op.pauseReason})`;
  } else if (params.action === 'RESUME') {
    if (prevStatus !== 'Paused') {
      throw new Error('Only a "Paused" operation can be resumed.');
    }
    nextStatus = 'In Progress';
    op.pauseReason = undefined;
    actionLabel = 'Production Resumed';
  } else if (params.action === 'COMPLETE') {
    if (prevStatus !== 'In Progress') {
      throw new Error('Operation must be "In Progress" before completion.');
    }
    nextStatus = 'Completed';
    actionLabel = 'Operation Completed';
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
      remarks:
        params.remarks.trim() ||
        `${actionLabel} for ${op.operationName} (${op.workCentreName}).`,
    },
    ...historyState,
  ];

  return { ...op };
}

export async function recordOperationOutput(params: {
  operationId: string;
  outputQty: number;
  remarks: string;
  timestamp: string;
  updatedBy: string;
}): Promise<OrderOperation> {
  if (!USE_MOCK_STORE) {
    const res = await apiClient.post<{ data: OrderOperation }>(
      `/execution/operations/${params.operationId}/output`,
      {
        outputQty: params.outputQty,
        remarks: params.remarks,
        timestamp: params.timestamp,
      },
    );
    return res.data.data;
  }
  await simulateDelay(160);

  const op = operationsState.find((item) => item.id === params.operationId);
  if (!op) throw new Error('Operation not found.');
  if (op.status !== 'In Progress') {
    throw new Error('Operation must be "In Progress" to record production output.');
  }
  if (!Number.isInteger(params.outputQty) || params.outputQty <= 0) {
    throw new Error('Output quantity must be a positive whole number.');
  }

  const remaining = computeRemainingQty(op.targetQty, op.producedQty);
  if (params.outputQty > remaining) {
    throw new Error(
      `Output quantity (${params.outputQty}) cannot exceed remaining target quantity (${remaining}).`,
    );
  }

  const order = ordersState.find((o) => o.id === op.orderId);
  if (!order) throw new Error('Parent production order not found.');

  op.producedQty += params.outputQty;
  op.lastUpdatedAt = params.timestamp || nowTimestamp();
  op.lastUpdatedBy = params.updatedBy;

  recalculateOrderAggregates(order.id);

  historyState = [
    {
      id: `hist-${Date.now()}`,
      orderId: order.id,
      orderNumber: order.orderNumber,
      operationCode: op.operationCode,
      operationName: op.operationName,
      action: 'Output Recorded',
      previousStatus: op.status,
      newStatus: op.status,
      quantityUpdated: params.outputQty,
      updatedBy: params.updatedBy,
      timestamp: op.lastUpdatedAt,
      remarks:
        params.remarks.trim() ||
        `Recorded +${params.outputQty} units produced (Total: ${op.producedQty}/${op.targetQty}).`,
    },
    ...historyState,
  ];

  return { ...op };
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
    return res.data.data;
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
    return res.data.data;
  }
  await simulateDelay(160);

  if (params.inspectedQty <= 0 || !Number.isInteger(params.inspectedQty)) {
    throw new Error('Inspection quantity must be a positive whole number.');
  }
  if (params.acceptedQty < 0 || params.rejectedQty < 0 || params.reworkQty < 0) {
    throw new Error('Accepted, rejected, and rework quantities cannot be negative.');
  }
  if (params.acceptedQty + params.rejectedQty > params.inspectedQty) {
    throw new Error(
      'Accepted quantity + Rejected quantity cannot exceed Inspected quantity.',
    );
  }
  if (params.reworkQty > params.rejectedQty) {
    throw new Error('Rework quantity cannot exceed Rejected quantity.');
  }
  if (params.rejectedQty > 0 && !params.defectCategory.trim()) {
    throw new Error('Please select a Defect Category when rejected units exist.');
  }
  if (!params.remarks.trim()) {
    throw new Error('Please enter inspection remarks.');
  }

  const order = ordersState.find((o) => o.id === params.orderId);
  if (!order) throw new Error('Selected Production Order was not found.');

  const op = operationsState.find(
    (o) => o.orderId === order.id && o.operationCode === params.operationCode,
  );

  const inspectionNumber = nextSequenceCode(
    'QC-2026',
    515 + inspectionsState.length,
  );

  const status =
    params.rejectedQty === 0
      ? 'Passed'
      : params.acceptedQty === 0
        ? 'Rejected'
        : 'Partial Hold';

  const reworkStatus: ReworkStatus =
    params.reworkQty > 0 ? 'Pending Rework' : 'None';

  const record: QualityInspection = {
    id: `qi-${Date.now()}`,
    inspectionNumber,
    orderId: order.id,
    orderNumber: order.orderNumber,
    productCode: order.productCode,
    productName: order.productName,
    operationCode: params.operationCode,
    operationName: op?.operationName ?? params.operationCode,
    parameterSummary: params.parameterSummary,
    inspectedQty: params.inspectedQty,
    acceptedQty: params.acceptedQty,
    rejectedQty: params.rejectedQty,
    reworkQty: params.reworkQty,
    defectCategory: params.defectCategory || 'None',
    remarks: params.remarks.trim(),
    inspector: params.inspector,
    inspectionDate: params.inspectionDate,
    status,
    reworkStatus,
    reworkRemarks:
      params.reworkQty > 0
        ? `Marked ${params.reworkQty} units for rework.`
        : undefined,
  };

  inspectionsState = [record, ...inspectionsState];

  // Update order quality classifications safely bounded by producedQty
  order.acceptedQty = Math.min(
    order.producedQty,
    order.acceptedQty + params.acceptedQty,
  );
  order.rejectedQty = Math.min(
    Math.max(0, order.producedQty - order.acceptedQty),
    order.rejectedQty + params.rejectedQty,
  );
  order.reworkQty += params.reworkQty;

  historyState = [
    {
      id: `hist-${Date.now()}`,
      orderId: order.id,
      orderNumber: order.orderNumber,
      operationCode: record.operationCode,
      operationName: record.operationName,
      action: 'Quality Inspection Recorded',
      quantityUpdated: params.inspectedQty,
      updatedBy: params.inspector,
      timestamp: nowTimestamp(),
      remarks: `${inspectionNumber}: ${params.acceptedQty} accepted, ${params.rejectedQty} rejected (${params.reworkQty} rework).`,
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
    const res = await apiClient.patch<{ data: QualityInspection }>(
      `/quality/inspections/${params.inspectionId}/rework`,
      {
        reworkStatus: params.reworkStatus,
        reworkRemarks: params.reworkRemarks,
      },
    );
    return res.data.data;
  }
  await simulateDelay(150);

  const inspection = inspectionsState.find((q) => q.id === params.inspectionId);
  if (!inspection) throw new Error('Inspection record not found.');
  if (!params.reworkRemarks.trim()) {
    throw new Error('Please enter rework / reinspection remarks.');
  }

  const order = ordersState.find((o) => o.id === inspection.orderId);

  inspection.reworkStatus = params.reworkStatus;
  inspection.reworkRemarks = params.reworkRemarks.trim();

  if (
    params.reworkStatus === 'Reinspected - Accepted' ||
    params.reworkStatus === 'Reinspected - Scrapped'
  ) {
    inspection.status = 'Reinspected';
    inspection.reinspectedBy = params.reinspectedBy;
    inspection.reinspectionDate = REFERENCE_TODAY;

    if (order) {
      order.reworkQty = Math.max(0, order.reworkQty - inspection.reworkQty);
      if (params.reworkStatus === 'Reinspected - Accepted') {
        order.acceptedQty = Math.min(
          order.producedQty,
          order.acceptedQty + inspection.reworkQty,
        );
        order.rejectedQty = Math.max(
          0,
          order.rejectedQty - inspection.reworkQty,
        );
      }
    }
  }

  if (order) {
    historyState = [
      {
        id: `hist-${Date.now()}`,
        orderId: order.id,
        orderNumber: order.orderNumber,
        operationCode: inspection.operationCode,
        operationName: inspection.operationName,
        action: `Rework Updated (${params.reworkStatus})`,
        updatedBy: params.reinspectedBy,
        timestamp: nowTimestamp(),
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

  const issueNumber = nextSequenceCode('ISS-2026', 206 + issuesState.length);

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
      operationCode: issue.operationCode,
      operationName: issue.operationName,
      action: `Issue Reported (${issueNumber})`,
      updatedBy: params.reportedBy,
      timestamp: issue.reportedAt,
      remarks: `${params.category} · ${params.impact}: ${params.description.trim()}`,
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
      `/issues/${params.issueId}/status`,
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
      `Handover quantity (${params.handoverQty}) cannot exceed available accepted quantity (${availableToHandOver}).`,
    );
  }

  const handoverRef = nextSequenceCode('FGH-2026', 310 + handoversState.length);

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
      'Submitted accepted finished goods to SCM staging for receipt.',
  };

  order.handedOverQty += params.handoverQty;
  handoversState = [record, ...handoversState];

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

export async function saveOperationMaster(
  item: Omit<OperationMaster, 'id'> & { id?: string },
): Promise<OperationMaster> {
  if (!USE_MOCK_STORE) {
    const res = item.id
      ? await apiClient.put<{ data: OperationMaster }>(
          `/masters/operations/${item.id}`,
          item,
        )
      : await apiClient.post<{ data: OperationMaster }>(
          '/masters/operations',
          item,
        );
    return res.data.data;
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
    const res = item.id
      ? await apiClient.put<{ data: WorkCentreMaster }>(
          `/masters/work-centres/${item.id}`,
          item,
        )
      : await apiClient.post<{ data: WorkCentreMaster }>(
          '/masters/work-centres',
          item,
        );
    return res.data.data;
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
    const payload = {
      code: item.code,
      productCode: item.productCode,
      name: item.name,
      status: item.status,
      steps: item.steps.map((s) => ({
        sequence: s.sequence,
        operationCode: s.operationCode,
        workCentreCode: s.workCentreCode,
      })),
    };
    const res = item.id
      ? await apiClient.put<{ data: RoutingMaster }>(
          `/masters/routings/${item.id}`,
          payload,
        )
      : await apiClient.post<{ data: RoutingMaster }>(
          '/masters/routings',
          payload,
        );
    return res.data.data;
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
    const res = item.id
      ? await apiClient.put<{ data: QualityParameterMaster }>(
          `/masters/quality-parameters/${item.id}`,
          item,
        )
      : await apiClient.post<{ data: QualityParameterMaster }>(
          '/masters/quality-parameters',
          item,
        );
    return res.data.data;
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
    const res = item.id
      ? await apiClient.put<{ data: DefectReasonMaster }>(
          `/masters/defect-reasons/${item.id}`,
          item,
        )
      : await apiClient.post<{ data: DefectReasonMaster }>(
          '/masters/defect-reasons',
          item,
        );
    return res.data.data;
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
    const res = item.id
      ? await apiClient.put<{ data: DowntimeReasonMaster }>(
          `/masters/downtime-reasons/${item.id}`,
          item,
        )
      : await apiClient.post<{ data: DowntimeReasonMaster }>(
          '/masters/downtime-reasons',
          item,
        );
    return res.data.data;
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
    await apiClient.patch(`/masters/${masterType}/${id}/status`, {
      status: nextStatus,
    });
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
        dailyTrend: OutputTrendPoint[];
        inspections: QualityInspection[];
        issues: ProductionIssue[];
        handovers: FinishedGoodsHandover[];
      };
    }>('/reports/dataset');
    return res.data.data;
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
