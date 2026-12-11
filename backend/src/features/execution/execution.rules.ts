import { ForbiddenError, UnprocessableEntityError } from "../../errors/app-error.js";
import type { OperationStatus, ProductionPermission } from "../../types/domain.js";
import type { TransitionOperationInput } from "./execution.validation.js";

export interface OperationTransitionResolution {
  nextStatus: OperationStatus;
  pauseReason: string | null;
  actionLabel: string;
  requiredPermission: ProductionPermission;
}

export function resolveOperationTransition(
  currentStatus: OperationStatus,
  input: TransitionOperationInput,
): OperationTransitionResolution {
  switch (input.action) {
    case "START": {
      if (currentStatus !== "Not Started") {
        throw new UnprocessableEntityError(
          'Only operations in "Not Started" status can be started.',
          "INVALID_OPERATION_TRANSITION",
        );
      }
      return {
        nextStatus: "In Progress",
        pauseReason: null,
        actionLabel: "Production Started",
        requiredPermission: "execution:start_pause_resume",
      };
    }
    case "PAUSE": {
      if (currentStatus !== "In Progress") {
        throw new UnprocessableEntityError(
          'Only an "In Progress" operation can be paused.',
          "INVALID_OPERATION_TRANSITION",
        );
      }
      const reason = input.reason?.trim() ?? "";
      if (!reason) {
        throw new UnprocessableEntityError(
          "Please select a downtime / pause reason.",
          "PAUSE_REASON_REQUIRED",
        );
      }
      return {
        nextStatus: "Paused",
        pauseReason: reason,
        actionLabel: `Operation Paused (${reason})`,
        requiredPermission: "execution:start_pause_resume",
      };
    }
    case "RESUME": {
      if (currentStatus !== "Paused") {
        throw new UnprocessableEntityError(
          'Only a "Paused" operation can be resumed.',
          "INVALID_OPERATION_TRANSITION",
        );
      }
      return {
        nextStatus: "In Progress",
        pauseReason: null,
        actionLabel: "Production Resumed",
        requiredPermission: "execution:start_pause_resume",
      };
    }
    case "COMPLETE": {
      if (currentStatus !== "In Progress") {
        throw new UnprocessableEntityError(
          'Operation must be "In Progress" before completion.',
          "INVALID_OPERATION_TRANSITION",
        );
      }
      return {
        nextStatus: "Completed",
        pauseReason: null,
        actionLabel: "Operation Completed",
        requiredPermission: "execution:complete_operation",
      };
    }
  }
}

export function assertOperationActionPermission(
  userPermissions: ProductionPermission[],
  required: ProductionPermission,
  roleLabel: string,
): void {
  if (!userPermissions.includes(required)) {
    throw new ForbiddenError(
      `Role '${roleLabel}' does not have permission '${required}' for this operation action.`,
      "PERMISSION_DENIED",
    );
  }
}

export function validateOutputEntry(
  operationStatus: OperationStatus,
  targetQty: number,
  producedQty: number,
  outputQty: number,
): void {
  if (operationStatus !== "In Progress") {
    throw new UnprocessableEntityError(
      'Operation must be "In Progress" to record production output.',
      "OPERATION_NOT_IN_PROGRESS",
    );
  }
  if (!Number.isInteger(outputQty) || outputQty <= 0) {
    throw new UnprocessableEntityError(
      "Output quantity must be a positive whole number.",
      "INVALID_OUTPUT_QUANTITY",
    );
  }
  const remaining = Math.max(0, targetQty - producedQty);
  if (outputQty > remaining) {
    throw new UnprocessableEntityError(
      `Output quantity (${outputQty}) cannot exceed remaining target quantity (${remaining}).`,
      "OUTPUT_EXCEEDS_REMAINING",
    );
  }
}
