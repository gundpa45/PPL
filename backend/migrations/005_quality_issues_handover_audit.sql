-- Migration 005: Quality Inspections, Production Issues, Finished Goods Handovers & Immutable Audit History

CREATE TABLE IF NOT EXISTS quality_inspections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inspection_number TEXT NOT NULL UNIQUE,
  order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE RESTRICT,
  operation_code TEXT NOT NULL REFERENCES operation_masters(code) ON UPDATE CASCADE ON DELETE RESTRICT,
  operation_name TEXT NOT NULL,
  parameter_summary TEXT NOT NULL CHECK (length(trim(parameter_summary)) > 0),
  inspected_qty INTEGER NOT NULL CHECK (inspected_qty > 0),
  accepted_qty INTEGER NOT NULL CHECK (accepted_qty >= 0),
  rejected_qty INTEGER NOT NULL CHECK (rejected_qty >= 0),
  rework_qty INTEGER NOT NULL DEFAULT 0 CHECK (rework_qty >= 0),
  defect_category TEXT NOT NULL DEFAULT 'None',
  remarks TEXT NOT NULL CHECK (length(trim(remarks)) > 0),
  inspector_id UUID REFERENCES users(id) ON DELETE SET NULL,
  inspector TEXT NOT NULL,
  inspection_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Passed', 'Partial Hold', 'Rejected', 'Reinspected')),
  rework_status TEXT NOT NULL DEFAULT 'None' CHECK (
    rework_status IN ('None', 'Pending Rework', 'In Rework', 'Reinspected - Accepted', 'Reinspected - Scrapped')
  ),
  rework_remarks TEXT,
  reinspected_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
  reinspected_by TEXT,
  reinspection_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT quality_inspections_qty_bounds_chk CHECK (accepted_qty + rejected_qty <= inspected_qty),
  CONSTRAINT quality_inspections_rework_bounds_chk CHECK (rework_qty <= rejected_qty),
  CONSTRAINT quality_inspections_defect_required_chk CHECK (
    rejected_qty = 0 OR (length(trim(defect_category)) > 0 AND defect_category <> 'None')
  ),
  CONSTRAINT quality_inspections_rework_status_chk CHECK (
    (rework_qty = 0 AND rework_status = 'None') OR (rework_qty > 0 AND rework_status <> 'None')
  ),
  CONSTRAINT quality_inspections_reinspect_meta_chk CHECK (
    rework_status NOT IN ('Reinspected - Accepted', 'Reinspected - Scrapped')
    OR (reinspected_by IS NOT NULL AND reinspection_date IS NOT NULL)
  )
);

DROP TRIGGER IF EXISTS trg_quality_inspections_set_updated_at ON quality_inspections;
CREATE TRIGGER trg_quality_inspections_set_updated_at
  BEFORE UPDATE ON quality_inspections
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS quality_inspections_order_idx ON quality_inspections(order_id);
CREATE INDEX IF NOT EXISTS quality_inspections_status_idx ON quality_inspections(status, rework_status);
CREATE INDEX IF NOT EXISTS quality_inspections_date_idx ON quality_inspections(inspection_date DESC);

CREATE TABLE IF NOT EXISTS production_issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_number TEXT NOT NULL UNIQUE,
  order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE RESTRICT,
  operation_code TEXT NOT NULL REFERENCES operation_masters(code) ON UPDATE CASCADE ON DELETE RESTRICT,
  operation_name TEXT NOT NULL,
  work_centre_name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (
    category IN (
      'Material Shortage',
      'Equipment / Tooling',
      'Quality Hold',
      'Power / Utility',
      'Workforce Availability',
      'Specification Clarification'
    )
  ),
  downtime_reason TEXT NOT NULL CHECK (length(trim(downtime_reason)) > 0),
  description TEXT NOT NULL CHECK (length(trim(description)) > 0),
  reported_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
  reported_by TEXT NOT NULL,
  reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  impact TEXT NOT NULL CHECK (impact IN ('Low', 'Medium', 'High', 'Line Stoppage')),
  assigned_owner TEXT NOT NULL CHECK (length(trim(assigned_owner)) >= 2),
  status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'In Progress', 'Resolved')),
  resolution_remarks TEXT,
  resolved_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT production_issues_resolved_meta_chk CHECK (
    status <> 'Resolved'
    OR (resolution_remarks IS NOT NULL AND length(trim(resolution_remarks)) > 0 AND resolved_at IS NOT NULL)
  )
);

DROP TRIGGER IF EXISTS trg_production_issues_set_updated_at ON production_issues;
CREATE TRIGGER trg_production_issues_set_updated_at
  BEFORE UPDATE ON production_issues
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS production_issues_order_idx ON production_issues(order_id);
CREATE INDEX IF NOT EXISTS production_issues_status_impact_idx ON production_issues(status, impact);
CREATE INDEX IF NOT EXISTS production_issues_reported_at_idx ON production_issues(reported_at DESC);

CREATE TABLE IF NOT EXISTS finished_goods_handovers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  handover_ref TEXT NOT NULL UNIQUE,
  order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE RESTRICT,
  product_code TEXT NOT NULL,
  product_name TEXT NOT NULL,
  uom TEXT NOT NULL,
  accepted_qty_snapshot INTEGER NOT NULL CHECK (accepted_qty_snapshot >= 0),
  previously_handed_over_qty INTEGER NOT NULL CHECK (previously_handed_over_qty >= 0),
  current_handover_qty INTEGER NOT NULL CHECK (current_handover_qty > 0),
  handover_date DATE NOT NULL,
  submitted_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
  submitted_by TEXT NOT NULL,
  scm_receipt_status TEXT NOT NULL DEFAULT 'Pending SCM Receipt' CHECK (
    scm_receipt_status IN ('Pending SCM Receipt', 'Partially Received', 'Received by SCM')
  ),
  scm_receipt_ref TEXT,
  scm_received_at TIMESTAMPTZ,
  remarks TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT finished_goods_handovers_qty_bounds_chk CHECK (
    previously_handed_over_qty + current_handover_qty <= accepted_qty_snapshot
  )
);

DROP TRIGGER IF EXISTS trg_finished_goods_handovers_set_updated_at ON finished_goods_handovers;
CREATE TRIGGER trg_finished_goods_handovers_set_updated_at
  BEFORE UPDATE ON finished_goods_handovers
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS finished_goods_handovers_order_idx ON finished_goods_handovers(order_id);
CREATE INDEX IF NOT EXISTS finished_goods_handovers_status_idx ON finished_goods_handovers(scm_receipt_status);

-- Append-only Order Audit History
CREATE TABLE IF NOT EXISTS order_history_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
  order_number TEXT NOT NULL,
  operation_code TEXT,
  operation_name TEXT,
  action TEXT NOT NULL,
  previous_status TEXT,
  new_status TEXT,
  quantity_updated INTEGER,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by TEXT NOT NULL,
  event_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  remarks TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS order_history_events_order_ts_idx
  ON order_history_events(order_id, event_timestamp DESC);
CREATE INDEX IF NOT EXISTS order_history_events_ts_idx
  ON order_history_events(event_timestamp DESC);
