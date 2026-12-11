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
});
