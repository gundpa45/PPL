-- Migration 002: RBAC (Roles, Permissions, Users, Sessions) & Read-Only Shared ERP References

-- Reusable trigger function to automatically maintain updated_at columns
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. Production RBAC Tables
CREATE TABLE IF NOT EXISTS roles (
  code TEXT PRIMARY KEY CHECK (
    code IN ('PRODUCTION_MANAGER', 'PRODUCTION_SUPERVISOR', 'OPERATOR', 'QUALITY_INSPECTOR')
  ),
  label TEXT NOT NULL UNIQUE,
  department TEXT NOT NULL,
  summary TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS permissions (
  code TEXT PRIMARY KEY CHECK (code ~ '^[a-z]+:[a-z_]+$'),
  module TEXT NOT NULL,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_code TEXT NOT NULL REFERENCES roles(code) ON DELETE CASCADE,
  permission_code TEXT NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (role_code, permission_code)
);

-- Seed canonical roles & permissions idempotently
INSERT INTO roles (code, label, department, summary) VALUES
  ('PRODUCTION_MANAGER', 'Production Manager', 'Production Management', 'Full visibility across orders, execution, quality, escalations, handover authorization, and masters.'),
  ('PRODUCTION_SUPERVISOR', 'Production Supervisor', 'Shop Floor Supervision', 'Starts, pauses, resumes, and completes operations, records output, reports/updates issues, and submits handovers.'),
  ('OPERATOR', 'Operator', 'Manufacturing Floor', 'Views assigned orders and active operations, enters permitted output updates, and reports shop floor issues.'),
  ('QUALITY_INSPECTOR', 'Quality Inspector', 'Quality Assurance', 'Performs inspections, records accepted/rejected quantities, logs defects, and manages rework & reinspection.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO permissions (code, module, description) VALUES
  ('dashboard:view', 'Dashboard', 'View production KPI dashboard and alerts'),
  ('orders:view', 'Production Orders', 'View production orders, BOM references, and SCM material readiness'),
  ('orders:create_manual', 'Production Orders', 'Create controlled manual production orders and submit SCM material requests'),
  ('execution:view', 'Production Execution', 'View operation execution workspace and history'),
  ('execution:start_pause_resume', 'Production Execution', 'Start, pause with downtime reason, and resume manufacturing operations'),
  ('execution:record_output', 'Production Execution', 'Record produced output quantities for In Progress operations'),
  ('execution:complete_operation', 'Production Execution', 'Mark In Progress manufacturing operations as Completed'),
  ('quality:view', 'Quality & Rework', 'View quality inspections and rework queue'),
  ('quality:inspect', 'Quality & Rework', 'Record quality inspections and defect classifications'),
  ('quality:rework', 'Quality & Rework', 'Update rework status and finalize reinspection outcomes'),
  ('issues:view', 'Production Issues', 'View shop floor issues and downtime escalations'),
  ('issues:report', 'Production Issues', 'Report new shop floor production issues'),
  ('issues:resolve', 'Production Issues', 'Update issue progress and mark issues resolved'),
  ('handover:view', 'Finished Goods Handover', 'View finished goods handover records and SCM receipt status'),
  ('handover:submit', 'Finished Goods Handover', 'Submit accepted finished goods handovers to SCM'),
  ('masters:view', 'Production Masters', 'View Production-owned masters'),
  ('masters:manage', 'Production Masters', 'Create, update, and activate/deactivate Production masters'),
  ('reports:view', 'Reports', 'View and export operational production reports')
ON CONFLICT (code) DO NOTHING;

INSERT INTO role_permissions (role_code, permission_code) VALUES
  -- Production Manager
  ('PRODUCTION_MANAGER', 'dashboard:view'),
  ('PRODUCTION_MANAGER', 'orders:view'),
  ('PRODUCTION_MANAGER', 'orders:create_manual'),
  ('PRODUCTION_MANAGER', 'execution:view'),
  ('PRODUCTION_MANAGER', 'execution:start_pause_resume'),
  ('PRODUCTION_MANAGER', 'execution:record_output'),
  ('PRODUCTION_MANAGER', 'execution:complete_operation'),
  ('PRODUCTION_MANAGER', 'quality:view'),
  ('PRODUCTION_MANAGER', 'issues:view'),
  ('PRODUCTION_MANAGER', 'issues:report'),
  ('PRODUCTION_MANAGER', 'issues:resolve'),
  ('PRODUCTION_MANAGER', 'handover:view'),
  ('PRODUCTION_MANAGER', 'handover:submit'),
  ('PRODUCTION_MANAGER', 'masters:view'),
  ('PRODUCTION_MANAGER', 'masters:manage'),
  ('PRODUCTION_MANAGER', 'reports:view'),
  -- Production Supervisor
  ('PRODUCTION_SUPERVISOR', 'dashboard:view'),
  ('PRODUCTION_SUPERVISOR', 'orders:view'),
  ('PRODUCTION_SUPERVISOR', 'orders:create_manual'),
  ('PRODUCTION_SUPERVISOR', 'execution:view'),
  ('PRODUCTION_SUPERVISOR', 'execution:start_pause_resume'),
  ('PRODUCTION_SUPERVISOR', 'execution:record_output'),
  ('PRODUCTION_SUPERVISOR', 'execution:complete_operation'),
  ('PRODUCTION_SUPERVISOR', 'quality:view'),
  ('PRODUCTION_SUPERVISOR', 'issues:view'),
  ('PRODUCTION_SUPERVISOR', 'issues:report'),
  ('PRODUCTION_SUPERVISOR', 'issues:resolve'),
  ('PRODUCTION_SUPERVISOR', 'handover:view'),
  ('PRODUCTION_SUPERVISOR', 'handover:submit'),
  ('PRODUCTION_SUPERVISOR', 'masters:view'),
  ('PRODUCTION_SUPERVISOR', 'reports:view'),
  -- Operator
  ('OPERATOR', 'dashboard:view'),
  ('OPERATOR', 'orders:view'),
  ('OPERATOR', 'execution:view'),
  ('OPERATOR', 'execution:record_output'),
  ('OPERATOR', 'issues:view'),
  ('OPERATOR', 'issues:report'),
  ('OPERATOR', 'quality:view'),
  -- Quality Inspector
  ('QUALITY_INSPECTOR', 'dashboard:view'),
  ('QUALITY_INSPECTOR', 'orders:view'),
  ('QUALITY_INSPECTOR', 'quality:view'),
  ('QUALITY_INSPECTOR', 'quality:inspect'),
  ('QUALITY_INSPECTOR', 'quality:rework'),
  ('QUALITY_INSPECTOR', 'issues:view'),
  ('QUALITY_INSPECTOR', 'issues:report'),
  ('QUALITY_INSPECTOR', 'handover:view'),
  ('QUALITY_INSPECTOR', 'masters:view'),
  ('QUALITY_INSPECTOR', 'reports:view')
ON CONFLICT (role_code, permission_code) DO NOTHING;

-- 2. Upgrade Users & Sessions Tables from 001_initial_schema.sql
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS employee_code TEXT UNIQUE,
  ADD COLUMN IF NOT EXISTS full_name TEXT NOT NULL DEFAULT 'ERP User',
  ADD COLUMN IF NOT EXISTS initials VARCHAR(4) NOT NULL DEFAULT 'EU',
  ADD COLUMN IF NOT EXISTS role_code TEXT NOT NULL DEFAULT 'OPERATOR' REFERENCES roles(code) ON UPDATE CASCADE ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS department TEXT NOT NULL DEFAULT 'Manufacturing Floor',
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_email_normalized_chk'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT users_email_normalized_chk
      CHECK (email = lower(trim(email)) AND position('@' IN email) > 1);
  END IF;
END $$;

DROP TRIGGER IF EXISTS trg_users_set_updated_at ON users;
CREATE TRIGGER trg_users_set_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS user_agent TEXT,
  ADD COLUMN IF NOT EXISTS ip_address INET,
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS sessions_active_token_idx
  ON sessions(token_hash)
  WHERE revoked_at IS NULL;

-- 3. Shared External ERP Read-Only Reference Tables (Owned by Engineering, Sales & CRM, SCM)
CREATE TABLE IF NOT EXISTS shared_products (
  product_code TEXT PRIMARY KEY CHECK (product_code ~ '^[A-Z0-9][A-Z0-9_-]{1,31}$'),
  product_name TEXT NOT NULL CHECK (length(trim(product_name)) >= 2),
  uom TEXT NOT NULL CHECK (length(trim(uom)) >= 1),
  approved_bom_ref TEXT NOT NULL,
  bom_revision TEXT NOT NULL,
  specifications TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_shared_products_set_updated_at ON shared_products;
CREATE TRIGGER trg_shared_products_set_updated_at
  BEFORE UPDATE ON shared_products
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS shared_bom_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_code TEXT NOT NULL REFERENCES shared_products(product_code) ON DELETE RESTRICT,
  material_code TEXT NOT NULL CHECK (material_code ~ '^[A-Z0-9][A-Z0-9_-]{1,31}$'),
  material_name TEXT NOT NULL CHECK (length(trim(material_name)) >= 2),
  uom TEXT NOT NULL,
  qty_per_unit NUMERIC(12, 4) NOT NULL CHECK (qty_per_unit > 0),
  available_in_scm INTEGER NOT NULL DEFAULT 0 CHECK (available_in_scm >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_code, material_code)
);

DROP TRIGGER IF EXISTS trg_shared_bom_materials_set_updated_at ON shared_bom_materials;
CREATE TRIGGER trg_shared_bom_materials_set_updated_at
  BEFORE UPDATE ON shared_bom_materials
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

CREATE TABLE IF NOT EXISTS shared_sales_orders (
  sales_order_ref TEXT PRIMARY KEY CHECK (sales_order_ref ~ '^[A-Z0-9][A-Z0-9_-]{2,40}$'),
  customer_name TEXT NOT NULL CHECK (length(trim(customer_name)) >= 2),
  product_code TEXT NOT NULL REFERENCES shared_products(product_code) ON DELETE RESTRICT,
  ordered_qty INTEGER NOT NULL CHECK (ordered_qty > 0),
  promised_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'Confirmed' CHECK (status IN ('Confirmed', 'In Production', 'Fulfilled', 'Cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_shared_sales_orders_set_updated_at ON shared_sales_orders;
CREATE TRIGGER trg_shared_sales_orders_set_updated_at
  BEFORE UPDATE ON shared_sales_orders
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();
