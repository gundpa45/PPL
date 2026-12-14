-- Migration 007: Sales Order Verification (Sales & CRM -> Production Handoff)

-- 1. Add RBAC permission for verifying incoming Sales Orders
INSERT INTO permissions (code, module, description) VALUES
  ('orders:verify_sales', 'Production Orders', 'Verify, hold for clarification, or reject Sales Orders sent from Sales & CRM')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_code, permission_code) VALUES
  ('PRODUCTION_MANAGER', 'orders:verify_sales'),
  ('PRODUCTION_SUPERVISOR', 'orders:verify_sales')
ON CONFLICT (role_code, permission_code) DO NOTHING;

-- 2. Extend shared_sales_orders with Production verification state & audit metadata
ALTER TABLE shared_sales_orders
  ADD COLUMN IF NOT EXISTS source_module TEXT NOT NULL DEFAULT 'Sales & CRM',
  ADD COLUMN IF NOT EXISTS sent_to_production_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'Pending Verification',
  ADD COLUMN IF NOT EXISTS verified_by_id UUID REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS verified_by TEXT,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS verification_remarks TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'shared_sales_orders_verification_status_chk'
  ) THEN
    ALTER TABLE shared_sales_orders
      ADD CONSTRAINT shared_sales_orders_verification_status_chk
      CHECK (
        verification_status IN (
          'Pending Verification',
          'Verified',
          'Clarification Requested',
          'Rejected'
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'shared_sales_orders_verification_meta_chk'
  ) THEN
    ALTER TABLE shared_sales_orders
      ADD CONSTRAINT shared_sales_orders_verification_meta_chk
      CHECK (
        verification_status = 'Pending Verification'
        OR (verified_by IS NOT NULL AND verified_at IS NOT NULL)
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'shared_sales_orders_verification_remarks_chk'
  ) THEN
    ALTER TABLE shared_sales_orders
      ADD CONSTRAINT shared_sales_orders_verification_remarks_chk
      CHECK (
        verification_status NOT IN ('Clarification Requested', 'Rejected')
        OR (verification_remarks IS NOT NULL AND length(trim(verification_remarks)) > 0)
      );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS shared_sales_orders_verification_idx
  ON shared_sales_orders(verification_status, promised_date);

-- Backfill any existing Sales Orders already linked to released Production Orders as Verified
UPDATE shared_sales_orders so
SET
  verification_status = 'Verified',
  verified_by = COALESCE(so.verified_by, 'Rohan Deshmukh'),
  verified_at = COALESCE(so.verified_at, NOW()),
  verification_remarks = COALESCE(
    so.verification_remarks,
    'Verified prior to Production Order release.'
  )
WHERE so.verification_status = 'Pending Verification'
  AND EXISTS (
    SELECT 1 FROM production_orders po WHERE po.sales_order_ref = so.sales_order_ref
  );

-- 3. Immutable Audit Trail for Sales Order Verification Events
CREATE TABLE IF NOT EXISTS sales_order_verification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sales_order_ref TEXT NOT NULL REFERENCES shared_sales_orders(sales_order_ref) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (
    action IN (
      'Received from Sales & CRM',
      'Verified',
      'Clarification Requested',
      'Rejected',
      'Re-submitted for Verification'
    )
  ),
  previous_status TEXT,
  new_status TEXT NOT NULL,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  remarks TEXT NOT NULL DEFAULT '',
  readiness_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS sales_order_verification_logs_ref_idx
  ON sales_order_verification_logs(sales_order_ref, created_at DESC);

DROP TRIGGER IF EXISTS trg_sales_order_verification_logs_immutable_update ON sales_order_verification_logs;
CREATE TRIGGER trg_sales_order_verification_logs_immutable_update
  BEFORE UPDATE ON sales_order_verification_logs
  FOR EACH ROW
  EXECUTE FUNCTION prevent_audit_log_mutation();
