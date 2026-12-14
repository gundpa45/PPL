import { UnprocessableEntityError } from "../../errors/app-error.js";
import type {
  MaterialReadinessState,
  SalesOrderBomFeasibilityLine,
  SalesOrderVerificationStatus,
} from "../../types/domain.js";

export function assertSalesOrderCanBeVerified(params: {
  salesOrderRef: string;
  salesStatus: string;
  productIsActive: boolean;
  decision: Exclude<SalesOrderVerificationStatus, "Pending Verification">;
  remarks: string;
}): void {
  if (params.salesStatus === "Cancelled") {
    throw new UnprocessableEntityError(
      `Sales Order '${params.salesOrderRef}' is Cancelled in Sales & CRM and cannot be verified.`,
      "SALES_ORDER_CANCELLED",
    );
  }

  if (params.decision === "Verified" && !params.productIsActive) {
    throw new UnprocessableEntityError(
      `Product for Sales Order '${params.salesOrderRef}' is inactive in Engineering/BOM masters and cannot be verified for production.`,
      "PRODUCT_INACTIVE",
    );
  }

  if (
    (params.decision === "Clarification Requested" || params.decision === "Rejected") &&
    params.remarks.trim().length === 0
  ) {
    throw new UnprocessableEntityError(
      `Verification remarks are required when setting status to '${params.decision}'.`,
      "VERIFICATION_REMARKS_REQUIRED",
    );
  }
}

export function computeSalesOrderMaterialFeasibility(
  lines: SalesOrderBomFeasibilityLine[],
): MaterialReadinessState {
  if (lines.length === 0) return "Ready";
  const hasFullLineShortage = lines.some((l) => l.shortageQty > 0 && l.availableInScm === 0);
  if (hasFullLineShortage) return "Shortage";
  const anyShortage = lines.some((l) => l.shortageQty > 0);
  if (anyShortage) return "Partial";
  return "Ready";
}
