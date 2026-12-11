-- Migration 003: Production-Owned Master Tables

CREATE TABLE IF NOT EXISTS operation_masters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9][A-Z0-9_-]{1,31}$'),
  name TEXT NOT NULL CHECK (length(trim(name)) >= 2),
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_operation_masters_set_updated_at ON operation_masters;
CREATE TRIGGER trg_operation_masters_set_updated_at
  BEFORE UPDATE ON operation_masters
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS operation_masters_status_idx ON operation_masters(status);

CREATE TABLE IF NOT EXISTS work_centre_masters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9][A-Z0-9_-]{1,31}$'),
  name TEXT NOT NULL CHECK (length(trim(name)) >= 2),
  location TEXT NOT NULL CHECK (length(trim(location)) >= 2),
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_work_centre_masters_set_updated_at ON work_centre_masters;
CREATE TRIGGER trg_work_centre_masters_set_updated_at
  BEFORE UPDATE ON work_centre_masters
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS work_centre_masters_status_idx ON work_centre_masters(status);

CREATE TABLE IF NOT EXISTS routing_masters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9][A-Z0-9_-]{1,31}$'),
  product_code TEXT NOT NULL REFERENCES shared_products(product_code) ON DELETE RESTRICT,
  name TEXT NOT NULL CHECK (length(trim(name)) >= 2),
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_routing_masters_set_updated_at ON routing_masters;
CREATE TRIGGER trg_routing_masters_set_updated_at
  BEFORE UPDATE ON routing_masters
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS routing_masters_product_status_idx ON routing_masters(product_code, status);

CREATE TABLE IF NOT EXISTS routing_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  routing_id UUID NOT NULL REFERENCES routing_masters(id) ON DELETE CASCADE,
  sequence INTEGER NOT NULL CHECK (sequence > 0),
  operation_id UUID NOT NULL REFERENCES operation_masters(id) ON DELETE RESTRICT,
  work_centre_id UUID NOT NULL REFERENCES work_centre_masters(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (routing_id, sequence)
);

CREATE INDEX IF NOT EXISTS routing_steps_routing_seq_idx ON routing_steps(routing_id, sequence);

CREATE TABLE IF NOT EXISTS quality_parameter_masters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9][A-Z0-9_-]{1,31}$'),
  name TEXT NOT NULL CHECK (length(trim(name)) >= 2),
  applicable_to TEXT NOT NULL CHECK (length(trim(applicable_to)) >= 2),
  inspection_criteria TEXT NOT NULL CHECK (length(trim(inspection_criteria)) >= 2),
  acceptance_criteria TEXT NOT NULL CHECK (length(trim(acceptance_criteria)) >= 2),
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_quality_parameter_masters_set_updated_at ON quality_parameter_masters;
CREATE TRIGGER trg_quality_parameter_masters_set_updated_at
  BEFORE UPDATE ON quality_parameter_masters
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS quality_parameter_masters_status_idx ON quality_parameter_masters(status);

CREATE TABLE IF NOT EXISTS defect_reason_masters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9][A-Z0-9_-]{1,31}$'),
  name TEXT NOT NULL CHECK (length(trim(name)) >= 2),
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_defect_reason_masters_set_updated_at ON defect_reason_masters;
CREATE TRIGGER trg_defect_reason_masters_set_updated_at
  BEFORE UPDATE ON defect_reason_masters
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS defect_reason_masters_status_idx ON defect_reason_masters(status);

CREATE TABLE IF NOT EXISTS downtime_reason_masters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9][A-Z0-9_-]{1,31}$'),
  name TEXT NOT NULL CHECK (length(trim(name)) >= 2),
  category TEXT NOT NULL CHECK (category IN ('Downtime', 'Production Status', 'Hold')),
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Inactive')),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_downtime_reason_masters_set_updated_at ON downtime_reason_masters;
CREATE TRIGGER trg_downtime_reason_masters_set_updated_at
  BEFORE UPDATE ON downtime_reason_masters
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

CREATE INDEX IF NOT EXISTS downtime_reason_masters_status_idx ON downtime_reason_masters(status);
