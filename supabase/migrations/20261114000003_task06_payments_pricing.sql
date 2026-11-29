-- ==============================================================================
-- IMPLEMENTATION TASK 06 MIGRATION:
-- Parking Payments, Dynamic Pricing & Transaction Management
-- ==============================================================================

-- 1. CONFIGURABLE PRICING PLANS
CREATE TABLE IF NOT EXISTS pricing_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    facility_id UUID REFERENCES facilities(id) ON DELETE CASCADE,
    plan_name TEXT NOT NULL,
    plan_code TEXT NOT NULL,
    description TEXT,
    currency TEXT NOT NULL DEFAULT 'INR',
    grace_period_minutes INT NOT NULL DEFAULT 15,
    max_daily_cap NUMERIC(10, 2) NOT NULL DEFAULT 500.00,
    lost_ticket_fee NUMERIC(10, 2) NOT NULL DEFAULT 300.00,
    is_active BOOLEAN NOT NULL DEFAULT true,
    is_default BOOLEAN NOT NULL DEFAULT false,
    effective_from TIMESTAMPTZ NOT NULL DEFAULT now(),
    effective_to TIMESTAMPTZ,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pricing_plans_facility ON pricing_plans(facility_id);
CREATE INDEX IF NOT EXISTS idx_pricing_plans_active ON pricing_plans(is_active);
CREATE INDEX IF NOT EXISTS idx_pricing_plans_code ON pricing_plans(plan_code);

-- 2. VEHICLE CATEGORY PRICING RULES (First hour, additional hour, multipliers)
CREATE TABLE IF NOT EXISTS pricing_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id UUID NOT NULL REFERENCES pricing_plans(id) ON DELETE CASCADE,
    vehicle_category TEXT NOT NULL,
    pricing_type TEXT NOT NULL DEFAULT 'HOURLY' CHECK (pricing_type IN ('HOURLY', 'PER_MINUTE', 'FLAT', 'SLAB')),
    first_hour_rate NUMERIC(10, 2) NOT NULL DEFAULT 40.00,
    additional_hour_rate NUMERIC(10, 2) NOT NULL DEFAULT 20.00,
    per_minute_rate NUMERIC(10, 2) NOT NULL DEFAULT 0.50,
    flat_rate NUMERIC(10, 2) NOT NULL DEFAULT 50.00,
    overnight_rate NUMERIC(10, 2) NOT NULL DEFAULT 150.00,
    weekend_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.00,
    peak_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.00,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pricing_rules_plan ON pricing_rules(plan_id);
CREATE INDEX IF NOT EXISTS idx_pricing_rules_category ON pricing_rules(plan_id, vehicle_category);

-- 3. INVOICES
CREATE TABLE IF NOT EXISTS invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    parking_session_id UUID REFERENCES parking_sessions(id) ON DELETE SET NULL,
    ticket_id UUID REFERENCES parking_tickets(id) ON DELETE SET NULL,
    invoice_number TEXT NOT NULL UNIQUE,
    vehicle_registration TEXT,
    vehicle_category TEXT NOT NULL DEFAULT 'SEDAN',
    entry_time TIMESTAMPTZ NOT NULL,
    exit_time TIMESTAMPTZ NOT NULL,
    total_duration_minutes INT NOT NULL,
    billable_duration_minutes INT NOT NULL,
    grace_period_minutes INT NOT NULL DEFAULT 0,
    pricing_plan_id UUID REFERENCES pricing_plans(id) ON DELETE SET NULL,
    pricing_plan_code TEXT,
    base_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    additional_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    tax_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    total_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
    currency TEXT NOT NULL DEFAULT 'INR',
    payment_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (payment_status IN ('PENDING', 'PAID', 'EXEMPT', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED')),
    itemized_breakdown JSONB NOT NULL DEFAULT '[]'::jsonb,
    idempotency_key TEXT UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_invoices_session ON invoices(parking_session_id);
CREATE INDEX IF NOT EXISTS idx_invoices_facility ON invoices(facility_id);
CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(payment_status);
CREATE INDEX IF NOT EXISTS idx_invoices_number ON invoices(invoice_number);

-- 4. PAYMENT TRANSACTIONS
CREATE TABLE IF NOT EXISTS payment_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    parking_session_id UUID REFERENCES parking_sessions(id) ON DELETE SET NULL,
    transaction_reference TEXT NOT NULL UNIQUE,
    payment_method TEXT NOT NULL CHECK (payment_method IN ('UPI', 'CARD', 'NET_BANKING', 'WALLET', 'CASH', 'FASTAG', 'EXEMPTION')),
    payment_provider TEXT NOT NULL DEFAULT 'SIMULATED' CHECK (payment_provider IN ('SIMULATED', 'RAZORPAY', 'STRIPE', 'CASH_REGISTER')),
    provider_order_id TEXT,
    provider_payment_id TEXT,
    provider_signature TEXT,
    amount NUMERIC(10, 2) NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    status TEXT NOT NULL DEFAULT 'INITIATED' CHECK (status IN ('INITIATED', 'PENDING', 'SUCCESS', 'FAILED', 'CANCELLED', 'EXPIRED', 'REFUNDED', 'PARTIALLY_REFUNDED')),
    paid_at TIMESTAMPTZ,
    error_code TEXT,
    error_message TEXT,
    idempotency_key TEXT UNIQUE,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_tx_invoice ON payment_transactions(invoice_id);
CREATE INDEX IF NOT EXISTS idx_payment_tx_session ON payment_transactions(parking_session_id);
CREATE INDEX IF NOT EXISTS idx_payment_tx_status ON payment_transactions(status);
CREATE INDEX IF NOT EXISTS idx_payment_tx_ref ON payment_transactions(transaction_reference);

-- 5. REFUNDS
CREATE TABLE IF NOT EXISTS refunds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    payment_transaction_id UUID NOT NULL REFERENCES payment_transactions(id) ON DELETE CASCADE,
    invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    refund_reference TEXT NOT NULL UNIQUE,
    amount NUMERIC(10, 2) NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('PENDING', 'COMPLETED', 'FAILED')),
    authorized_by TEXT NOT NULL DEFAULT 'OPERATOR',
    provider_refund_id TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_refunds_payment ON refunds(payment_transaction_id);
CREATE INDEX IF NOT EXISTS idx_refunds_invoice ON refunds(invoice_id);

-- 6. FINANCIAL AUDIT LOGS (Immutable record of financial changes)
CREATE TABLE IF NOT EXISTS financial_audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    action TEXT NOT NULL,
    actor TEXT NOT NULL DEFAULT 'SYSTEM',
    actor_role TEXT NOT NULL DEFAULT 'SYSTEM',
    amount NUMERIC(10, 2),
    currency TEXT DEFAULT 'INR',
    previous_state JSONB,
    new_state JSONB,
    reason TEXT,
    ip_address TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fin_audit_entity ON financial_audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_fin_audit_created ON financial_audit_logs(created_at);

-- 7. ROW LEVEL SECURITY POLICIES
ALTER TABLE pricing_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE pricing_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE refunds ENABLE ROW LEVEL SECURITY;
ALTER TABLE financial_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read pricing plans" ON pricing_plans FOR SELECT USING (is_active = true);
CREATE POLICY "Service full pricing plans" ON pricing_plans FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Public read pricing rules" ON pricing_rules FOR SELECT USING (true);
CREATE POLICY "Service full pricing rules" ON pricing_rules FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Public read invoices" ON invoices FOR SELECT USING (true);
CREATE POLICY "Service full invoices" ON invoices FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Public read payment transactions" ON payment_transactions FOR SELECT USING (true);
CREATE POLICY "Service full payment transactions" ON payment_transactions FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Public read refunds" ON refunds FOR SELECT USING (true);
CREATE POLICY "Service full refunds" ON refunds FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Public read audit logs" ON financial_audit_logs FOR SELECT USING (true);
CREATE POLICY "Service full audit logs" ON financial_audit_logs FOR ALL USING (true) WITH CHECK (true);

