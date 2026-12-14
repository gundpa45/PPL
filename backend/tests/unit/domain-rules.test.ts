import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mapPgErrorToAppError } from "../../src/db/errors.js";
import {
  ConflictError,
  ForbiddenError,
  UnprocessableEntityError,
} from "../../src/errors/app-error.js";
import {
  assertOperationActionPermission,
  resolveOperationTransition,
  validateOutputEntry,
} from "../../src/features/execution/execution.rules.js";
import { assertHandoverWithinAcceptedBalance } from "../../src/features/handover/handover.rules.js";
import { assertValidIssueTransition } from "../../src/features/issues/issues.rules.js";
import {
  assertOrderQualityCapacity,
  assertValidReworkTransition,
  deriveInspectionOutcome,
} from "../../src/features/quality/quality.rules.js";
import {
  assertSalesOrderCanBeVerified,
  computeSalesOrderMaterialFeasibility,
} from "../../src/features/sales-orders/sales-orders.rules.js";
import { serializeReportToCsv } from "../../src/features/reports/reports.repository.js";
import { formatDocumentCode } from "../../src/utils/sequence.js";

describe("Execution Rules & State Machine", () => {
  it("allows valid operation lifecycle transitions", () => {
    const started = resolveOperationTransition("Not Started", { action: "START", remarks: "" });
    assert.equal(started.nextStatus, "In Progress");
    assert.equal(started.requiredPermission, "execution:start_pause_resume");

    const paused = resolveOperationTransition("In Progress", {
      action: "PAUSE",
      reason: "Tool Wear",
      remarks: "Changing insert",
    });
    assert.equal(paused.nextStatus, "Paused");
    assert.equal(paused.pauseReason, "Tool Wear");

    const resumed = resolveOperationTransition("Paused", { action: "RESUME", remarks: "" });
    assert.equal(resumed.nextStatus, "In Progress");
    assert.equal(resumed.pauseReason, null);

    const completed = resolveOperationTransition("In Progress", { action: "COMPLETE", remarks: "" });
    assert.equal(completed.nextStatus, "Completed");
    assert.equal(completed.requiredPermission, "execution:complete_operation");
  });

  it("rejects invalid operation transitions", () => {
    assert.throws(
      () => resolveOperationTransition("Not Started", { action: "COMPLETE", remarks: "" }),
      UnprocessableEntityError,
    );
    assert.throws(
      () => resolveOperationTransition("Paused", { action: "START", remarks: "" }),
      UnprocessableEntityError,
    );
    assert.throws(
      () => resolveOperationTransition("Completed", { action: "RESUME", remarks: "" }),
      UnprocessableEntityError,
    );
  });

  it("enforces RBAC permission for operation actions", () => {
    assert.throws(
      () => assertOperationActionPermission(["execution:record_output"], "execution:start_pause_resume", "Operator"),
      ForbiddenError,
    );
  });

  it("enforces output bounds (Remaining = Target - Produced)", () => {
    assert.doesNotThrow(() => validateOutputEntry("In Progress", 400, 310, 90));
    assert.throws(() => validateOutputEntry("Paused", 400, 310, 10), UnprocessableEntityError);
    assert.throws(() => validateOutputEntry("In Progress", 400, 310, 91), UnprocessableEntityError);
    assert.throws(() => validateOutputEntry("In Progress", 400, 310, 0), UnprocessableEntityError);
  });
});

describe("Quality, Issues & Handover Rules", () => {
  it("derives inspection status and enforces uninspected produced capacity", () => {
    assert.deepEqual(deriveInspectionOutcome(100, 0, 0), { status: "Passed", reworkStatus: "None" });
    assert.deepEqual(deriveInspectionOutcome(90, 10, 5), {
      status: "Partial Hold",
      reworkStatus: "Pending Rework",
    });
    assert.deepEqual(deriveInspectionOutcome(0, 10, 0), { status: "Rejected", reworkStatus: "None" });

    assert.doesNotThrow(() => assertOrderQualityCapacity("PO-2026-0104", 310, 260, 10, 35, 5));
    assert.throws(
      () => assertOrderQualityCapacity("PO-2026-0104", 310, 260, 10, 36, 5),
      UnprocessableEntityError,
    );
  });

  it("enforces rework transitions", () => {
    assert.equal(assertValidReworkTransition("Pending Rework", "In Rework"), false);
    assert.equal(assertValidReworkTransition("In Rework", "Reinspected - Accepted"), true);
    assert.throws(
      () => assertValidReworkTransition("Reinspected - Accepted", "In Rework"),
      UnprocessableEntityError,
    );
  });

  it("enforces issue transition rules", () => {
    assert.doesNotThrow(() => assertValidIssueTransition("Open", "In Progress"));
    assert.doesNotThrow(() => assertValidIssueTransition("In Progress", "Resolved"));
    assert.throws(() => assertValidIssueTransition("Resolved", "In Progress"), UnprocessableEntityError);
  });

  it("enforces handover balance bounds", () => {
    assert.equal(assertHandoverWithinAcceptedBalance(260, 180, 80), 80);
    assert.throws(() => assertHandoverWithinAcceptedBalance(260, 180, 81), UnprocessableEntityError);
  });
});

describe("Sales Order Verification Rules", () => {
  it("blocks verification on cancelled orders, inactive products, or missing rejection remarks", () => {
    assert.doesNotThrow(() =>
      assertSalesOrderCanBeVerified({
        salesOrderRef: "SO-2026-8874",
        salesStatus: "Confirmed",
        productIsActive: true,
        decision: "Verified",
        remarks: "",
      }),
    );

    assert.throws(
      () =>
        assertSalesOrderCanBeVerified({
          salesOrderRef: "SO-2026-8874",
          salesStatus: "Cancelled",
          productIsActive: true,
          decision: "Verified",
          remarks: "Approved",
        }),
      UnprocessableEntityError,
    );

    assert.throws(
      () =>
        assertSalesOrderCanBeVerified({
          salesOrderRef: "SO-2026-8874",
          salesStatus: "Confirmed",
          productIsActive: false,
          decision: "Verified",
          remarks: "Approved",
        }),
      UnprocessableEntityError,
    );

    assert.throws(
      () =>
        assertSalesOrderCanBeVerified({
          salesOrderRef: "SO-2026-8874",
          salesStatus: "Confirmed",
          productIsActive: true,
          decision: "Clarification Requested",
          remarks: "   ",
        }),
      UnprocessableEntityError,
    );
  });

  it("derives BOM material feasibility across Ready, Partial, and Shortage states", () => {
    assert.equal(
      computeSalesOrderMaterialFeasibility([
        {
          materialCode: "RM-DI-400",
          materialName: "Ductile Iron Casting",
          uom: "Pcs",
          requiredQty: 150,
          availableInScm: 440,
          shortageQty: 0,
        },
      ]),
      "Ready",
    );

    assert.equal(
      computeSalesOrderMaterialFeasibility([
        {
          materialCode: "RM-CRCA-16",
          materialName: "CRCA Sheet",
          uom: "Sheets",
          requiredQty: 220,
          availableInScm: 140,
          shortageQty: 80,
        },
      ]),
      "Partial",
    );

    assert.equal(
      computeSalesOrderMaterialFeasibility([
        {
          materialCode: "RM-CRCA-16",
          materialName: "CRCA Sheet",
          uom: "Sheets",
          requiredQty: 220,
          availableInScm: 0,
          shortageQty: 220,
        },
      ]),
      "Shortage",
    );
  });
});

describe("DB Error Mapping, Sequences & CSV Export", () => {
  it("maps PostgreSQL SQLSTATE codes to semantic HTTP errors", () => {
    const dup = mapPgErrorToAppError({ code: "23505", constraint: "operation_masters_code_key" });
    assert.ok(dup instanceof ConflictError);
    assert.equal(dup.statusCode, 409);

    const chk = mapPgErrorToAppError({
      code: "23514",
      constraint: "production_orders_handover_bounds_chk",
    });
    assert.ok(chk instanceof UnprocessableEntityError);
    assert.equal(chk.statusCode, 422);
  });

  it("formats document sequence numbers consistently", () => {
    assert.equal(formatDocumentCode("ORDER", 120, 2026), "PO-2026-0120");
    assert.equal(formatDocumentCode("SCM_REQUEST", 925, 2026), "SCM-REQ-925");
    assert.equal(formatDocumentCode("HANDOVER", 311, 2026), "FGH-2026-0311");
  });

  it("exports RFC-4180 compliant CSV with escaped commas and quotes", () => {
    const result = serializeReportToCsv("order-wise", {
      orders: [
        {
          id: "1",
          orderNumber: "PO-2026-0104",
          salesOrderRef: "SO-2026-8841",
          customerName: "Apex",
          productCode: "PRD-VH-A2",
          productName: 'Valve "Special", Type A',
          uom: "Units",
          approvedBomRef: "BOM-104",
          bomRevision: "Rev B",
          specifications: "Specs",
          origin: "Planning",
          targetQty: 400,
          producedQty: 310,
          acceptedQty: 260,
          rejectedQty: 10,
          reworkQty: 6,
          handedOverQty: 180,
          startDate: "2026-12-01",
          dueDate: "2026-12-11",
          priority: "High",
          status: "Active",
          materialReadiness: "Ready",
          assignedSupervisor: "Meera",
        },
      ],
      dailyTrend: [],
      inspections: [],
      issues: [],
      handovers: [],
    });

    assert.equal(result.filename, "order-wise-production-report.csv");
    assert.match(result.csv, /"Valve ""Special"", Type A"/);
  });
});
