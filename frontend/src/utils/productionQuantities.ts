import type {
  OrderOperation,
  ProductionOrder,
  QualityInspection,
} from '@/types';

/**
 * Formats completion percentage cleanly:
 * - Whole numbers render without decimals (e.g. 100%, 0%)
 * - Fractional values render up to 2 decimal places (e.g. 81.25%)
 */
export function formatProgressPercent(completed: number, target: number): number {
  if (target <= 0) return 0;
  const clamped = Math.min(target, Math.max(0, completed));
  return Number(((clamped / target) * 100).toFixed(2));
}

export interface OperationQuantitySummary {
  operation: OrderOperation;
  eligibleInputQty: number;
  completedQty: number;
  remainingInStep: number;
  remainingToOrderTarget: number;
  progressPercent: number;
}

/**
 * Computes sequential eligible input and remaining quantities for each operation.
 * Never sums quantities across different operations.
 */
export function computeSequentialOperationSummaries(
  orderTargetQty: number,
  operations: OrderOperation[],
): OperationQuantitySummary[] {
  const sorted = [...operations].sort((a, b) => a.sequence - b.sequence);
  return sorted.map((op, index) => {
    const eligibleInputQty =
      index === 0 ? orderTargetQty : sorted[index - 1].producedQty;
    const completedQty = Math.min(eligibleInputQty, Math.max(0, op.producedQty));
    const remainingInStep = Math.max(0, eligibleInputQty - completedQty);
    const remainingToOrderTarget = Math.max(0, orderTargetQty - completedQty);
    return {
      operation: op,
      eligibleInputQty,
      completedQty,
      remainingInStep,
      remainingToOrderTarget,
      progressPercent: formatProgressPercent(completedQty, orderTargetQty),
    };
  });
}

export interface OrderQuantitySnapshot {
  targetQty: number;
  fullyCompletedUnits: number;
  unitsStillToComplete: number;
  progressPercent: number;
  totalCheckedUnits: number;
  passedQualityCheck: number;
  failedQualityCheck: number;
  awaitingFirstInspection: number;
  activeRepairUnits: number;
  availableForStore: number;
}

/**
 * Single consistent order-level quantity calculation used across Dashboard,
 * Production Orders, Order Details, Update Production, Quality Check, Store Handover, and Reports.
 */
export function computeOrderQuantitySnapshot(
  order: ProductionOrder,
  operations: OrderOperation[],
  inspections: QualityInspection[],
): OrderQuantitySnapshot {
  const sortedOps = [...operations].sort((a, b) => a.sequence - b.sequence);
  const fullyCompletedUnits =
    sortedOps.length > 0
      ? Math.min(
          order.targetQty,
          Math.max(0, sortedOps[sortedOps.length - 1].producedQty),
        )
      : Math.min(order.targetQty, Math.max(0, order.producedQty));

  const unitsStillToComplete = Math.max(
    0,
    order.targetQty - fullyCompletedUnits,
  );
  const progressPercent = formatProgressPercent(
    fullyCompletedUnits,
    order.targetQty,
  );

  const passedQualityCheck = inspections.reduce(
    (sum, q) => sum + q.acceptedQty,
    0,
  );
  const failedQualityCheck = inspections.reduce(
    (sum, q) => sum + q.rejectedQty,
    0,
  );
  const totalCheckedUnits = passedQualityCheck + failedQualityCheck;

  const awaitingFirstInspection = Math.max(
    0,
    fullyCompletedUnits - totalCheckedUnits,
  );

  const activeRepairUnits = inspections
    .filter(
      (q) =>
        q.reworkStatus === 'Pending Rework' ||
        q.reworkStatus === 'In Rework' ||
        q.reworkStatus === 'Repair Completed',
    )
    .reduce((sum, q) => sum + q.reworkQty, 0);

  const availableForStore = Math.max(
    0,
    passedQualityCheck - order.handedOverQty,
  );

  return {
    targetQty: order.targetQty,
    fullyCompletedUnits,
    unitsStillToComplete,
    progressPercent,
    totalCheckedUnits,
    passedQualityCheck,
    failedQualityCheck,
    awaitingFirstInspection,
    activeRepairUnits,
    availableForStore,
  };
}
