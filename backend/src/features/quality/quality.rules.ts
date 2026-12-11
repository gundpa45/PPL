import { UnprocessableEntityError } from "../../errors/app-error.js";
import type { InspectionStatus, ReworkStatus } from "../../types/domain.js";

export function deriveInspectionOutcome(
  acceptedQty: number,
  rejectedQty: number,
  reworkQty: number,
): { status: InspectionStatus; reworkStatus: ReworkStatus } {
  const status: InspectionStatus =
    rejectedQty === 0 ? "Passed" : acceptedQty === 0 ? "Rejected" : "Partial Hold";
  const reworkStatus: ReworkStatus = reworkQty > 0 ? "Pending Rework" : "None";
  return { status, reworkStatus };
}

export function assertOrderQualityCapacity(
  orderNumber: string,
  producedQty: number,
  currentAccepted: number,
  currentRejected: number,
  newAccepted: number,
  newRejected: number,
): void {
  const uninspected = Math.max(0, producedQty - (currentAccepted + currentRejected));
  const totalIncoming = newAccepted + newRejected;
  if (totalIncoming > uninspected) {
    throw new UnprocessableEntityError(
      `Accepted + Rejected (${totalIncoming}) exceeds uninspected produced quantity (${uninspected}) on ${orderNumber}.`,
      "QUALITY_EXCEEDS_PRODUCED",
    );
  }
}

export function assertValidReworkTransition(
  currentStatus: ReworkStatus,
  nextStatus: ReworkStatus,
): boolean {
  if (currentStatus !== "Pending Rework" && currentStatus !== "In Rework") {
    throw new UnprocessableEntityError(
      `Inspection rework status '${currentStatus}' is closed and cannot be transitioned.`,
      "INVALID_REWORK_TRANSITION",
    );
  }
  if (currentStatus === "In Rework" && nextStatus === "In Rework") {
    throw new UnprocessableEntityError(
      "Inspection is already in 'In Rework' status.",
      "INVALID_REWORK_TRANSITION",
    );
  }
  return nextStatus === "Reinspected - Accepted" || nextStatus === "Reinspected - Scrapped";
}
