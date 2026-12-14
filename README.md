# TalentEdge Infinity ERP — Production Module

Full-stack **Production Management** module for **TalentEdge Infinity ERP Solutions**, built with **React 19 + TypeScript + Vite + Tailwind CSS**, an enterprise **Express 5 + TypeScript + Zod + Pino** REST API, and **Neon Lakebase Postgres 18** with strict database-level constraints, row-level locking, RBAC, and immutable audit trails.

> *"Plan Smarter. Coordinate Better. Deliver with Confidence."*  
> *"One Platform. Connected Operations. Better Business Management."*

---

## Documentation Index

| Document | Description |
| --- | --- |
| [docs/ARCHITECTURE_AND_FLOW.md](./docs/ARCHITECTURE_AND_FLOW.md) | End-to-end web workflow, auth lifecycle, state machines, and ERP boundaries |
| [docs/DATABASE_SCHEMA.md](./docs/DATABASE_SCHEMA.md) | PostgreSQL ER diagram, tables, `CHECK` constraints, sequences, triggers, and views |
| [docs/API_REFERENCE.md](./docs/API_REFERENCE.md) | REST API `/api/v1` endpoints, required permissions, error codes, and OpenAPI docs |
| [backend/README.md](./backend/README.md) | Backend architecture, scripts, and environment reference |
| [frontend/README.md](./frontend/README.md) | Frontend module breakdown and live/mock mode switching |

---

## Tech Stack

- **Frontend**: React 19, TypeScript 5.8, Vite 7, Tailwind CSS 4, React Router 7, React Hook Form + Zod, Axios, Recharts, Lucide Icons
- **Backend**: Node.js >= 22.18, Express 5, TypeScript 5.9 (strict mode + `exactOptionalPropertyTypes`), Zod 4, Pino structured logging, Helmet, CORS, `express-rate-limit`, `bcryptjs`
- **Database**: Neon Lakebase Postgres 18 (`pg` `node-postgres` pooled runtime + unpooled direct migrations)
- **Neon IaC & Tooling**: `neon.ts` (`@neon/config`, `@neon/env`)

---

## Repository Layout

```text
PPL/
├── README.md                       Project overview & quick start (this file)
├── package.json                    Root orchestration scripts (build, migrate, seed, test, dev)
├── neon.ts                         Neon branch & service policy configuration
├── .env.local                      Neon-managed DATABASE_URL / DATABASE_URL_UNPOOLED (gitignored)
├── docs/                           Detailed architecture, database, and API documentation
├── backend/
│   ├── migrations/                 Ordered, checksum-verified SQL migrations (001..007)
│   ├── scripts/                    migrate.ts, seed.ts, db-reset.ts
│   ├── src/
│   │   ├── config/                 Zod env loader & domain constants
│   │   ├── db/                     Pooled/direct PG pools, ACID transactions, SQLSTATE mapper
│   │   ├── docs/                   OpenAPI 3.1 JSON & HTML explorer
│   │   ├── errors/                 Typed AppError hierarchy
│   │   ├── features/               auth, dashboard, references, masters, orders, execution,
│   │   │                           quality, issues, handover, reports, health, shared
│   │   ├── middleware/             Request ID, Zod validation, rate limiters, error handler
│   │   └── routes/                 /api/v1 router composition
│   └── tests/                      Unit & HTTP/PostgreSQL integration tests
└── frontend/
    └── src/
        ├── components/             Auth login screen, common UI, dashboard widgets, layout
        ├── constants/              RBAC role/permission matrix & domain enums
        ├── context/                AuthContext (live session / mock preview) & ToastContext
        ├── pages/                  Dashboard, Orders, Execution, Quality, Issues, Handover, Masters, Reports
        └── services/               apiClient.ts & productionApi.ts
```

---

## Quick Start

### 1. Prerequisites
- Node.js `>= 22.18`
- A Neon PostgreSQL project (or PostgreSQL `>= 13`)

### 2. Configure Environment Variables
- Root `.env.local` (populated automatically by `neon deploy` / `neon env pull`) provides `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct).
- [backend/.env](./backend/.env) configures `PORT=4000`, `CORS_ORIGIN=http://localhost:5173`, `SESSION_TTL_DAYS=7`, `LOG_LEVEL=info` (see [backend/.env.example](./backend/.env.example)).
- [frontend/.env](./frontend/.env) sets `VITE_API_BASE_URL=http://localhost:4000` (see [frontend/.env.example](./frontend/.env.example)). When `VITE_API_BASE_URL` is omitted, the frontend automatically falls back to session mock mode.

### 3. Install, Migrate, Seed & Build
From the repository root:

```powershell
# Install dependencies (if not already installed)
npm --prefix backend install
npm --prefix frontend install

# Apply SQL migrations (uses DATABASE_URL_UNPOOLED) and seed ERP data
npm run db:migrate
npm run db:seed

# Typecheck and build both backend and frontend
npm run typecheck
npm run build
```

### 4. Run Locally
Start backend and frontend in two terminals:

```powershell
# Terminal 1 — Backend API (http://localhost:4000)
npm run dev:backend

# Terminal 2 — Frontend UI (http://localhost:5173)
npm run dev:frontend
```

Useful backend URLs:
- Frontend App: `http://localhost:5173`
- API Base: `http://localhost:4000/api/v1`
- API Docs (HTML): `http://localhost:4000/api/v1/docs`
- OpenAPI 3.1 Spec: `http://localhost:4000/api/v1/openapi.json`
- Health / DB Readiness: `http://localhost:4000/health` and `http://localhost:4000/health/ready`

### 5. Run Tests

```powershell
# Run unit & HTTP API contract tests
npm test

# Run full suite including live PostgreSQL End-to-End ERP Workflow tests
$env:RUN_PG_TESTS='true'; npm test
```

---

## Seeded Demo Login Accounts

All seeded demo accounts use the password **`TalentEdge@2026!`** (configurable via `SEED_USER_PASSWORD` before running `npm run db:seed`):

| Role | Name | Email | Primary Responsibilities |
| --- | --- | --- | --- |
| **Production Manager** | Rohan Deshmukh | `r.deshmukh@talentedge-erp.local` | Full operational access + Production Masters configuration |
| **Production Supervisor** | Meera Kulkarni | `m.kulkarni@talentedge-erp.local` | Manual orders, SCM material requests, operation control, output, issue resolution, handovers |
| **Operator** | Vikram Pawar | `v.pawar@talentedge-erp.local` | View orders/execution/quality, record output on `In Progress` ops, report floor issues |
| **Quality Inspector** | Ananya Joshi | `a.joshi@talentedge-erp.local` | Quality inspections, defect logging, rework & reinspection outcomes |

---

## End-to-End Web Flow

```mermaid
flowchart LR
  A["1. Shared ERP & Masters"] --> B["2. Production Orders"]
  B --> C["3. Production Execution"]
  C --> D["4. Quality & Rework"]
  C --> E["5. Production Issues"]
  D --> F["6. Finished Goods Handover"]
  B & C & D & E & F --> G["7. Dashboard & 8 Reports"]
```

1. **Production Masters (`/masters/*`)** — Production Manager configures Operation, Work Centre, Routing/Process, Quality Parameter, Defect Reason, and Status/Downtime Reason masters.
2. **Sales Order Verification & Production Orders (`/orders`, `/orders?tab=verification`, `/orders/:orderId`)** — Production Manager/Supervisor reviews Confirmed Sales Orders pushed from **Sales & CRM** (`Pending Verification`), inspects Engineering BOM, Routing, and SCM material feasibility, and marks each order **Verified** (unlocking Production Order release), **Clarification Requested**, or **Rejected**. Verified orders or Planning-released orders can then enter `/orders/:orderId` to track SCM material requests.
3. **Production Execution (`/execution`)** — Supervisor/Manager starts, pauses (with downtime reason), resumes, and completes operations; Operators/Supervisors log produced quantities (`Remaining = Target - Produced`).
4. **Quality & Rework (`/quality`)** — Quality Inspector records inspections (`Accepted + Rejected <= Inspected`), assigns defect categories, and drives rework items through `Pending Rework -> In Rework -> Reinspected (Accepted/Scrapped)`.
5. **Production Issues (`/issues`)** — Any shop floor user reports issues/downtime; Supervisor/Manager tracks (`In Progress`) and resolves (`Resolved` with mandatory resolution remarks).
6. **Finished Goods Handover (`/handover`)** — Supervisor/Manager submits accepted finished goods (`Available = Accepted - Handed Over`) to SCM staging (`Pending SCM Receipt`); SCM updates receipt status & GRN reference.
7. **Dashboard (`/`) & Reports (`/reports`)** — Live KPIs, order status breakdown, Planned vs. Actual daily output trend, operational alerts, and 8 filterable reports with JSON & RFC-4180 CSV export.

---

## Role-Based Access Control (RBAC) Summary

| Permission | Production Manager | Production Supervisor | Operator | Quality Inspector |
| --- | :---: | :---: | :---: | :---: |
| `dashboard:view`, `orders:view`, `quality:view`, `issues:view`, `issues:report` | Yes | Yes | Yes | Yes |
| `orders:verify_sales`, `orders:create_manual` | Yes | Yes | — | — |
| `execution:view`, `execution:record_output` | Yes | Yes | Yes | — |
| `execution:start_pause_resume`, `execution:complete_operation` | Yes | Yes | — | — |
| `quality:inspect`, `quality:rework` | — | — | — | Yes |
| `issues:resolve` | Yes | Yes | — | — |
| `handover:view` | Yes | Yes | — | Yes |
| `handover:submit` | Yes | Yes | — | — |
| `masters:view`, `reports:view` | Yes | Yes | — | Yes |
| `masters:manage` | Yes | — | — | — |

See [docs/API_REFERENCE.md](./docs/API_REFERENCE.md) for the exact endpoint-to-permission mapping.

---

## Deployment (Vercel Frontend + Render Backend + Neon Postgres)

The repository is configured for split deployment while keeping local development (`http://localhost:5173` + `http://localhost:4000`) unchanged:

### 1. Database Isolation (Keep Ongoing Development Safe)
- Keep your Neon `production` branch dedicated to deployed traffic.
- Create an isolated branch for ongoing feature development via Neon CLI:
  ```powershell
  neon checkout dev
  ```
- Keep local [backend/.env](./backend/.env) and [frontend/.env](./frontend/.env) pointed only to your dev branch and `http://localhost:*`.

### 2. Deploy Backend to Render
- Blueprint included at [render.yaml](./render.yaml) (`rootDir: backend`, `buildCommand: npm ci --include=dev && npm run build`, `startCommand: npm run db:migrate:prod && npm run start`, `healthCheckPath: /health/ready`).
- Set the following environment variables in Render Dashboard:
  - `DATABASE_URL` — Neon **pooled** (`-pooler`) `production` connection URL
  - `DATABASE_URL_UNPOOLED` — Neon **direct** `production` connection URL
  - `CORS_ORIGIN` — Exact Vercel URL(s), comma-separated (e.g. `https://your-app.vercel.app`)
  - `NODE_ENV=production`, `TRUST_PROXY=true`, `COOKIE_SAME_SITE=none`, `ALLOW_PUBLIC_REGISTRATION=false`, `ENABLE_API_DOCS=false`
- If deploying to a fresh unseeded Neon database, run once in Render Shell (and rotate passwords immediately afterward):
  ```bash
  npm run db:seed:prod
  ```

### 3. Deploy Frontend to Vercel
- Import the repository in Vercel with **Root Directory: `frontend`** ([frontend/vercel.json](./frontend/vercel.json) provides SPA fallback rewrites and security headers).
- Set Environment Variable in Vercel Project Settings:
  - `VITE_API_BASE_URL` = `https://<your-render-service>.onrender.com` *(origin only — do NOT append `/api/v1`)*
- Cross-origin Vercel -> Render authentication automatically sends `X-Auth-Mode: bearer` on sign-in alongside `withCredentials: true`, so logins persist reliably across browsers even when third-party cookies are restricted.
