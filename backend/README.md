# TalentEdge Infinity ERP — Production Module Backend

Industry-grade REST API built with **TypeScript (strict mode)**, **Express 5**, **PostgreSQL (`pg` + strict SQL migrations)**, **Zod validation**, **Pino structured logging**, and **PostgreSQL-enforced RBAC & transactional integrity**.

## Architecture & Module Layout

```text
backend/
  migrations/                     Ordered, checksum-verified SQL migrations (001..007)
  scripts/
    migrate.ts                    Advisory-locked idempotent migration runner
    seed.ts                       Idempotent dev/demo ERP seed script
    db-reset.ts                   Guarded non-production reset utility
  src/
    config/                       Zod-validated env config & domain constants
    db/                           PG pool, transaction helper (withTransaction), SQLSTATE mapper
    docs/                         OpenAPI 3.1 spec (/api/v1/openapi.json) & HTML docs (/api/v1/docs)
    errors/                       Typed AppError hierarchy
    features/
      auth/                       Session auth (HttpOnly cookie + Bearer), RBAC roles & permissions
      dashboard/                  KPI summary, status breakdown, output trends, live alerts
      references/                 Read-only Shared ERP Products, BOMs & Confirmed Sales Orders
      sales-orders/               Sales Order verification queue (Sales & CRM -> Production) & audit logs
      masters/                    CRUD + activation for all 6 Production-owned masters
      orders/                     Orders list/filter/sort/paginate, manual release, SCM requests
      execution/                  Operation state machine + output entry + audit logs
      quality/                    Quality inspections, defect tracking, rework & reinspection
      issues/                     Production floor issue reporting & resolution
      handover/                   Finished goods handover to SCM + SCM receipt updates
      reports/                    8 operational reports (JSON + RFC-4180 CSV export)
      health/                     Liveness (/health) & DB readiness (/health/ready)
      shared/                     Transactional order aggregate & audit-history helpers
    middleware/                   Request ID, Zod body/query/params validation, rate limiters, errors
    routes/                       /api/v1 router composition
  tests/
    unit/                         Pure business rules, validation schemas, error mappers
    integration/                  HTTP API tests & live PostgreSQL integration tests
```

## Database Rigor & Integrity Controls

- **Concurrency-safe sequences** (`PO-YYYY-NNNN`, `QC-YYYY-NNNN`, `ISS-YYYY-NNNN`, `FGH-YYYY-NNNN`, `SCM-REQ-NNN`).
- **Row-level locking** (`SELECT ... FOR UPDATE`) inside ACID transactions for output recording, quality inspection, rework reinspection, and finished goods handover.
- **Engine-level `CHECK` constraints**:
  - `produced_qty <= target_qty`
  - `accepted_qty + rejected_qty <= produced_qty`
  - `rework_qty <= rejected_qty`
  - `handed_over_qty <= accepted_qty`
  - `due_date >= start_date`
  - Paused operations require a non-empty `pause_reason`; resolved issues require `resolution_remarks` and `resolved_at`.
- **Triggers & Views**:
  - Automatic `updated_at` triggers across mutable tables.
  - Append-only immutability triggers blocking updates on `order_history_events` and `production_output_logs`.
  - Automatic `material_readiness` synchronization on `order_materials` mutations.
  - Analytical views `v_order_operational_summary` and `v_daily_output_trend`.

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and configure your PostgreSQL `DATABASE_URL` and `CORS_ORIGIN`.
3. Create the database in PostgreSQL (for example `talentedge_production`).
4. Run migrations & seed demo data:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
5. Start the API server:
   ```bash
   npm run dev
   ```
   - API base: `http://localhost:4000/api/v1`
   - Docs UI: `http://localhost:4000/api/v1/docs`
   - OpenAPI JSON: `http://localhost:4000/api/v1/openapi.json`
   - Health & DB readiness: `GET /health` and `GET /health/ready`

## Seeded ERP Accounts (Development Only)

Default password from `SEED_USER_PASSWORD` (defaults to `TalentEdge@2026!`):

| Email | Role | Department |
| --- | --- | --- |
| `r.deshmukh@talentedge-erp.local` | `PRODUCTION_MANAGER` | Production Management |
| `m.kulkarni@talentedge-erp.local` | `PRODUCTION_SUPERVISOR` | Shop Floor Supervision |
| `v.pawar@talentedge-erp.local` | `OPERATOR` | Manufacturing Floor |
| `a.joshi@talentedge-erp.local` | `QUALITY_INSPECTOR` | Quality Assurance |

## Verification & Production Scripts

```bash
npm run typecheck
npm run build
npm run test:unit
npm test
npm run db:migrate:prod   # Runs compiled dist/scripts/migrate.js (used by Render)
npm run db:seed:prod      # Runs compiled dist/scripts/seed.js
```

## Production Environment Variables (Render)

Set `NODE_ENV=production`, `TRUST_PROXY=true`, `COOKIE_SAME_SITE=none`, `ALLOW_PUBLIC_REGISTRATION=false`, `ENABLE_API_DOCS=false`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, and `CORS_ORIGIN=https://<your-frontend>.vercel.app`. See root [render.yaml](../render.yaml).
