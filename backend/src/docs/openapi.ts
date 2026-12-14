import { Router } from "express";

export const openApiSpec = {
  openapi: "3.1.0",
  info: {
    title: "TalentEdge Infinity ERP — Production Module API",
    version: "1.0.0",
    description:
      "Production-grade REST API for Manufacturing Execution, Production Orders, Quality & Rework, Shop Floor Issues, Finished Goods Handover, Production Masters, and Operational Reports.",
  },
  servers: [{ url: "/api/v1", description: "API v1" }],
  components: {
    securitySchemes: {
      cookieAuth: { type: "apiKey", in: "cookie", name: "sid" },
      bearerAuth: { type: "http", scheme: "bearer" },
    },
  },
  security: [{ cookieAuth: [] }, { bearerAuth: [] }],
  paths: {
    "/auth/login": {
      post: { tags: ["Auth"], summary: "Authenticate user and start PostgreSQL session" },
    },
    "/auth/register": {
      post: { tags: ["Auth"], summary: "Register new operator account and start session" },
    },
    "/auth/logout": {
      post: { tags: ["Auth"], summary: "Revoke active session" },
    },
    "/auth/me": {
      get: { tags: ["Auth"], summary: "Get current authenticated user, role, and permissions" },
    },
    "/auth/roles": {
      get: { tags: ["Auth"], summary: "List RBAC role definitions and permission matrix" },
    },
    "/dashboard/snapshot": {
      get: { tags: ["Dashboard"], summary: "Fetch live KPIs, status breakdown, trends, and alerts" },
    },
    "/references": {
      get: { tags: ["References"], summary: "Get read-only Shared ERP Products and Confirmed Sales Orders" },
    },
    "/sales-orders": {
      get: {
        tags: ["Sales Orders"],
        summary: "List Sales Orders received from Sales & CRM with BOM, routing, and SCM feasibility status",
      },
    },
    "/sales-orders/inbound": {
      post: {
        tags: ["Sales Orders"],
        summary: "Receive or simulate a confirmed Sales Order pushed from Sales & CRM for Production verification",
      },
    },
    "/sales-orders/{salesOrderRef}": {
      get: {
        tags: ["Sales Orders"],
        summary: "Get Sales Order verification details, BOM material feasibility breakdown, linked orders, and audit trail",
      },
    },
    "/sales-orders/{salesOrderRef}/verify": {
      post: {
        tags: ["Sales Orders"],
        summary: "Verify, request clarification on, or reject a Sales Order received from Sales & CRM",
      },
    },
    "/orders": {
      get: { tags: ["Orders"], summary: "List, search, filter, sort, and paginate production orders" },
    },
    "/orders/manual": {
      post: { tags: ["Orders"], summary: "Create and release a controlled manual production order" },
    },
    "/orders/{orderId}": {
      get: { tags: ["Orders"], summary: "Get comprehensive production order details, BOM, SCM readiness, ops, and history" },
    },
    "/orders/{orderId}/materials/{materialId}/requests": {
      post: { tags: ["Orders"], summary: "Submit material replenishment request to SCM" },
    },
    "/execution/workspace": {
      get: { tags: ["Execution"], summary: "Load execution orders, operations, history, and active downtime reasons" },
    },
    "/execution/operations/{operationId}/transition": {
      post: { tags: ["Execution"], summary: "Transition operation status (START, PAUSE, RESUME, COMPLETE)" },
    },
    "/execution/operations/{operationId}/output": {
      post: { tags: ["Execution"], summary: "Record production output quantity with remaining bounds validation" },
    },
    "/quality/workspace": {
      get: { tags: ["Quality"], summary: "Load quality inspections, orders, operations, parameters, and defect masters" },
    },
    "/quality/inspections": {
      post: { tags: ["Quality"], summary: "Record quality inspection and update order quality aggregates" },
    },
    "/quality/inspections/{inspectionId}/rework": {
      patch: { tags: ["Quality"], summary: "Update rework status or finalize reinspection outcome" },
    },
    "/issues/workspace": {
      get: { tags: ["Issues"], summary: "Load production issues, orders, operations, and downtime reasons" },
    },
    "/issues": {
      post: { tags: ["Issues"], summary: "Report a new shop floor production issue" },
    },
    "/issues/{issueId}/status": {
      patch: { tags: ["Issues"], summary: "Update or resolve a production issue" },
    },
    "/handover/workspace": {
      get: { tags: ["Handover"], summary: "Load finished goods handovers and eligible production orders" },
    },
    "/handover": {
      post: { tags: ["Handover"], summary: "Submit accepted finished goods handover to SCM" },
    },
    "/handover/{handoverId}/scm-receipt": {
      patch: { tags: ["Handover"], summary: "Acknowledge SCM receipt status and GRN reference" },
    },
    "/masters": {
      get: { tags: ["Masters"], summary: "Fetch all 6 Production-owned masters and shared product references" },
    },
    "/masters/{masterType}/{id}/status": {
      patch: { tags: ["Masters"], summary: "Activate or deactivate a Production master record" },
    },
    "/reports/dataset": {
      get: { tags: ["Reports"], summary: "Fetch filtered dataset for operational reports" },
    },
    "/reports/{reportType}": {
      get: { tags: ["Reports"], summary: "Generate specific operational report in JSON or RFC-4180 CSV (?format=csv)" },
    },
  },
} as const;

export const docsRouter = Router();

docsRouter.get("/openapi.json", (_req, res) => {
  res.json(openApiSpec);
});

docsRouter.get("/docs", (_req, res) => {
  const rows = Object.entries(openApiSpec.paths)
    .flatMap(([path, methods]) =>
      Object.entries(methods).map(
        ([method, meta]) =>
          `<tr><td><code>${method.toUpperCase()}</code></td><td><code>/api/v1${path}</code></td><td>${meta.tags.join(", ")}</td><td>${meta.summary}</td></tr>`,
      ),
    )
    .join("\n");

  res.type("html").send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>TalentEdge Production API Docs</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 2rem auto; max-width: 980px; color: #0f172a; line-height: 1.5; padding: 0 1rem; }
    h1 { color: #082850; margin-bottom: 0.25rem; }
    .sub { color: #475569; margin-bottom: 1.5rem; }
    a { color: #0f766e; font-weight: 600; }
    table { width: 100%; border-collapse: collapse; margin-top: 1rem; font-size: 0.9rem; }
    th, td { border-bottom: 1px solid #e2e8f0; text-align: left; padding: 0.6rem 0.75rem; }
    th { background: #f8fafc; color: #334155; }
    code { background: #f1f5f9; padding: 0.15rem 0.35rem; border-radius: 4px; font-size: 0.85em; }
  </style>
</head>
<body>
  <h1>TalentEdge Infinity ERP — Production API v1</h1>
  <p class="sub">OpenAPI 3.1 Spec: <a href="/api/v1/openapi.json">/api/v1/openapi.json</a></p>
  <table>
    <thead><tr><th>Method</th><th>Endpoint</th><th>Module</th><th>Description</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
</body>
</html>`);
});
