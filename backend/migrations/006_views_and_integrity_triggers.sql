-- Migration 006: Immutability Triggers, Operational Views & Strict Integrity Helpers

-- 1. Enforce append-only immutability on audit history & output ledger updates
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Audit table % is append-only and cannot be updated', TG_TABLE_NAME
    USING ERRCODE = 'check_violation';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_order_history_immutable_update ON order_history_events;
CREATE TRIGGER trg_order_history_immutable_update
  BEFORE UPDATE ON order_history_events
  FOR EACH ROW
  EXECUTE FUNCTION prevent_audit_log_mutation();

DROP TRIGGER IF EXISTS trg_output_logs_immutable_update ON production_output_logs;
CREATE TRIGGER trg_output_logs_immutable_update
  BEFORE UPDATE ON production_output_logs
  FOR EACH ROW
  EXECUTE FUNCTION prevent_audit_log_mutation();

-- 2. Automatically recompute order material readiness when order_materials changes
CREATE OR REPLACE FUNCTION sync_order_material_readiness()
RETURNS TRIGGER AS $$
DECLARE
  v_order_id UUID;
  v_has_shortage BOOLEAN;
  v_has_unissued BOOLEAN;
  v_next_readiness TEXT;
BEGIN
  v_order_id := COALESCE(NEW.order_id, OLD.order_id);

  SELECT
    COALESCE(BOOL_OR(shortage_qty > 0), FALSE),
    COALESCE(BOOL_OR(reserved_qty < required_qty), FALSE)
  INTO v_has_shortage, v_has_unissued
  FROM order_materials
  WHERE order_id = v_order_id;

  IF v_has_shortage THEN
    -- Partial if at least some stock is reserved/issued, else Shortage
    SELECT CASE
      WHEN EXISTS (
        SELECT 1 FROM order_materials
        WHERE order_id = v_order_id AND (reserved_qty > 0 OR issued_qty > 0) AND pending_request_ref IS NOT NULL
      ) AND EXISTS (
        SELECT 1 FROM production_orders WHERE id = v_order_id AND origin = 'Manual'
      ) THEN 'Partial'
      ELSE 'Shortage'
    END INTO v_next_readiness;
  ELSIF v_has_unissued THEN
    v_next_readiness := 'Partial';
  ELSE
    v_next_readiness := 'Ready';
  END IF;

  UPDATE production_orders
  SET material_readiness = v_next_readiness
  WHERE id = v_order_id
    AND material_readiness IS DISTINCT FROM v_next_readiness;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_order_material_readiness ON order_materials;
CREATE TRIGGER trg_sync_order_material_readiness
  AFTER INSERT OR UPDATE OR DELETE ON order_materials
  FOR EACH ROW
  EXECUTE FUNCTION sync_order_material_readiness();

-- 3. Operational Order Summary View
CREATE OR REPLACE VIEW v_order_operational_summary AS
SELECT
  po.id,
  po.order_number,
  po.sales_order_ref,
  po.customer_name,
  po.product_code,
  po.product_name,
  po.uom,
  po.approved_bom_ref,
  po.bom_revision,
  po.specifications,
  po.origin,
  po.target_qty,
  po.produced_qty,
  GREATEST(0, po.target_qty - po.produced_qty) AS remaining_qty,
  CASE
    WHEN po.target_qty > 0 THEN LEAST(100, ROUND((po.produced_qty::numeric / po.target_qty) * 100)::int)
    ELSE 0
  END AS completion_pct,
  po.accepted_qty,
  po.rejected_qty,
  po.rework_qty,
  po.handed_over_qty,
  GREATEST(0, po.accepted_qty - po.handed_over_qty) AS available_for_handover_qty,
  GREATEST(0, po.produced_qty - (po.accepted_qty + po.rejected_qty)) AS uninspected_qty,
  po.start_date,
  po.due_date,
  po.priority,
  po.status,
  po.material_readiness,
  po.assigned_supervisor,
  po.notes,
  COALESCE(iss.open_issues_count, 0) AS open_issues_count,
  COALESCE(qi.pending_rework_count, 0) AS pending_rework_count
FROM production_orders po
LEFT JOIN (
  SELECT order_id, COUNT(*)::int AS open_issues_count
  FROM production_issues
  WHERE status <> 'Resolved'
  GROUP BY order_id
) iss ON iss.order_id = po.id
LEFT JOIN (
  SELECT order_id, COUNT(*)::int AS pending_rework_count
  FROM quality_inspections
  WHERE rework_status IN ('Pending Rework', 'In Rework')
  GROUP BY order_id
) qi ON qi.order_id = po.id;

-- 4. Daily Production Output Trend View (Planned Targets vs. Logged Actual Output)
CREATE OR REPLACE VIEW v_daily_output_trend AS
WITH daily_actuals AS (
  SELECT
    recorded_date AS log_date,
    SUM(output_qty)::int AS actual_units
  FROM production_output_logs
  GROUP BY recorded_date
),
all_dates AS (
  SELECT target_date AS trend_date FROM daily_production_targets
  UNION
  SELECT log_date AS trend_date FROM daily_actuals
)
SELECT
  ad.trend_date,
  to_char(ad.trend_date, 'Mon DD') AS date_label,
  COALESCE(dt.planned_units, 0) AS planned_units,
  COALESCE(da.actual_units, 0) AS actual_units
FROM all_dates ad
LEFT JOIN daily_production_targets dt ON dt.target_date = ad.trend_date
LEFT JOIN daily_actuals da ON da.log_date = ad.trend_date
ORDER BY ad.trend_date ASC;
