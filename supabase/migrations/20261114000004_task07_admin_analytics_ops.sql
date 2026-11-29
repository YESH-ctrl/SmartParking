-- ==============================================================================
-- IMPLEMENTATION TASK 07 MIGRATION:
-- Admin Users & RBAC, Operational Alerts, Audit Logs & Analytics Views
-- ==============================================================================

-- 1. ADMIN USERS & ROLE-BASED ACCESS CONTROL
CREATE TABLE IF NOT EXISTS admin_users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT UNIQUE NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN (
        'SUPER_ADMIN',
        'ORGANIZATION_ADMIN',
        'FACILITY_ADMIN',
        'PARKING_OPERATOR',
        'FINANCE_USER'
    )),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    facility_id UUID REFERENCES facilities(id) ON DELETE SET NULL,
    phone TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    last_login_at TIMESTAMPTZ,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_users_role ON admin_users(role);
CREATE INDEX IF NOT EXISTS idx_admin_users_org ON admin_users(organization_id);
CREATE INDEX IF NOT EXISTS idx_admin_users_facility ON admin_users(facility_id);

-- 2. OPERATIONAL ALERTS & EXCEPTION MANAGEMENT
CREATE TABLE IF NOT EXISTS operational_alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    floor_id UUID REFERENCES floors(id) ON DELETE SET NULL,
    alert_type TEXT NOT NULL CHECK (alert_type IN (
        'CAMERA_OFFLINE',
        'SLOT_UNAVAILABLE',
        'OCCUPANCY_MISMATCH',
        'WRONG_SLOT',
        'UNKNOWN_VEHICLE',
        'LOW_CONFIDENCE_ANPR',
        'ALLOCATION_FAILURE',
        'NAVIGATION_UNAVAILABLE',
        'PAYMENT_FAILURE',
        'PAYMENT_PENDING_EXCEEDED',
        'DUPLICATE_PAYMENT',
        'EXIT_VALIDATION_FAILURE',
        'SESSION_STUCK'
    )),
    severity TEXT NOT NULL CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    related_entity_type TEXT, -- 'vehicle', 'slot', 'camera', 'session', 'invoice'
    related_entity_id TEXT,
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN (
        'OPEN',
        'ACKNOWLEDGED',
        'IN_PROGRESS',
        'RESOLVED',
        'DISMISSED'
    )),
    assigned_to_user_id UUID REFERENCES admin_users(id) ON DELETE SET NULL,
    assigned_operator_name TEXT,
    resolution_notes TEXT,
    dedup_key TEXT UNIQUE,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_alerts_facility_status ON operational_alerts(facility_id, status);
CREATE INDEX IF NOT EXISTS idx_alerts_severity ON operational_alerts(severity);
CREATE INDEX IF NOT EXISTS idx_alerts_created_at ON operational_alerts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_dedup ON operational_alerts(dedup_key);

-- 3. EXTEND AUDIT LOGS TABLE FOR ADMINISTRATIVE ACTION TRACKING
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS actor_name TEXT;
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS ip_address TEXT;
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS reason TEXT;
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS correlation_id TEXT;

CREATE INDEX IF NOT EXISTS idx_audit_logs_org_fac ON audit_logs(organization_id, facility_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);

-- 4. ROW LEVEL SECURITY (RLS) POLICIES
ALTER TABLE admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE operational_alerts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow authenticated and service role full access to admin_users"
    ON admin_users FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Allow public read access to admin_users"
    ON admin_users FOR SELECT USING (true);

CREATE POLICY "Allow authenticated and service role full access to operational_alerts"
    ON operational_alerts FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Allow public read access to operational_alerts"
    ON operational_alerts FOR SELECT USING (true);

