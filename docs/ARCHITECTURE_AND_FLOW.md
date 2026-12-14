# Architecture & End-to-End Web Flow

This document explains how requests flow through the TalentEdge Infinity ERP Production Module, how authentication and authorization work, and what state transitions are permitted across each operational workflow.

---

## 1. Full-Stack Request & Auth Lifecycle

```mermaid
sequenceDiagram
  participant U as Browser (React SPA)
  participant A as Express API (/api/v1)
  participant DB as Neon Postgres (Pooled)

  U->>A: POST /api/v1/auth/login (email, password)
  A->>DB: Verify bcrypt hash + load role_permissions
  DB-->>A: User + role + 19-permission claims
  A->>DB: Store SHA-256 session digest in sessions
  A-->>U: 200 OK + Set-Cookie sid (HttpOnly, SameSite=Lax)

  U->>A: POST /api/v1/execution/operations/:id/output (Cookie: sid)
  A->>A: assertAllowedOrigin + requireAuth + requirePermission
  A->>DB: BEGIN -> SELECT FOR UPDATE -> insert output log -> update totals -> append history -> COMMIT
  DB-->>A: Updated OrderOperation
  A-->>U: 201 Created { data: OrderOperation }
```

### Security Controls
- **Session Tokens**: Cryptographically random 32-byte base64url tokens; only their **SHA-256 hex digest** is stored in `sessions.token_hash`.
- **Browser Transport**: Stored in an `HttpOnly`, `SameSite=Lax` cookie (`path=/api`; `Secure` in `NODE_ENV=production`) via `withCredentials: true`, preventing XSS access to session tokens. Programmatic/test clients may alternatively use `Authorization: Bearer <token>`.
- **Origin Protection**: `assertAllowedOrigin` rejects mutating HTTP methods (`POST`, `PUT`, `PATCH`, `DELETE`) whose `Origin` header does not match `CORS_ORIGIN`.
- **Input Validation**: All request bodies, query parameters, and URL UUIDs/enums are parsed with strict Zod schemas (`backend/src/middleware/validate.ts`) before reaching controllers.
- **Database-Backed RBAC**: Every endpoint validates the user's permission array loaded dynamically from PostgreSQL `role_permissions`.

---

## 2. Module Ownership & ERP Boundaries

| External / Sibling Module | Owned Data | Production Module Behavior |
| --- | --- | --- |
| **Sales & CRM** | Customers & Confirmed Sales Orders (`shared_sales_orders`) | Confirmed orders enter Production's verification queue (`Pending Verification`); Production checks BOM/Routing/SCM feasibility and records verification status (`sales_order_verification_logs`) before releasing `production_orders`. |
| **Engineering / Master Data** | Products, UOM, Approved BOM & BOM Materials (`shared_products`, `shared_bom_materials`) | Read-only reference; BOM ref, revision, and engineering specs are snapshotted at order release. |
| **Supply Chain Management (SCM)** | Warehouse stock, material issues, finished-goods inventory | Production reads availability/shortages and submits `scm_material_requests` or `finished_goods_handovers`; SCM owns all inventory mutations and GRN receipts. |
| **WPMS** | Employees, attendance, shifts | Consumed by identity/role context; Production does not duplicate HR/shift tables. |
| **Production Planning** | Master scheduling | Separate future module; until live, Production Manager/Supervisor may release controlled `Manual` fallback orders. |
| **Production Module (This App)** | Production Masters, Production Orders, Operations, Output Logs, Quality Inspections & Rework, Floor Issues, Handover Requests, Audit History | Full CRUD/transactional ownership with strict ACID integrity. |

---

## 3. Core Workflow State Machines

### A. Operation Execution Lifecycle (`/execution`)

```mermaid
stateDiagram-v2
  [*] --> NotStarted: Order Released
  NotStarted --> InProgress: START (Manager/Supervisor)
  InProgress --> Paused: PAUSE + reason + remarks (Manager/Supervisor)
  Paused --> InProgress: RESUME (Manager/Supervisor)
  InProgress --> InProgress: Record Output (qty <= Target - Produced)
  InProgress --> Completed: COMPLETE (Manager/Supervisor)
  Completed --> [*]
```

- **Parent Order Recalculation**:
  - `order.producedQty` tracks the lead operation's `producedQty` capped at `targetQty`.
  - When all operations are `Completed` and `producedQty >= targetQty`, order status becomes `Completed`.
  - Otherwise, if `dueDate < CURRENT_DATE`, order status is `Delayed`; else `Active` if any operation is `In Progress`, `Paused` if any is `Paused`, or `Pending`.

### B. Quality Inspection & Rework Lifecycle (`/quality`)

- **Inspection Creation (`POST /api/v1/quality/inspections`)**:
  - Allowed only for `QUALITY_INSPECTOR`.
  - Enforces `inspectedQty > 0`, `acceptedQty + rejectedQty <= inspectedQty`, `reworkQty <= rejectedQty`.
  - Enforces uninspected order capacity: `acceptedQty + rejectedQty <= order.producedQty - (order.acceptedQty + order.rejectedQty)`.
  - Requires a non-empty `defectCategory` whenever `rejectedQty > 0`.
  - Auto-derives status: `Passed` (`rejectedQty == 0`), `Rejected` (`acceptedQty == 0`), or `Partial Hold`.

```mermaid
stateDiagram-v2
  [*] --> None: reworkQty = 0
  [*] --> PendingRework: reworkQty > 0
  PendingRework --> InRework: Assign to Floor
  PendingRework --> ReinspectedAccepted: Finalize Accepted
  PendingRework --> ReinspectedScrapped: Finalize Scrapped
  InRework --> ReinspectedAccepted: Finalize Accepted
  InRework --> ReinspectedScrapped: Finalize Scrapped
```

- When finalized as **`Reinspected - Accepted`**, `reworkQty` is moved from `order.rejectedQty` into `order.acceptedQty` inside a row-locked transaction so those units become eligible for Finished Goods Handover.

### C. Production Issues Lifecycle (`/issues`)

```mermaid
stateDiagram-v2
  [*] --> Open: Report Issue (Any Role)
  Open --> InProgress: Acknowledge / Start Investigation
  Open --> Resolved: Resolve (requires resolutionRemarks)
  InProgress --> Resolved: Resolve (requires resolutionRemarks)
```

### D. Finished Goods Handover (`/handover`)

- Available quantity to hand over: `order.acceptedQty - order.handedOverQty`.
- Submitting a handover locks the `production_orders` row `FOR UPDATE`, validates `handoverQty <= available`, creates a handover record in `Pending SCM Receipt` status, increments `order.handedOverQty`, and appends an audit history event.
- SCM acknowledges receipt via `PATCH /api/v1/handover/:handoverId/scm-receipt` (`Partially Received` or `Received by SCM` with an `scmReceiptRef` GRN number).

### E. Sales Order Verification (`/orders?tab=verification`)

```mermaid
stateDiagram-v2
  [*] --> PendingVerification: Confirmed SO Pushed from Sales & CRM
  PendingVerification --> Verified: Manager/Supervisor Verifies Feasibility
  PendingVerification --> ClarificationRequested: Missing Spec / SCM Shortage Remarks
  PendingVerification --> Rejected: Unfeasible (Remarks Required)
  ClarificationRequested --> PendingVerification: Sales & CRM Re-submits
  ClarificationRequested --> Verified: Resolved & Verified
  ClarificationRequested --> Rejected: Confirmed Unfeasible
```

- Manual Production Order release (`POST /api/v1/orders/manual`) requires `shared_sales_orders.verification_status = 'Verified'` and automatically progresses `shared_sales_orders.status` from `Confirmed` to `In Production`.
- Every verification action writes an append-only audit row in `sales_order_verification_logs` capturing BOM/Routing/SCM feasibility readiness at decision time.
