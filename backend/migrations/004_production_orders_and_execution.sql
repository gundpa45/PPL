-- Migration 004: Production Orders, Materials, Operations, Output Logs & Sequences

-- Document number sequences (concurrency-safe generation)
CREATE SEQUENCE IF NOT EXISTS seq_production_order_num START WITH 120 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS seq_scm_material_req_num START WITH 925 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS seq_quality_inspection_num START WITH 516 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS seq_production_issue_num START WITH 207 INCREMENT BY 1;
CREATE SEQUENCE IF NOT EXISTS seq_finished_goods_handover_num START WITH 311 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS production_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE,
  sales_order_ref TEXT NOT NULL REFERENCES shared_sales_orders(sales_order_ref) ON DELETE RESTRICT,
  customer_name TEXT NOT NULL,
  product_code TEXT NOT NULL REFERENCES shared_products(product_code) ON DELETE RESTRICT,
  product_name TEXT NOT NULL,
  uom TEXT NOT NULL,
  approved_bom_ref TEXT NOT NULL,
  bom_revision TEXT NOT NULL,
  specifications TEXT NOT NULL,
  origin TEXT NOT NULL CHECK (origin IN ('Planning', 'Manual')),
  target_qty INTEGER NOT NULL CHECK (target_qty > 0),
  produced_qty INTEGER NOT NULL DEFAULT 0 CHECK (produced_qty >= 0 AND produced_qty <= target_qty),
  accepted_qty INTEGER NOT NULL DEFAULT 0 CHECK (accepted_qty >= 0),
  rejected_qty INTEGER NOT NULL DEFAULT 0 CHECK (rejected_qty >= 0),
  rework_qty INTEGER NOT NULL DEFAULT 0 CHECK (rework_qty >= 0),
  handed_over_qty INTEGER NOT NULL DEFAULT 0 CHECK (handed_over_qty >= 0),
  start_date DATE NOT NULL,
  due_date DATE NOT NULL CHECK (due_date >= start_date),
  priority TEXT NOT NULL DEFAULT 'Normal' CHECK (priority IN ('High', 'Normal', 'Low')),
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Active', 'Paused', 'Delayed', 'Completed')),
  material_readiness TEXT NOT NULL DEFAULT 'Partial' CHECK (material_readiness IN ('Ready', 'Partial', 'Shortage')),
  assigned_supervisor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  assigned_supervisor TEXT NOT NULL CHECK (length(trim(assigned_supervisor)) >= 2),
  notes TEXT,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT production_orders_quality_bounds_chk CHECK (accepted_qty + rejected_qty <= produced_qty),
  CONSTRAINT production_orders_rework_bounds_chk CHECK (rework_qty <= rejected_qty),
  CONSTRAINT production_orders_handover_bounds_chk CHECK (handed_over_qty <= accepted_qty)
);

DROP TRIGGER IF EXISTS trg_production_orders_set_updated_at ON production_orders;
CREATE TRIGGER trg_production_orders_set_updated_at
  BEFORE UPDATE ON production_orders
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS production_orders_status_idx ON production_orders(status);
CREATE INDEX IF NOT EXISTS production_orders_due_date_idx ON production_orders(due_date);
CREATE INDEX IF NOT EXISTS production_orders_product_idx ON production_orders(product_code);
CREATE INDEX IF NOT EXISTS production_orders_priority_idx ON production_orders(priority);

CREATE TABLE IF NOT EXISTS order_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
  material_code TEXT NOT NULL,
  material_name TEXT NOT NULL,
  uom TEXT NOT NULL,
  required_qty INTEGER NOT NULL CHECK (required_qty > 0),
  available_in_scm INTEGER NOT NULL DEFAULT 0 CHECK (available_in_scm >= 0),
  reserved_qty INTEGER NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
  issued_qty INTEGER NOT NULL DEFAULT 0 CHECK (issued_qty >= 0),
  shortage_qty INTEGER NOT NULL DEFAULT 0 CHECK (shortage_qty >= 0),
  pending_request_ref TEXT,
  issue_reference TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (order_id, material_code)
);

DROP TRIGGER IF EXISTS trg_order_materials_set_updated_at ON order_materials;
CREATE TRIGGER trg_order_materials_set_updated_at
  BEFORE UPDATE ON order_materials
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS order_materials_order_id_idx ON order_materials(order_id);

CREATE TABLE IF NOT EXISTS scm_material_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number TEXT NOT NULL UNIQUE,
  order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
  order_material_id UUID NOT NULL REFERENCES order_materials(id) ON DELETE CASCADE,
  requested_qty INTEGER NOT NULL CHECK (requested_qty > 0),
  status TEXT NOT NULL DEFAULT 'Submitted' CHECK (status IN ('Submitted', 'Acknowledged', 'Fulfilled', 'Cancelled')),
  requested_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
  requested_by_name TEXT NOT NULL,
  remarks TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_scm_material_requests_set_updated_at ON scm_material_requests;
CREATE TRIGGER trg_scm_material_requests_set_updated_at
  BEFORE UPDATE ON scm_material_requests
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS scm_material_requests_order_idx ON scm_material_requests(order_id);

CREATE TABLE IF NOT EXISTS order_operations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
  sequence INTEGER NOT NULL CHECK (sequence > 0),
  operation_code TEXT NOT NULL REFERENCES operation_masters(code) ON UPDATE CASCADE ON DELETE RESTRICT,
  operation_name TEXT NOT NULL,
  work_centre_code TEXT NOT NULL REFERENCES work_centre_masters(code) ON UPDATE CASCADE ON DELETE RESTRICT,
  work_centre_name TEXT NOT NULL,
  target_qty INTEGER NOT NULL CHECK (target_qty > 0),
  produced_qty INTEGER NOT NULL DEFAULT 0 CHECK (produced_qty >= 0 AND produced_qty <= target_qty),
  status TEXT NOT NULL DEFAULT 'Not Started' CHECK (status IN ('Not Started', 'In Progress', 'Paused', 'Completed')),
  pause_reason TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_updated_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
  last_updated_by TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (order_id, sequence),
  CONSTRAINT order_operations_pause_reason_chk CHECK (
    status <> 'Paused' OR (pause_reason IS NOT NULL AND length(trim(pause_reason)) > 0)
  )
);

DROP TRIGGER IF EXISTS trg_order_operations_set_updated_at ON order_operations;
CREATE TRIGGER trg_order_operations_set_updated_at
  BEFORE UPDATE ON order_operations
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS order_operations_order_seq_idx ON order_operations(order_id, sequence);
CREATE INDEX IF NOT EXISTS order_operations_status_idx ON order_operations(status);

CREATE TABLE IF NOT EXISTS production_output_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
  operation_id UUID NOT NULL REFERENCES order_operations(id) ON DELETE CASCADE,
  output_qty INTEGER NOT NULL CHECK (output_qty > 0),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  recorded_date DATE NOT NULL DEFAULT CURRENT_DATE,
  recorded_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
  recorded_by TEXT NOT NULL,
  remarks TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS production_output_logs_order_idx ON production_output_logs(order_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS production_output_logs_date_idx ON production_output_logs(recorded_date);

CREATE TABLE IF NOT EXISTS daily_production_targets (
  target_date DATE PRIMARY KEY,
  planned_units INTEGER NOT NULL CHECK (planned_units >= 0),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_daily_production_targets_set_updated_at ON daily_production_targets;
CREATE TRIGGER trg_daily_production_targets_set_updated_at
  BEFORE UPDATE ON daily_production_targets
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();
