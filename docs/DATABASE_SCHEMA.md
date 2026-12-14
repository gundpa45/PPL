# PostgreSQL Database Schema & Integrity Specification

The database runs on **Neon Lakebase Postgres 18** and is managed via ordered, checksum-verified SQL migrations in [backend/migrations/](../backend/migrations/).

---

## 1. Connection & Migration Strategy

| Purpose | Env Variable | Connection Mode | Used By |
| --- | --- | --- | --- |
| Runtime API Queries | `DATABASE_URL` | **Pooled** (PgBouncer `-pooler`) | `pool` in [pool.ts](../backend/src/db/pool.ts) |
| Schema Migrations & Seeds | `DATABASE_URL_UNPOOLED` | **Direct** (non-pooled) | [migrate.ts](../backend/scripts/migrate.ts), [seed.ts](../backend/scripts/seed.ts), [db-reset.ts](../backend/scripts/db-reset.ts) |

- [migrate.ts](../backend/scripts/migrate.ts) acquires a PostgreSQL transaction advisory lock (`pg_advisory_xact_lock(88421001)`), verifies SHA-256 checksums in `schema_migrations`, and applies new SQL files atomically.
- Runtime pool normalizes `sslmode=verify-full` for Neon hosts and sets `connectionTimeoutMillis = 15000` to accommodate serverless scale-to-zero cold starts.

---

## 2. Entity Relationship Overview

```mermaid
erDiagram
  roles ||--o{ role_permissions : grants
  permissions ||--o{ role_permissions : mapped_in
  roles ||--o{ users : assigned_to
  users ||--o{ sessions : owns

  shared_products ||--o{ shared_bom_materials : contains
  shared_products ||--o{ shared_sales_orders : ordered_in
  shared_products ||--o{ routing_masters : routed_by
  shared_products ||--o{ production_orders : produces
  shared_sales_orders ||--o{ sales_order_verification_logs : audits
  shared_sales_orders ||--o{ production_orders : triggers

  routing_masters ||--o{ routing_steps : defines
  operation_masters ||--o{ routing_steps : used_in
  work_centre_masters ||--o{ routing_steps : assigned_to

  production_orders ||--o{ order_materials : requires
  order_materials ||--o{ scm_material_requests : requests
  production_orders ||--o{ order_operations : executes
  production_orders ||--o{ production_output_logs : logs
  order_operations ||--o{ production_output_logs : produces
  production_orders ||--o{ quality_inspections : inspected_by
  production_orders ||--o{ production_issues : tracks
  production_orders ||--o{ finished_goods_handovers : delivers
  production_orders ||--o{ order_history_events : audits
```

---

## 3. Migrations & Tables Reference

| Migration | Tables / Objects Created |
| --- | --- |
| `001_initial_schema.sql` | Baseline `users`, `sessions` |
| `002_rbac_and_erp_references.sql` | `set_updated_at()`, `roles`, `permissions`, `role_permissions` (pre-seeded), upgraded `users` & `sessions`, `shared_products`, `shared_bom_materials`, `shared_sales_orders` |
| `003_production_masters.sql` | `operation_masters`, `work_centre_masters`, `routing_masters`, `routing_steps`, `quality_parameter_masters`, `defect_reason_masters`, `downtime_reason_masters` |
| `004_production_orders_and_execution.sql` | Document sequences (`seq_*`), `production_orders`, `order_materials`, `scm_material_requests`, `order_operations`, `production_output_logs`, `daily_production_targets` |
| `005_quality_issues_handover_audit.sql` | `quality_inspections`, `production_issues`, `finished_goods_handovers`, `order_history_events` |
| `006_views_and_integrity_triggers.sql` | `prevent_audit_log_mutation()`, `sync_order_material_readiness()`, `v_order_operational_summary`, `v_daily_output_trend` |
| `007_sales_order_verification.sql` | `orders:verify_sales` RBAC permission, `shared_sales_orders` verification columns & constraints, immutable `sales_order_verification_logs` |

---

## 4. Strict Engine-Level Constraints & Triggers

### Quantity & Schedule Invariants (`CHECK` Constraints)
- **`production_orders`**:
  - `target_qty > 0`
  - `produced_qty >= 0 AND produced_qty <= target_qty`
  - `accepted_qty + rejected_qty <= produced_qty` (`production_orders_quality_bounds_chk`)
  - `rework_qty <= rejected_qty` (`production_orders_rework_bounds_chk`)
  - `handed_over_qty <= accepted_qty` (`production_orders_handover_bounds_chk`)
  - `due_date >= start_date`
- **`order_operations`**:
  - `produced_qty >= 0 AND produced_qty <= target_qty`
  - `status <> 'Paused' OR (pause_reason IS NOT NULL AND length(trim(pause_reason)) > 0)`
- **`quality_inspections`**:
  - `accepted_qty + rejected_qty <= inspected_qty`
  - `rework_qty <= rejected_qty`
  - `rejected_qty = 0 OR (defect_category <> '' AND defect_category <> 'None')`
  - Finalized reinspections (`Reinspected - Accepted` / `Scrapped`) require `reinspected_by` and `reinspection_date`.
- **`production_issues`**:
  - `Resolved` status requires non-empty `resolution_remarks` and `resolved_at`.
- **`finished_goods_handovers`**:
  - `previously_handed_over_qty + current_handover_qty <= accepted_qty_snapshot`.
- **`shared_sales_orders`**:
  - `verification_status IN ('Pending Verification', 'Verified', 'Clarification Requested', 'Rejected')`
  - Non-pending statuses require `verified_by` and `verified_at` (`shared_sales_orders_verification_meta_chk`).
  - `Clarification Requested` and `Rejected` require non-empty `verification_remarks` (`shared_sales_orders_verification_remarks_chk`).
- **Master Code Format**:
  - All master codes enforce `code ~ '^[A-Z0-9][A-Z0-9_-]{1,31}$'`.

### PostgreSQL Triggers & Views
- **`set_updated_at()`**: Automatically updates `updated_at` on `UPDATE` across all mutable tables.
- **`prevent_audit_log_mutation()`**: Blocks any `UPDATE` on `order_history_events`, `production_output_logs`, and `sales_order_verification_logs`, guaranteeing an append-only ledger.
- **`sync_order_material_readiness()`**: Automatically recomputes `production_orders.material_readiness` (`Ready` / `Partial` / `Shortage`) whenever `order_materials` changes.
- **`v_order_operational_summary`**: Computes `remaining_qty`, `completion_pct`, `available_for_handover_qty`, `uninspected_qty`, `open_issues_count`, and `pending_rework_count`.
- **`v_daily_output_trend`**: Joins `daily_production_targets` with aggregated `production_output_logs` by `recorded_date` for dashboard charts and daily output reports.

### Concurrency-Safe Document Sequences
- `seq_production_order_num` → `PO-YYYY-NNNN`
- `seq_scm_material_req_num` → `SCM-REQ-NNN`
- `seq_quality_inspection_num` → `QC-YYYY-NNNN`
- `seq_production_issue_num` → `ISS-YYYY-NNNN`
- `seq_finished_goods_handover_num` → `FGH-YYYY-NNNN`
