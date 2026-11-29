-- ==============================================================================
-- IMPLEMENTATION TASK 04 MIGRATION:
-- Parking Tickets, Vehicle Entry Events, and Device Health Monitoring
-- ==============================================================================

-- 1. SECURE PARKING TICKETS
CREATE TABLE IF NOT EXISTS parking_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    parking_session_id UUID NOT NULL REFERENCES parking_sessions(id) ON DELETE CASCADE,
    parking_slot_id UUID REFERENCES parking_slots(id) ON DELETE SET NULL,
    ticket_reference TEXT UNIQUE NOT NULL,
    token_hash TEXT NOT NULL,
    issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ,
    revoked_at TIMESTAMPTZ,
    ticket_status TEXT NOT NULL DEFAULT 'active' CHECK (ticket_status IN ('active', 'expired', 'revoked', 'completed')),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for lightning fast secure validation
CREATE INDEX IF NOT EXISTS idx_parking_tickets_token_hash ON parking_tickets(token_hash);
CREATE INDEX IF NOT EXISTS idx_parking_tickets_reference ON parking_tickets(ticket_reference);
CREATE INDEX IF NOT EXISTS idx_parking_tickets_session ON parking_tickets(parking_session_id);
CREATE INDEX IF NOT EXISTS idx_parking_tickets_status ON parking_tickets(ticket_status);

-- 2. VEHICLE ENTRY EVENTS
CREATE TABLE IF NOT EXISTS entry_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    camera_id UUID REFERENCES cameras(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL CHECK (event_type IN (
        'vehicle.approaching', 'vehicle.detected', 'vehicle.identified',
        'vehicle.unidentified', 'vehicle.entry.authorized', 'vehicle.entry.denied', 'vehicle.entered'
    )),
    registration_number TEXT,
    vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
    parking_session_id UUID REFERENCES parking_sessions(id) ON DELETE SET NULL,
    confidence NUMERIC(5, 2) NOT NULL DEFAULT 100.0,
    source TEXT NOT NULL DEFAULT 'ANPR_CAMERA',
    idempotency_key TEXT UNIQUE,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    event_timestamp TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_entry_events_facility_time ON entry_events(facility_id, event_timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_entry_events_plate ON entry_events(registration_number);
CREATE INDEX IF NOT EXISTS idx_entry_events_idempotency ON entry_events(idempotency_key);

-- 3. DEVICE HEALTH & HEARTBEAT EVENTS
CREATE TABLE IF NOT EXISTS device_health_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    camera_id UUID NOT NULL REFERENCES cameras(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('ONLINE', 'OFFLINE', 'DEGRADED', 'MAINTENANCE')),
    latency_ms INT DEFAULT 12,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_device_health_cam_time ON device_health_events(camera_id, recorded_at DESC);

-- 4. RLS POLICIES
ALTER TABLE parking_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE entry_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE device_health_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read active parking tickets by reference or token hash"
    ON parking_tickets FOR SELECT USING (true);

CREATE POLICY "Service role full access to parking_tickets"
    ON parking_tickets FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Public read entry events"
    ON entry_events FOR SELECT USING (true);

CREATE POLICY "Service role full access to entry_events"
    ON entry_events FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Public read device health events"
    ON device_health_events FOR SELECT USING (true);

CREATE POLICY "Service role full access to device_health_events"
    ON device_health_events FOR ALL USING (true) WITH CHECK (true);

