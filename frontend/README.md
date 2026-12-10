# TalentEdge Infinity ERP — Production Module (Frontend)

Phase 2 enterprise frontend implementation for the **Production** module of **TalentEdge Infinity ERP Solutions**.

> *"Plan Smarter. Coordinate Better. Deliver with Confidence."*  
> *"One Platform. Connected Operations. Better Business Management."*

## Implemented Sections (Phase 2)

1. **Dashboard** (`/`) — 7 KPI cards, order status overview, active production orders, daily output trend chart, orders requiring attention, upcoming due dates, quality alerts, issue summary, and recent activities.
2. **Production Orders** (`/orders` & `/orders/:orderId`) — Searchable, sortable, paginated listing; controlled temporary manual order release (pre-Planning fallback); comprehensive order detail view with read-only approved BOM, SCM material readiness & requests, operation progress, quality/handover summaries, and chronological history.
3. **Production Execution** (`/execution`) — Start, Pause (with downtime reason), Resume, Complete operation, Output Entry with remaining-quantity validation (`Remaining = Target - Produced`), Issue Reporting, and activity log.
4. **Quality & Rework** (`/quality`) — Quality inspection listing and recording (`Accepted + Rejected <= Inspected`), defect categorization, and Rework & Reinspection workflow.
5. **Production Issues** (`/issues`) — Report, search, filter, view, and resolve production floor issues and downtime events.
6. **Finished Goods Handover** (`/handover`) — Submit accepted finished goods (including partial handovers) to SCM with quantity validation and SCM receipt status tracking.
7. **Production Masters** (`/masters/*`) — CRUD & activation management for Operation Master, Routing / Process Master (with step reordering), Work Centre Master, Quality Parameter Master, Defect / Rejection Reason Master, and Status & Downtime Reason Master.
8. **Reports** (`/reports`) — 8 operational reports with date/order/product/status filters, charts, summary totals, and CSV export.

## Role-Based UI Preview & Backend Boundary

- A development role preview switcher is available in the top-right user menu (`Production Manager`, `Production Supervisor`, `Operator`, `Quality Inspector`).
- All mutations currently run against a separated session mock store (`src/services/production/mockDataStore.ts` + `src/services/production/productionApi.ts`).
- `src/services/apiClient.ts` reads `VITE_API_BASE_URL` for NestJS REST API integration once backend endpoints are published.

## Scripts

```bash
npm install
npm run typecheck
npm run build
npm run dev
```
