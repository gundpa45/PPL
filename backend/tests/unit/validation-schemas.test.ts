import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { transitionOperationSchema } from "../../src/features/execution/execution.validation.js";
import { updateIssueStatusSchema } from "../../src/features/issues/issues.validation.js";
import { routingMasterSchema } from "../../src/features/masters/masters.validation.js";
import { createManualOrderSchema } from "../../src/features/orders/orders.validation.js";
import { createInspectionSchema } from "../../src/features/quality/quality.validation.js";
import {
  inboundSalesOrderSchema,
  verifySalesOrderSchema,
} from "../../src/features/sales-orders/sales-orders.validation.js";

describe("Zod Request Validation Schemas", () => {
  it("validates manual order date ordering and positive integer quantity", () => {
    const invalidDate = createManualOrderSchema.safeParse({
      salesOrderRef: "SO-2026-8841",
      productCode: "PRD-VH-A2",
      targetQty: 100,
      startDate: "2026-12-15",
      dueDate: "2026-12-10",
      priority: "High",
      assignedSupervisor: "Meera Kulkarni",
    });
    assert.equal(invalidDate.success, false);

    const valid = createManualOrderSchema.safeParse({
      salesOrderRef: "SO-2026-8841",
      productCode: "prd-vh-a2",
      targetQty: "250",
      startDate: "2026-12-10",
      dueDate: "2026-12-15",
      priority: "High",
      assignedSupervisor: "Meera Kulkarni",
    });
    assert.equal(valid.success, true);
    if (valid.success) {
      assert.equal(valid.data.productCode, "PRD-VH-A2");
      assert.equal(valid.data.targetQty, 250);
    }
  });

  it("requires pause reason and remarks when action is PAUSE", () => {
    const missingPauseMeta = transitionOperationSchema.safeParse({
      action: "PAUSE",
      remarks: "",
    });
    assert.equal(missingPauseMeta.success, false);

    const validPause = transitionOperationSchema.safeParse({
      action: "PAUSE",
      reason: "Tool Wear",
      remarks: "Replacing carbide insert",
    });
    assert.equal(validPause.success, true);
  });

  it("enforces quality inspection bounds and defect category requirement", () => {
    const orderUuid = "55555555-5555-4555-8555-555555555501";

    const overInspected = createInspectionSchema.safeParse({
      orderId: orderUuid,
      operationCode: "OP-MCH",
      parameterSummary: "Bore check",
      inspectedQty: 50,
      acceptedQty: 45,
      rejectedQty: 10,
      reworkQty: 0,
      defectCategory: "Dimensional",
      remarks: "Checked",
    });
    assert.equal(overInspected.success, false);

    const missingDefect = createInspectionSchema.safeParse({
      orderId: orderUuid,
      operationCode: "OP-MCH",
      parameterSummary: "Bore check",
      inspectedQty: 50,
      acceptedQty: 48,
      rejectedQty: 2,
      reworkQty: 1,
      defectCategory: "None",
      remarks: "Checked",
    });
    assert.equal(missingDefect.success, false);

    const reworkExceedsRejected = createInspectionSchema.safeParse({
      orderId: orderUuid,
      operationCode: "OP-MCH",
      parameterSummary: "Bore check",
      inspectedQty: 50,
      acceptedQty: 48,
      rejectedQty: 2,
      reworkQty: 3,
      defectCategory: "Dimensional",
      remarks: "Checked",
    });
    assert.equal(reworkExceedsRejected.success, false);
  });

  it("requires resolution remarks when resolving a production issue", () => {
    const missingRemarks = updateIssueStatusSchema.safeParse({
      status: "Resolved",
      resolutionRemarks: "  ",
    });
    assert.equal(missingRemarks.success, false);

    const valid = updateIssueStatusSchema.safeParse({
      status: "Resolved",
      resolutionRemarks: "Replaced nozzle and recalibrated.",
    });
    assert.equal(valid.success, true);
  });

  it("requires at least one step on Routing Master", () => {
    const emptySteps = routingMasterSchema.safeParse({
      code: "RT-NEW-01",
      productCode: "PRD-VH-A2",
      name: "Test Routing",
      steps: [],
      status: "Active",
    });
    assert.equal(emptySteps.success, false);
  });

  it("validates inbound sales orders and verification decisions", () => {
    const missingRemarksOnReject = verifySalesOrderSchema.safeParse({
      decision: "Rejected",
      remarks: "  ",
    });
    assert.equal(missingRemarksOnReject.success, false);

    const validVerify = verifySalesOrderSchema.safeParse({
      decision: "Verified",
      remarks: "BOM and stock verified.",
    });
    assert.equal(validVerify.success, true);

    const validInbound = inboundSalesOrderSchema.safeParse({
      salesOrderRef: " so-2026-9001 ",
      customerName: "Delta Fluidic Drives",
      productCode: "prd-vh-a2",
      orderedQty: "100",
      promisedDate: "2026-12-28",
      remarks: "Sent from Sales & CRM",
    });
    assert.equal(validInbound.success, true);
    if (validInbound.success) {
      assert.equal(validInbound.data.salesOrderRef, "SO-2026-9001");
      assert.equal(validInbound.data.productCode, "PRD-VH-A2");
      assert.equal(validInbound.data.orderedQty, 100);
    }
  });
});
