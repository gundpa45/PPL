import { apiClient, isApiConfigured } from '@/services/apiClient';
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
  PendingHomeTask,
  ProductionIssue,
  ProductionOrder,
  QualityInspection,
  QualityParameterMaster,
  ReworkStatus,
  RoutingMaster,
  RoutingStep,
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
  INITIAL_WORK_CENTRE_MASTERS,
  SHARED_ERP_PRODUCTS,
  SHARED_SALES_ORDERS,
} from './mockDataStore';

/**
 * NOTE ON BACKEND INTEGRATION:
 * No NestJS Production endpoints are live in this repository yet.
 * `apiClient` & `isApiConfigured` remain wired for future cutover once endpoint
 * contracts are published. Until then, `USE_MOCK_STORE = true` routes all calls
 * to the separated session mock service below.
 */
const USE_MOCK_STORE = true;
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

  const allCompleted = ops.length > 0 && ops.every((op) => op.status === 'Completed');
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

// Normalize initial mock aggregates through the single calculation formula
ordersState.forEach((o) => recalculateOrderAggregates(o.id));

export async function getSharedReferences() {
  await simulateDelay(50);
  return {
    products: SHARED_ERP_PRODUCTS,
    salesOrders: SHARED_SALES_ORDERS,
  };
}

export async function fetchDashboardSnapshot(): Promise<DashboardSnapshot> {
  await simulateDelay(120);
  if (!USE_MOCK_STORE && isApiConfigured()) {
    // Placeholder for future NestJS dashboard endpoint
  }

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

  const productsReadyForStore = ordersState.reduce(
    (sum, o) => sum + Math.max(0, o.acceptedQty - o.handedOverQty),
    0,
  );

  // Build plain-language pending tasks for "What do I need to do today?"
  const pendingTasks: PendingHomeTask[] = [];

  ordersState
    .filter((o) => o.status === 'Active' || o.status === 'Delayed' || o.status === 'Paused')
    .slice(0, 2)
    .forEach((o) => {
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

  pendingInspections.slice(0, 2).forEach((o) => {
    const waitingQty = Math.max(0, o.producedQty - (o.acceptedQty + o.rejectedQty));
    if (waitingQty > 0) {
      pendingTasks.push({
        id: `task-qc-${o.id}`,
        title: `Inspect ${waitingQty} units for Order ${o.orderNumber}`,
        subtitle: `${o.productName} waiting for Quality Check`,
        actionLabel: 'Quality Check',
        targetPath: `/quality?orderId=${o.id}`,
        category: 'quality',
      });
    }
  });

  inspectionsState
    .filter(
      (q) =>
        q.reworkStatus === 'Pending Rework' ||
        q.reworkStatus === 'In Rework' ||
        q.reworkStatus === 'Repair Completed',
    )
    .slice(0, 2)
    .forEach((q) => {
      const isReadyCheck = q.reworkStatus === 'Repair Completed';
      pendingTasks.push({
        id: `task-rep-${q.id}`,
        title: isReadyCheck
          ? `Check repaired products again for Order ${q.orderNumber}`
          : `Complete repair for Order ${q.orderNumber}`,
        subtitle: `${q.reworkQty} defective units (${q.defectCategory})`,
        actionLabel: isReadyCheck ? 'Check Again' : 'Repair Products',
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
    homeSummary: {
      ongoingOrders: activeOrders.length + ordersState.filter((o) => o.status === 'Pending').length,
      ordersRequiringAttention: attentionOrders.length,
      pendingQualityChecks: pendingInspections.length + qualityAlerts.length,
      productsReadyForStore,
    },
    pendingTasks,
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
  const orderNumber = nextSequenceCode('PO-2026', 101 + ordersState.length);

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
  await simulateDelay(150);

  const op = operationsState.find((item) => item.id === params.operationId);
  if (!op) throw new Error('Selected operation could not be found.');

  const order = ordersState.find((o) => o.id === op.orderId);
  if (!order) throw new Error('Parent production order could not be found.');

  const orderOps = operationsState
    .filter((item) => item.orderId === order.id)
    .sort((a, b) => a.sequence - b.sequence);
  const opSummaries = computeSequentialOperationSummaries(
    order.targetQty,
    orderOps,
  );
  const opIndex = opSummaries.findIndex((s) => s.operation.id === op.id);
  const currentSummary = opSummaries[opIndex];

  const prevStatus = op.status;
  let nextStatus: OperationStatus = prevStatus;
  let actionLabel = '';

  if (params.action === 'START') {
    if (prevStatus !== 'Not Started') {
      throw new Error('Only steps in "Not Started" status can be started.');
    }
    if (opIndex > 0 && currentSummary.eligibleInputQty <= 0) {
      const prevOpName = opSummaries[opIndex - 1].operation.operationName;
      throw new Error(
        `Cannot start ${op.operationName} yet: 0 units have completed ${prevOpName}.`,
      );
    }
    nextStatus = 'In Progress';
    actionLabel = 'Work Started';
  } else if (params.action === 'PAUSE') {
    if (prevStatus !== 'In Progress') {
      throw new Error('Only an "In Progress" work step can be paused.');
    }
    if (!params.reason?.trim()) {
      throw new Error('Please select why work is being paused.');
    }
    nextStatus = 'Paused';
    op.pauseReason = params.reason.trim();
    actionLabel = `Work Paused (${op.pauseReason})`;
  } else if (params.action === 'RESUME') {
    if (prevStatus !== 'Paused') {
      throw new Error('Only a "Paused" work step can be continued.');
    }
    nextStatus = 'In Progress';
    op.pauseReason = undefined;
    actionLabel = 'Work Continued';
  } else if (params.action === 'COMPLETE') {
    if (prevStatus !== 'In Progress') {
      throw new Error('Work step must be "In Progress" before finishing.');
    }
    if (currentSummary.remainingInStep > 0) {
      throw new Error(
        `Cannot finish ${op.operationName}: ${currentSummary.remainingInStep} eligible unit(s) are still unprocessed.`,
      );
    }
    if (op.producedQty < order.targetQty) {
      throw new Error(
        `Cannot finish ${op.operationName} yet: only ${op.producedQty} of ${order.targetQty} order units have reached this step.`,
      );
    }
    nextStatus = 'Completed';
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
  workerName?: string;
  remarks: string;
  timestamp: string;
  updatedBy: string;
}): Promise<OrderOperation> {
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
  const remainingInStep = summary?.remainingInStep ?? Math.max(0, op.targetQty - op.producedQty);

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
      `Cannot check ${params.inspectedQty} units: only ${orderSnap.awaitingFirstInspection} completed unit(s) are awaiting inspection.`,
    );
  }

  const op = operationsState.find(
    (o) => o.orderId === order.id && o.operationCode === params.operationCode,
  );

  const inspectionNumber = nextSequenceCode(
    'QC-2026',
    101 + inspectionsState.length,
  );

  const status =
    params.rejectedQty === 0
      ? 'Passed'
      : params.acceptedQty === 0
        ? 'Rejected'
        : 'Partial Hold';

  const reworkStatus: ReworkStatus =
    params.reworkQty > 0 ? 'Pending Rework' : 'None';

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
    parameterSummary: params.parameterSummary,
    inspectedQty: params.inspectedQty,
    acceptedQty: params.acceptedQty,
    rejectedQty: params.rejectedQty,
    originalRejectedQty: params.rejectedQty,
    reworkQty: params.reworkQty,
    repairedQty: 0,
    defectCategory: params.defectCategory || 'None',
    remarks: params.remarks.trim(),
    inspector: params.inspector,
    inspectionDate: params.inspectionDate,
    status,
    reworkStatus,
    reworkRemarks:
      params.reworkQty > 0
        ? `Marked ${params.reworkQty} failed units for repair.`
        : undefined,
    reworkHistory:
      params.reworkQty > 0
        ? [
            {
              id: `rh-${Date.now()}`,
              action: 'Marked for Repair',
              statusAfter: 'Pending Rework',
              notes: `${params.reworkQty} units marked for repair: ${params.remarks.trim()}`,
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
  await simulateDelay(150);

  const inspection = inspectionsState.find((q) => q.id === params.inspectionId);
  if (!inspection) throw new Error('Inspection record not found.');
  if (!params.reworkRemarks.trim()) {
    throw new Error('Please enter repair or inspection notes.');
  }

  // Enforce separation: Check Again (reinspection) requires Repair Completed first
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
    // IMPORTANT: Never automatically accept when repair is completed
    inspection.repairedBy = params.reinspectedBy;
    inspection.repairCompletedAt = ts;
    inspection.repairedQty = inspection.reworkQty;
    actionLabel = 'Repair Completed (Awaiting Check Again)';
  } else if (
    params.reworkStatus === 'Reinspected - Accepted' ||
    params.reworkStatus === 'Reinspected - Scrapped'
  ) {
    inspection.status = 'Reinspected';
    inspection.reinspectedBy = params.reinspectedBy;
    inspection.reinspectionDate = REFERENCE_TODAY;
    actionLabel =
      params.reworkStatus === 'Reinspected - Accepted'
        ? 'Check Again: Passed Quality Check'
        : 'Check Again: Rejected / Scrapped';

    const resolvedRepairQty = inspection.reworkQty;
    if (params.reworkStatus === 'Reinspected - Accepted') {
      // Move repaired units from rejectedQty -> acceptedQty without double-counting
      inspection.acceptedQty += resolvedRepairQty;
      inspection.rejectedQty = Math.max(0, inspection.rejectedQty - resolvedRepairQty);
    }
    inspection.reworkQty = 0;

    if (order) {
      recalculateOrderAggregates(order.id);
    }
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
    historyState = [
      {
        id: `hist-${Date.now()}`,
        orderId: order.id,
        orderNumber: order.orderNumber,
        operationCode: inspection.operationCode,
        operationName: inspection.operationName,
        action: actionLabel,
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
  await simulateDelay(110);
  return {
    orders: [...ordersState],
    dailyTrend: INITIAL_OUTPUT_TREND,
    inspections: [...inspectionsState],
    issues: [...issuesState],
    handovers: [...handoversState],
  };
}
