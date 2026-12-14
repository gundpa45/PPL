import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { app } from "../../src/app.js";
import { pool } from "../../src/db/pool.js";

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

describe("HTTP API Contract, Security & Error Envelope", () => {
  it("GET /health returns 200 ok with X-Request-Id header", async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);
    assert.ok(res.headers.get("x-request-id"));
    const body = (await res.json()) as { status: string; service: string };
    assert.equal(body.status, "ok");
    assert.equal(body.service, "talentedge-production-api");
  });

  it("serves OpenAPI 3.1 spec and HTML docs", async () => {
    const specRes = await fetch(`${baseUrl}/api/v1/openapi.json`);
    assert.equal(specRes.status, 200);
    const spec = (await specRes.json()) as { openapi: string; paths: Record<string, unknown> };
    assert.equal(spec.openapi, "3.1.0");
    assert.ok(spec.paths["/orders/manual"]);
    assert.ok(spec.paths["/sales-orders"]);
    assert.ok(spec.paths["/sales-orders/inbound"]);
    assert.ok(spec.paths["/sales-orders/{salesOrderRef}/verify"]);
    assert.ok(spec.paths["/execution/operations/{operationId}/output"]);

    const docsRes = await fetch(`${baseUrl}/api/v1/docs`);
    assert.equal(docsRes.status, 200);
    const html = await docsRes.text();
    assert.match(html, /TalentEdge Infinity ERP/);
  });

  it("rejects unauthenticated access to protected ERP routes with 401", async () => {
    const endpoints = [
      "/api/v1/dashboard/snapshot",
      "/api/v1/sales-orders",
      "/api/v1/sales-orders/SO-2026-8874",
      "/api/v1/orders",
      "/api/v1/execution/workspace",
      "/api/v1/quality/workspace",
      "/api/v1/issues/workspace",
      "/api/v1/handover/workspace",
      "/api/v1/masters",
      "/api/v1/reports/dataset",
    ];
    for (const path of endpoints) {
      const res = await fetch(`${baseUrl}${path}`);
      assert.equal(res.status, 401, `Expected 401 for ${path}`);
      const payload = (await res.json()) as { error: { code: string } };
      assert.equal(payload.error.code, "UNAUTHENTICATED");
    }

    const unauthVerify = await fetch(`${baseUrl}/api/v1/sales-orders/SO-2026-8874/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ decision: "Verified", remarks: "Check" }),
    });
    assert.equal(unauthVerify.status, 401);
  });

  it("allows configured CORS preflight with credentials and X-Auth-Mode header", async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:5173",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Content-Type, Authorization, X-Auth-Mode",
      },
    });
    assert.equal(res.status, 204);
    assert.equal(res.headers.get("access-control-allow-origin"), "http://localhost:5173");
    assert.equal(res.headers.get("access-control-allow-credentials"), "true");
    assert.match(res.headers.get("access-control-allow-headers") || "", /X-Auth-Mode/i);
  });

  it("blocks disallowed browser Origin on mutating requests", async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil.example.com",
      },
      body: JSON.stringify({ email: "user@example.com", password: "password12345" }),
    });
    assert.equal(res.status, 403);
    const payload = (await res.json()) as { error: { code: string } };
    assert.equal(payload.error.code, "ORIGIN_NOT_ALLOWED");
  });

  it("returns structured 400 VALIDATION_ERROR on invalid auth input", async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "bad-email", password: "short", fullName: "A" }),
    });
    assert.equal(res.status, 400);
    const payload = (await res.json()) as {
      error: { code: string; details: Array<{ path: string; message: string }> };
    };
    assert.equal(payload.error.code, "VALIDATION_ERROR");
    assert.ok(payload.error.details.length >= 2);
  });

  it("returns 400 INVALID_JSON on malformed JSON payload", async () => {
    const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad-json",
    });
    assert.equal(res.status, 400);
    const payload = (await res.json()) as { error: { code: string } };
    assert.equal(payload.error.code, "INVALID_JSON");
  });

  it("returns 404 NOT_FOUND on unknown routes", async () => {
    const res = await fetch(`${baseUrl}/api/v1/non-existent-endpoint`);
    assert.equal(res.status, 404);
    const payload = (await res.json()) as { error: { code: string } };
    assert.equal(payload.error.code, "NOT_FOUND");
  });
});
