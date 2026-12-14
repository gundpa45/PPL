import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { app } from "../../src/app.js";
import { pool } from "../../src/db/pool.js";

const runPgE2e = process.env.RUN_PG_TESTS === "true";

describe("PostgreSQL End-to-End ERP Workflow", { skip: !runPgE2e }, () => {
  let server: Server;
  let baseUrl: string;

  before(async () => {
    await new Promise<void>((resolve) => {
      server = app.listen(0, "127.0.0.1", () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
    await pool.end();
  });

  async function loginAs(email: string, password: string): Promise<string> {
    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Auth-Mode": "bearer",
      },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { data: { accessToken: string } };
    return body.data.accessToken;
  }

  it("enforces RBAC and completes full Manual Order -> Execution -> Quality -> Handover -> Audit trail", async () => {
    const password = process.env.SEED_USER_PASSWORD || "TalentEdge@2026!";
    const pmToken = await loginAs("r.deshmukh@talentedge-erp.local", password);
    const opToken = await loginAs("v.pawar@talentedge-erp.local", password);
    const qiToken = await loginAs("a.joshi@talentedge-erp.local", password);

    // 1. Operator cannot create manual orders (403)
    const deniedOrderRes = await fetch(`${baseUrl}/api/v1/orders/manual`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${opToken}`,
      },
      body: JSON.stringify({
        salesOrderRef: "SO-2026-8841",
        productCode: "PRD-VH-A2",
        targetQty: 50,
        startDate: "2026-12-10",
        dueDate: "2026-12-20",
        priority: "Normal",
        assignedSupervisor: "Meera Kulkarni",
      }),
    });
    assert.equal(deniedOrderRes.status, 403);

    // 2. Production Manager creates manual order
    const createOrderRes = await fetch(`${baseUrl}/api/v1/orders/manual`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${pmToken}`,
      },
      body: JSON.stringify({
        salesOrderRef: "SO-2026-8841",
        productCode: "PRD-VH-A2",
        targetQty: 40,
        startDate: "2026-12-10",
        dueDate: "2026-12-20",
        priority: "High",
        assignedSupervisor: "Meera Kulkarni",
      }),
    });
    assert.equal(createOrderRes.status, 201);
    const orderPayload = (await createOrderRes.json()) as { data: { id: string } };
    const orderId = orderPayload.data.id;

    // 3. Fetch order details and start first operation
    const detailRes = await fetch(`${baseUrl}/api/v1/orders/${orderId}`, {
      headers: { Authorization: `Bearer ${pmToken}` },
    });
    assert.equal(detailRes.status, 200);
    const detailBody = (await detailRes.json()) as {
      data: { operations: Array<{ id: string; operationCode: string }> };
    };
    const firstOp = detailBody.data.operations[0]!;

    const startRes = await fetch(
      `${baseUrl}/api/v1/execution/operations/${firstOp.id}/transition`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${pmToken}`,
        },
        body: JSON.stringify({ action: "START", remarks: "Starting E2E batch" }),
      },
    );
    assert.equal(startRes.status, 200);

    // 4. Operator records 30 units output
    const outRes = await fetch(
      `${baseUrl}/api/v1/execution/operations/${firstOp.id}/output`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${opToken}`,
        },
        body: JSON.stringify({ outputQty: 30, remarks: "Shift 1 output" }),
      },
    );
    assert.equal(outRes.status, 201);

    // 5. Quality Inspector records inspection (25 accepted, 5 rejected, 5 rework)
    const inspRes = await fetch(`${baseUrl}/api/v1/quality/inspections`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${qiToken}`,
      },
      body: JSON.stringify({
        orderId,
        operationCode: firstOp.operationCode,
        parameterSummary: "Bore & Thread Dimensional Check",
        inspectedQty: 30,
        acceptedQty: 25,
        rejectedQty: 5,
        reworkQty: 5,
        defectCategory: "Dimensional Out-of-Tolerance",
        remarks: "5 units require honing",
      }),
    });
    assert.equal(inspRes.status, 201);

    // 6. Production Manager submits 20 units handover (exceeding 25 fails 422)
    const badHandoverRes = await fetch(`${baseUrl}/api/v1/handover`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${pmToken}`,
      },
      body: JSON.stringify({ orderId, handoverQty: 26, remarks: "Too many" }),
    });
    assert.equal(badHandoverRes.status, 422);

    const goodHandoverRes = await fetch(`${baseUrl}/api/v1/handover`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${pmToken}`,
      },
      body: JSON.stringify({ orderId, handoverQty: 20, remarks: "Batch 1 handover" }),
    });
    assert.equal(goodHandoverRes.status, 201);
  });

  it("enforces Sales Order verification before Production Order release and records audit history", async () => {
    const password = process.env.SEED_USER_PASSWORD || "TalentEdge@2026!";
    const pmToken = await loginAs("r.deshmukh@talentedge-erp.local", password);
    const opToken = await loginAs("v.pawar@talentedge-erp.local", password);
    const salesOrderRef = `SO-E2E-${Date.now().toString().slice(-6)}`;
    let createdOrderId: string | null = null;

    try {
      // 1. Push a newly Confirmed Sales Order from Sales & CRM
      const inboundRes = await fetch(`${baseUrl}/api/v1/sales-orders/inbound`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${pmToken}`,
        },
        body: JSON.stringify({
          salesOrderRef,
          customerName: "Apex Automation E2E",
          productCode: "PRD-VH-A2",
          orderedQty: 45,
          promisedDate: "2026-12-28",
          remarks: "Confirmed SO pushed from Sales & CRM for feasibility check",
        }),
      });
      assert.equal(inboundRes.status, 201);
      const inboundBody = (await inboundRes.json()) as {
        data: { salesOrderRef: string; verificationStatus: string };
      };
      assert.equal(inboundBody.data.salesOrderRef, salesOrderRef);
      assert.equal(inboundBody.data.verificationStatus, "Pending Verification");

      // 2. Manual Production Order release must fail (422) until Sales Order is Verified
      const blockedReleaseRes = await fetch(`${baseUrl}/api/v1/orders/manual`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${pmToken}`,
        },
        body: JSON.stringify({
          salesOrderRef,
          productCode: "PRD-VH-A2",
          targetQty: 45,
          startDate: "2026-12-16",
          dueDate: "2026-12-24",
          priority: "Normal",
          assignedSupervisor: "Meera Kulkarni",
        }),
      });
      assert.equal(blockedReleaseRes.status, 422);

      // 3. Operator cannot verify Sales Orders (403)
      const opVerifyRes = await fetch(`${baseUrl}/api/v1/sales-orders/${salesOrderRef}/verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${opToken}`,
        },
        body: JSON.stringify({ decision: "Verified", remarks: "Attempt by operator" }),
      });
      assert.equal(opVerifyRes.status, 403);

      // 4. Manager holds for clarification first, then approves verification
      const holdRes = await fetch(`${baseUrl}/api/v1/sales-orders/${salesOrderRef}/verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${pmToken}`,
        },
        body: JSON.stringify({
          decision: "Clarification Requested",
          remarks: "Confirm packaging spec with Sales",
        }),
      });
      assert.equal(holdRes.status, 200);

      const verifyRes = await fetch(`${baseUrl}/api/v1/sales-orders/${salesOrderRef}/verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${pmToken}`,
        },
        body: JSON.stringify({
          decision: "Verified",
          remarks: "Packaging spec confirmed; BOM and CNC capacity verified.",
        }),
      });
      assert.equal(verifyRes.status, 200);

      // 5. Verified Sales Order can now release a Production Order (201)
      const releaseRes = await fetch(`${baseUrl}/api/v1/orders/manual`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${pmToken}`,
        },
        body: JSON.stringify({
          salesOrderRef,
          productCode: "PRD-VH-A2",
          targetQty: 45,
          startDate: "2026-12-16",
          dueDate: "2026-12-24",
          priority: "High",
          assignedSupervisor: "Meera Kulkarni",
        }),
      });
      assert.equal(releaseRes.status, 201);
      const releaseBody = (await releaseRes.json()) as { data: { id: string } };
      createdOrderId = releaseBody.data.id;

      // 6. Order detail & SO verification detail reflect verification metadata and history
      const orderDetailRes = await fetch(`${baseUrl}/api/v1/orders/${createdOrderId}`, {
        headers: { Authorization: `Bearer ${pmToken}` },
      });
      assert.equal(orderDetailRes.status, 200);
      const orderDetailBody = (await orderDetailRes.json()) as {
        data: { salesOrderVerification?: { verificationStatus: string } };
      };
      assert.equal(orderDetailBody.data.salesOrderVerification?.verificationStatus, "Verified");

      const soDetailRes = await fetch(`${baseUrl}/api/v1/sales-orders/${salesOrderRef}`, {
        headers: { Authorization: `Bearer ${pmToken}` },
      });
      assert.equal(soDetailRes.status, 200);
      const soDetailBody = (await soDetailRes.json()) as {
        data: {
          salesOrder: { salesStatus: string; verificationStatus: string; linkedOrdersCount: number };
          bomLines: Array<{ materialCode: string }>;
          history: Array<{ action: string }>;
        };
      };
      assert.equal(soDetailBody.data.salesOrder.salesStatus, "In Production");
      assert.equal(soDetailBody.data.salesOrder.verificationStatus, "Verified");
      assert.equal(soDetailBody.data.salesOrder.linkedOrdersCount, 1);
      assert.ok(soDetailBody.data.bomLines.length >= 1);
      assert.ok(soDetailBody.data.history.some((h) => h.action === "Verified"));
    } finally {
      if (createdOrderId) {
        await pool.query("DELETE FROM production_orders WHERE id = $1", [createdOrderId]);
      }
      await pool.query("DELETE FROM shared_sales_orders WHERE sales_order_ref = $1", [salesOrderRef]);
    }
  });
});
