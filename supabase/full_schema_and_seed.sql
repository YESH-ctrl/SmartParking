-- ==============================================================================
-- ParkIQ Smart Vehicle Parking Management System
-- Schema Migration: 20261114000000_create_smart_parking_schema.sql
-- Production Multi-Tenant Scalable Architecture
-- ==============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==============================================================================
-- 1. ORGANIZATIONS & MULTI-TENANCY
-- ==============================================================================
CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS organization_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'operator', 'viewer')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(organization_id, user_id)
);

CREATE TABLE IF NOT EXISTS facilities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    facility_code TEXT NOT NULL,
    address TEXT,
    timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(organization_id, facility_code)
);

CREATE TABLE IF NOT EXISTS floors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    floor_name TEXT NOT NULL,
    floor_number INT NOT NULL,
    display_order INT NOT NULL DEFAULT 1,
    max_clearance_height_mm INT NOT NULL DEFAULT 2400,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(facility_id, floor_number)
);

-- ==============================================================================
-- 2. PARKING MAPS, VERSIONING & INDEPENDENT GEOMETRY
-- ==============================================================================
CREATE TABLE IF NOT EXISTS parking_maps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    floor_id UUID NOT NULL REFERENCES floors(id) ON DELETE CASCADE,
    map_name TEXT NOT NULL,
    map_code TEXT NOT NULL,
    description TEXT,
    active_version_id UUID, -- Foreign key constraint added after map_versions table created
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(floor_id, map_code)
);

CREATE TABLE IF NOT EXISTS map_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    parking_map_id UUID NOT NULL REFERENCES parking_maps(id) ON DELETE CASCADE,
    version_number INT NOT NULL,
    original_blueprint_path TEXT NOT NULL DEFAULT '/Parking_slot.jpeg',
    coordinate_system TEXT NOT NULL DEFAULT 'LOCAL_PIXEL_CAD',
    coordinate_unit TEXT NOT NULL DEFAULT 'PX',
    calibration_metadata JSONB NOT NULL DEFAULT '{"viewBox": "0 0 736 434", "width": 736, "height": 434, "aspectRatio": 1.695}'::jsonb,
    status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'processing', 'review_required', 'validated', 'published', 'archived')),
    published_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(parking_map_id, version_number)
);

-- Add foreign key constraint back to parking_maps
ALTER TABLE parking_maps 
    ADD CONSTRAINT fk_parking_maps_active_version 
    FOREIGN KEY (active_version_id) 
    REFERENCES map_versions(id) 
    ON DELETE SET NULL;

-- ==============================================================================
-- 3. VEHICLE CATEGORIES REGISTRY
-- ==============================================================================
CREATE TABLE IF NOT EXISTS vehicle_categories (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    default_length_mm INT NOT NULL,
    default_width_mm INT NOT NULL,
    default_height_mm INT NOT NULL,
    min_clearance_mm INT NOT NULL,
    hourly_rate_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.0,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ==============================================================================
-- 4. PARKING SLOTS INVENTORY
-- ==============================================================================
CREATE TABLE IF NOT EXISTS parking_slots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    floor_id UUID NOT NULL REFERENCES floors(id) ON DELETE CASCADE,
    slot_code TEXT NOT NULL,
    row_code TEXT NOT NULL,
    slot_number TEXT NOT NULL,
    zone_id TEXT,
    slot_type TEXT NOT NULL DEFAULT 'STANDARD' CHECK (slot_type IN ('TWO_WHEELER', 'COMPACT', 'STANDARD', 'LARGE', 'OVERSIZED')),
    length_mm INT NOT NULL DEFAULT 5000,
    width_mm INT NOT NULL DEFAULT 2500,
    height_clearance_mm INT NOT NULL DEFAULT 2400,
    supported_vehicle_categories TEXT[] NOT NULL DEFAULT ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'],
    current_status TEXT NOT NULL DEFAULT 'available' CHECK (current_status IN ('available', 'allocated', 'occupied', 'temporarily_unavailable', 'disabled', 'verification_required')),
    active_session_id UUID,
    is_enabled BOOLEAN NOT NULL DEFAULT true,
    is_accessible BOOLEAN NOT NULL DEFAULT false,
    has_ev_charging BOOLEAN NOT NULL DEFAULT false,
    entry_distance_meters NUMERIC(6, 2) NOT NULL DEFAULT 15.0,
    state_version BIGINT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(floor_id, slot_code)
);

-- Link map elements to versioned blueprints and permanent slot IDs
CREATE TABLE IF NOT EXISTS map_elements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    map_version_id UUID NOT NULL REFERENCES map_versions(id) ON DELETE CASCADE,
    parking_slot_id UUID REFERENCES parking_slots(id) ON DELETE SET NULL,
    element_type TEXT NOT NULL CHECK (element_type IN (
        'parking_slot', 'driving_lane', 'obstacle', 'column', 'wall', 
        'entry_point', 'exit_point', 'pedestrian_path', 'directional_marker', 'restricted_area'
    )),
    geometry JSONB NOT NULL,
    properties JSONB NOT NULL DEFAULT '{}'::jsonb,
    display_order INT NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ==============================================================================
-- 5. VEHICLES & PARKING SESSIONS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS vehicles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    registration_number TEXT NOT NULL,
    category_id TEXT NOT NULL REFERENCES vehicle_categories(id),
    length_mm INT NOT NULL,
    width_mm INT NOT NULL,
    height_mm INT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(organization_id, registration_number)
);

CREATE TABLE IF NOT EXISTS parking_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    vehicle_id UUID NOT NULL REFERENCES vehicles(id) ON DELETE RESTRICT,
    entry_time TIMESTAMPTZ NOT NULL DEFAULT now(),
    allocated_at TIMESTAMPTZ,
    parked_at TIMESTAMPTZ,
    exit_time TIMESTAMPTZ,
    session_status TEXT NOT NULL DEFAULT 'created' CHECK (session_status IN (
        'created', 'vehicle_identified', 'allocated', 'approaching', 
        'parking_detected', 'occupied_confirmed', 'verification_required', 
        'exit_detected', 'completed', 'cancelled'
    )),
    entry_source TEXT NOT NULL DEFAULT 'KIOSK-01',
    exit_source TEXT,
    allocated_slot_id UUID REFERENCES parking_slots(id) ON DELETE SET NULL,
    ticket_token TEXT UNIQUE NOT NULL DEFAULT gen_random_uuid()::text,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Link active session back to parking slots
ALTER TABLE parking_slots 
    ADD CONSTRAINT fk_parking_slots_active_session 
    FOREIGN KEY (active_session_id) 
    REFERENCES parking_sessions(id) 
    ON DELETE SET NULL;

-- ==============================================================================
-- 6. SLOT ALLOCATION, OCCUPANCY HISTORY & CONCURRENCY
-- ==============================================================================
CREATE TABLE IF NOT EXISTS slot_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    parking_session_id UUID NOT NULL REFERENCES parking_sessions(id) ON DELETE CASCADE,
    parking_slot_id UUID NOT NULL REFERENCES parking_slots(id) ON DELETE RESTRICT,
    allocated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    released_at TIMESTAMPTZ,
    allocation_status TEXT NOT NULL DEFAULT 'active' CHECK (allocation_status IN ('active', 'completed', 'cancelled', 'reassigned')),
    allocation_score NUMERIC(8, 2),
    allocation_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Database-Level Guarantee: A slot cannot have more than one active allocation
CREATE UNIQUE INDEX IF NOT EXISTS unique_active_slot_allocation 
    ON slot_allocations (parking_slot_id) 
    WHERE allocation_status = 'active';

CREATE TABLE IF NOT EXISTS slot_status_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    floor_id UUID NOT NULL REFERENCES floors(id) ON DELETE CASCADE,
    parking_slot_id UUID NOT NULL REFERENCES parking_slots(id) ON DELETE CASCADE,
    previous_status TEXT,
    new_status TEXT NOT NULL,
    parking_session_id UUID REFERENCES parking_sessions(id) ON DELETE SET NULL,
    changed_by TEXT NOT NULL DEFAULT 'SYSTEM',
    change_source TEXT NOT NULL DEFAULT 'ENGINE',
    event_timestamp TIMESTAMPTZ NOT NULL DEFAULT now(),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS occupancy_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    floor_id UUID NOT NULL REFERENCES floors(id) ON DELETE CASCADE,
    parking_slot_id UUID NOT NULL REFERENCES parking_slots(id) ON DELETE CASCADE,
    vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
    parking_session_id UUID REFERENCES parking_sessions(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL,
    event_source TEXT NOT NULL,
    confidence NUMERIC(5, 2) NOT NULL DEFAULT 100.0,
    idempotency_key TEXT UNIQUE,
    event_timestamp TIMESTAMPTZ NOT NULL DEFAULT now(),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- ==============================================================================
-- 7. TRANSACTIONS & PAYMENTS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    parking_session_id UUID NOT NULL REFERENCES parking_sessions(id) ON DELETE CASCADE,
    transaction_type TEXT NOT NULL CHECK (transaction_type IN ('parking_charge', 'additional_charge', 'refund', 'adjustment')),
    amount NUMERIC(10, 2) NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    transaction_status TEXT NOT NULL DEFAULT 'pending' CHECK (transaction_status IN ('pending', 'successful', 'failed', 'refunded', 'partially_refunded', 'cancelled')),
    reference_number TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id UUID NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    payment_method TEXT NOT NULL,
    payment_provider TEXT,
    provider_reference TEXT,
    amount NUMERIC(10, 2) NOT NULL,
    currency TEXT NOT NULL DEFAULT 'INR',
    payment_status TEXT NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'successful', 'failed', 'refunded')),
    paid_at TIMESTAMPTZ,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ==============================================================================
-- 8. CAMERAS & IOT MONITORING
-- ==============================================================================
CREATE TABLE IF NOT EXISTS cameras (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    floor_id UUID NOT NULL REFERENCES floors(id) ON DELETE CASCADE,
    camera_code TEXT NOT NULL,
    camera_name TEXT NOT NULL,
    camera_type TEXT NOT NULL DEFAULT 'ANPR_OVERHEAD',
    location_description TEXT,
    connection_status TEXT NOT NULL DEFAULT 'ONLINE' CHECK (connection_status IN ('ONLINE', 'OFFLINE', 'DEGRADED', 'MAINTENANCE')),
    configuration JSONB NOT NULL DEFAULT '{}'::jsonb,
    last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(facility_id, camera_code)
);

CREATE TABLE IF NOT EXISTS camera_slot_associations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    camera_id UUID NOT NULL REFERENCES cameras(id) ON DELETE CASCADE,
    parking_slot_id UUID NOT NULL REFERENCES parking_slots(id) ON DELETE CASCADE,
    coverage_geometry JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(camera_id, parking_slot_id)
);

CREATE TABLE IF NOT EXISTS camera_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    camera_id UUID NOT NULL REFERENCES cameras(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL,
    idempotency_key TEXT UNIQUE,
    event_timestamp TIMESTAMPTZ NOT NULL DEFAULT now(),
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    processing_status TEXT NOT NULL DEFAULT 'PROCESSED' CHECK (processing_status IN ('PENDING', 'PROCESSED', 'FLAGGED', 'RESOLVED', 'IGNORED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS vehicle_detections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    camera_event_id UUID REFERENCES camera_events(id) ON DELETE SET NULL,
    camera_id UUID NOT NULL REFERENCES cameras(id) ON DELETE CASCADE,
    vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
    registration_number_detected TEXT NOT NULL,
    detection_confidence NUMERIC(5, 2) NOT NULL,
    associated_slot_id UUID REFERENCES parking_slots(id) ON DELETE SET NULL,
    parking_session_id UUID REFERENCES parking_sessions(id) ON DELETE SET NULL,
    verification_status TEXT NOT NULL DEFAULT 'unverified' CHECK (verification_status IN ('verified', 'unverified', 'mismatched', 'overridden')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ==============================================================================
-- 9. INDOOR NAVIGATION GRAPH
-- ==============================================================================
CREATE TABLE IF NOT EXISTS navigation_nodes (
    id TEXT NOT NULL,
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    floor_id UUID NOT NULL REFERENCES floors(id) ON DELETE CASCADE,
    map_version_id UUID NOT NULL REFERENCES map_versions(id) ON DELETE CASCADE,
    node_type TEXT NOT NULL CHECK (node_type IN ('ENTRY', 'EXIT', 'LANE_INTERSECTION', 'PARKING_SLOT', 'ELEVATOR', 'PEDESTRIAN_DOOR')),
    x_coordinate NUMERIC(8, 2) NOT NULL,
    y_coordinate NUMERIC(8, 2) NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    PRIMARY KEY (map_version_id, id)
);

CREATE TABLE IF NOT EXISTS navigation_edges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    map_version_id UUID NOT NULL REFERENCES map_versions(id) ON DELETE CASCADE,
    source_node_id TEXT NOT NULL,
    destination_node_id TEXT NOT NULL,
    distance NUMERIC(8, 2) NOT NULL,
    direction TEXT,
    is_one_way BOOLEAN NOT NULL DEFAULT false,
    is_enabled BOOLEAN NOT NULL DEFAULT true,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);

-- ==============================================================================
-- 10. SYSTEM AUDIT LOGS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    facility_id UUID REFERENCES facilities(id) ON DELETE SET NULL,
    actor_user_id UUID,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    previous_data JSONB,
    new_data JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ==============================================================================
-- 11. INDEXES FOR HIGH-PERFORMANCE QUERY PATTERNS
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_slots_facility_floor_status ON parking_slots(facility_id, floor_id, current_status);
CREATE INDEX IF NOT EXISTS idx_slots_floor_status ON parking_slots(floor_id, current_status);
CREATE INDEX IF NOT EXISTS idx_slots_slot_code ON parking_slots(slot_code);
CREATE INDEX IF NOT EXISTS idx_slots_active_session ON parking_slots(active_session_id) WHERE active_session_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sessions_vehicle_status ON parking_sessions(vehicle_id, session_status);
CREATE INDEX IF NOT EXISTS idx_sessions_facility_status ON parking_sessions(facility_id, session_status);
CREATE INDEX IF NOT EXISTS idx_vehicles_registration ON vehicles(organization_id, registration_number);
CREATE INDEX IF NOT EXISTS idx_slot_status_history_slot_time ON slot_status_history(parking_slot_id, event_timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_occupancy_events_slot_time ON occupancy_events(parking_slot_id, event_timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_camera_events_facility_time ON camera_events(facility_id, event_timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_transactions_session ON transactions(parking_session_id);
CREATE INDEX IF NOT EXISTS idx_map_elements_version ON map_elements(map_version_id, element_type);
CREATE INDEX IF NOT EXISTS idx_map_versions_map_status ON map_versions(parking_map_id, status);

-- ==============================================================================
-- 12. DATABASE VIEWS FOR INSTANT AGGREGATION
-- ==============================================================================
CREATE OR REPLACE VIEW view_floor_slot_availability AS
SELECT 
    f.id AS floor_id,
    f.floor_name,
    f.facility_id,
    COUNT(s.id) AS total_slots,
    COUNT(s.id) FILTER (WHERE s.current_status = 'available' AND s.is_enabled) AS available_slots,
    COUNT(s.id) FILTER (WHERE s.current_status = 'allocated') AS allocated_slots,
    COUNT(s.id) FILTER (WHERE s.current_status = 'occupied') AS occupied_slots,
    COUNT(s.id) FILTER (WHERE s.current_status = 'temporarily_unavailable') AS releasing_slots,
    COUNT(s.id) FILTER (WHERE s.current_status = 'disabled' OR NOT s.is_enabled) AS disabled_slots,
    COUNT(s.id) FILTER (WHERE s.current_status = 'verification_required') AS pending_verification_slots,
    ROUND(
        (COUNT(s.id) FILTER (WHERE s.current_status IN ('occupied', 'allocated'))::numeric / 
        NULLIF(COUNT(s.id) FILTER (WHERE s.is_enabled), 0)::numeric) * 100, 
        1
    ) AS occupancy_percentage
FROM floors f
LEFT JOIN parking_slots s ON s.floor_id = f.id
GROUP BY f.id, f.floor_name, f.facility_id;

-- ==============================================================================
-- 13. TRANSACTIONAL ATOMIC ALLOCATION STORED PROCEDURE
-- ==============================================================================
CREATE OR REPLACE FUNCTION allocate_slot_atomic(
    p_session_id UUID,
    p_vehicle_id UUID,
    p_category_id TEXT,
    p_length_mm INT,
    p_width_mm INT,
    p_height_mm INT,
    p_facility_id UUID,
    p_floor_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_session RECORD;
    v_slot RECORD;
    v_allocation_id UUID;
    v_result JSONB;
BEGIN
    -- 1. Verify parking session
    SELECT * INTO v_session
    FROM parking_sessions
    WHERE id = p_session_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Parking session % not found', p_session_id;
    END IF;

    IF v_session.session_status NOT IN ('created', 'vehicle_identified') THEN
        RAISE EXCEPTION 'Session % is in status %, cannot allocate', p_session_id, v_session.session_status;
    END IF;

    -- 2. Select compatible slot using Row-Level Lock with FOR UPDATE SKIP LOCKED
    SELECT s.* INTO v_slot
    FROM parking_slots s
    WHERE s.facility_id = p_facility_id
      AND s.floor_id = p_floor_id
      AND s.is_enabled = true
      AND s.current_status = 'available'
      AND s.length_mm >= (p_length_mm + 300)
      AND s.width_mm >= (p_width_mm + 300)
      AND s.height_clearance_mm >= (p_height_mm + 150)
      AND (UPPER(p_category_id) = ANY(s.supported_vehicle_categories) OR LOWER(p_category_id) = ANY(s.supported_vehicle_categories) OR 'STANDARD' = ANY(s.supported_vehicle_categories))
    ORDER BY 
        -- Snug fit: minimize wasted footprint
        ((s.length_mm * s.width_mm) - (p_length_mm * p_width_mm)) ASC,
        s.entry_distance_meters ASC
    LIMIT 1
    FOR UPDATE SKIP LOCKED;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No compatible available parking bay found for vehicle dimensions (% x % mm)', p_length_mm, p_width_mm;
    END IF;

    -- 3. Create allocation record
    INSERT INTO slot_allocations (
        organization_id,
        facility_id,
        parking_session_id,
        parking_slot_id,
        allocation_status,
        allocation_score,
        allocation_metadata
    ) VALUES (
        v_session.organization_id,
        p_facility_id,
        p_session_id,
        v_slot.id,
        'active',
        95.0,
        jsonb_build_object(
            'vehicle_category', p_category_id,
            'slot_code', v_slot.slot_code,
            'slot_number', v_slot.slot_number
        )
    ) RETURNING id INTO v_allocation_id;

    -- 4. Update slot status to allocated with state version increment
    UPDATE parking_slots
    SET current_status = 'allocated',
        active_session_id = p_session_id,
        state_version = state_version + 1,
        updated_at = now()
    WHERE id = v_slot.id;

    -- 5. Update parking session to allocated
    UPDATE parking_sessions
    SET session_status = 'allocated',
        allocated_at = now(),
        allocated_slot_id = v_slot.id,
        updated_at = now()
    WHERE id = p_session_id;

    -- 6. Record status history audit
    INSERT INTO slot_status_history (
        organization_id,
        facility_id,
        floor_id,
        parking_slot_id,
        previous_status,
        new_status,
        parking_session_id,
        changed_by,
        change_source,
        event_timestamp,
        metadata
    ) VALUES (
        v_session.organization_id,
        p_facility_id,
        p_floor_id,
        v_slot.id,
        'available',
        'allocated',
        p_session_id,
        'ALLOCATION_ENGINE',
        'allocate_slot_atomic',
        now(),
        jsonb_build_object('allocation_id', v_allocation_id)
    );

    -- 7. Build result object
    v_result := jsonb_build_object(
        'success', true,
        'allocation_id', v_allocation_id,
        'slot_id', v_slot.id,
        'slot_code', v_slot.slot_code,
        'slot_number', v_slot.slot_number,
        'floor_id', v_slot.floor_id,
        'session_id', p_session_id
    );

    RETURN v_result;
END;
$$;

-- ==============================================================================
-- 14. ROW LEVEL SECURITY (RLS) POLICIES
-- ==============================================================================
ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE facilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE floors ENABLE ROW LEVEL SECURITY;
ALTER TABLE parking_maps ENABLE ROW LEVEL SECURITY;
ALTER TABLE map_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE map_elements ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicle_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE parking_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE parking_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE slot_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE slot_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE occupancy_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE cameras ENABLE ROW LEVEL SECURITY;
ALTER TABLE camera_slot_associations ENABLE ROW LEVEL SECURITY;
ALTER TABLE camera_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE vehicle_detections ENABLE ROW LEVEL SECURITY;
ALTER TABLE navigation_nodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE navigation_edges ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Anonymous and Authenticated read policies for public catalog
CREATE POLICY "Public read access to vehicle categories" 
    ON vehicle_categories FOR SELECT USING (true);

CREATE POLICY "Public read access to published map versions" 
    ON map_versions FOR SELECT USING (status = 'published');

CREATE POLICY "Public read access to map elements of published maps" 
    ON map_elements FOR SELECT USING (
        EXISTS (
            SELECT 1 FROM map_versions mv 
            WHERE mv.id = map_elements.map_version_id AND mv.status = 'published'
        )
    );

CREATE POLICY "Public read access to parking slots" 
    ON parking_slots FOR SELECT USING (true);

CREATE POLICY "Public read access to navigation graph of published maps" 
    ON navigation_nodes FOR SELECT USING (true);

CREATE POLICY "Public read access to navigation edges of published maps" 
    ON navigation_edges FOR SELECT USING (true);

CREATE POLICY "Public read access to facilities and floors" 
    ON facilities FOR SELECT USING (is_active = true);

CREATE POLICY "Public read access to active floors" 
    ON floors FOR SELECT USING (is_active = true);

-- Service Role / Admin Definer full write access
CREATE POLICY "Service role full access to organizations" 
    ON organizations FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access to facilities" 
    ON facilities FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access to parking_slots" 
    ON parking_slots FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access to vehicles" 
    ON vehicles FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access to parking_sessions" 
    ON parking_sessions FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access to slot_allocations" 
    ON slot_allocations FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access to slot_status_history" 
    ON slot_status_history FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access to occupancy_events" 
    ON occupancy_events FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access to transactions" 
    ON transactions FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access to payments" 
    ON payments FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access to cameras" 
    ON cameras FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access to camera_events" 
    ON camera_events FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access to vehicle_detections" 
    ON vehicle_detections FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Service role full access to audit_logs" 
    ON audit_logs FOR ALL USING (true) WITH CHECK (true);
-- ==============================================================================
-- ParkIQ Smart Vehicle Parking Management System - Idempotent Seed Data
-- 111 Bays Extracted from CAD Blueprint (Parking_slot.jpeg)
-- ==============================================================================

-- 1. Organizations
INSERT INTO organizations (id, name, slug)
VALUES ('00000000-0000-0000-0000-000000000001', 'XYZ Retail Group', 'xyz-retail-group')
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;

-- 2. Facilities
INSERT INTO facilities (id, organization_id, name, facility_code, address, timezone)
VALUES ('00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'XYZ Mega Mall', 'XYZ-MALL-MAIN', '100 Metro Boulevard, Central Mall District', 'Asia/Kolkata')
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;

-- 3. Floors
INSERT INTO floors (id, facility_id, floor_name, floor_number, display_order, max_clearance_height_mm)
VALUES ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000002', 'Basement 1 (CAD Blueprint)', -1, 1, 2400)
ON CONFLICT (id) DO UPDATE SET floor_name = EXCLUDED.floor_name;

-- 4. Parking Map
INSERT INTO parking_maps (id, facility_id, floor_id, map_name, map_code, description)
VALUES ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1 Main Parking Layout', 'MAP-B1-CAD', 'Master AutoCAD blueprint replication with 111 verified bays')
ON CONFLICT (id) DO UPDATE SET map_name = EXCLUDED.map_name;

-- 5. Map Version (Published)
INSERT INTO map_versions (id, parking_map_id, version_number, original_blueprint_path, coordinate_system, coordinate_unit, calibration_metadata, status, published_at)
VALUES (
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0000-000000000004',
    1,
    '/Parking_slot.jpeg',
    'LOCAL_PIXEL_CAD',
    'PX',
    '{"viewBox": "0 0 736 434", "width": 736, "height": 434, "aspectRatio": 1.695}'::jsonb,
    'published',
    now()
)
ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status;

-- Update active version
UPDATE parking_maps SET active_version_id = '00000000-0000-0000-0000-000000000005' WHERE id = '00000000-0000-0000-0000-000000000004';

-- 6. Vehicle Categories
INSERT INTO vehicle_categories (id, name, default_length_mm, default_width_mm, default_height_mm, min_clearance_mm, hourly_rate_multiplier, metadata)
VALUES
    ('two_wheeler', 'Two-Wheeler', 2100, 900, 1200, 200, 0.4, '{"icon": "bike"}'::jsonb),
    ('hatchback', 'Hatchback', 3850, 1680, 1520, 300, 0.8, '{"icon": "car"}'::jsonb),
    ('compact_car', 'Compact Car', 4000, 1700, 1500, 300, 0.9, '{"icon": "car"}'::jsonb),
    ('sedan', 'Sedan', 4600, 1780, 1450, 350, 1.0, '{"icon": "car"}'::jsonb),
    ('compact_suv', 'Compact SUV', 4300, 1790, 1630, 350, 1.1, '{"icon": "suv"}'::jsonb),
    ('midsize_suv', 'Mid-size SUV', 4750, 1890, 1750, 400, 1.25, '{"icon": "suv"}'::jsonb),
    ('fullsize_suv', 'Full-size SUV', 5100, 2000, 1880, 450, 1.5, '{"icon": "suv"}'::jsonb),
    ('muv', 'MUV', 4550, 1750, 1700, 350, 1.2, '{"icon": "van"}'::jsonb),
    ('van', 'Van', 4900, 1900, 1950, 400, 1.3, '{"icon": "van"}'::jsonb),
    ('oversized', 'Oversized Vehicle', 5600, 2100, 2200, 500, 2.0, '{"icon": "truck"}'::jsonb)
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, hourly_rate_multiplier = EXCLUDED.hourly_rate_multiplier;

-- 7. Cameras (CAM-01 to CAM-06)
INSERT INTO cameras (id, organization_id, facility_id, floor_id, camera_code, camera_name, camera_type, location_description, connection_status)
VALUES
    ('00000000-0000-0000-0001-000000000001', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'CAM-01', 'High-Res Entry ANPR Camera', 'ANPR_ENTRY', 'Positioned over INGRESO Entry Gate', 'ONLINE'),
    ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'CAM-02', 'East & Accessible Bays Camera', 'OVERHEAD_BAYS', 'Mount covering Zone East (Bays 1-8)', 'ONLINE'),
    ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'CAM-03', 'North Wall Perimeter Camera', 'OVERHEAD_BAYS', 'Mount covering Zone North (Bays 9-37)', 'ONLINE'),
    ('00000000-0000-0000-0001-000000000004', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'CAM-04', 'West Wall & SALIDA Exit Camera', 'ANPR_EXIT', 'Mount covering Zone West and Exit Gate', 'ONLINE'),
    ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'CAM-05', 'Center Island South Camera', 'OVERHEAD_BAYS', 'Mount covering Row CS (Bays 68-89)', 'ONLINE'),
    ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'CAM-06', 'Center Island North Camera', 'OVERHEAD_BAYS', 'Mount covering Row CN (Bays 90-111)', 'ONLINE')
ON CONFLICT (facility_id, camera_code) DO UPDATE SET camera_name = EXCLUDED.camera_name, connection_status = EXCLUDED.connection_status;

-- 8. Parking Slots (111 Verified Blueprint Bays)
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000008', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-E08', 'ROW_E', '8', 'ZONE_EAST', 'COMPACT', 4200, 2200, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 10.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000008',
    'parking_slot',
    '{"x": 657, "y": 77, "width": 41, "height": 21, "orientation": "H"}'::jsonb,
    '{"slotNumber": "8", "row": "East Wall", "slotCode": "B1-E08"}'::jsonb,
    8
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000008', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000007', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-E07', 'ROW_E', '7', 'ZONE_EAST', 'COMPACT', 4200, 2200, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 11.5)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000007',
    'parking_slot',
    '{"x": 657, "y": 98, "width": 41, "height": 20, "orientation": "H"}'::jsonb,
    '{"slotNumber": "7", "row": "East Wall", "slotCode": "B1-E07"}'::jsonb,
    7
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000007', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000006', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-E06', 'ROW_E', '6', 'ZONE_EAST', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 13.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000006',
    'parking_slot',
    '{"x": 657, "y": 118, "width": 41, "height": 21, "orientation": "H"}'::jsonb,
    '{"slotNumber": "6", "row": "East Wall", "slotCode": "B1-E06"}'::jsonb,
    6
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000006', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000005', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-E05', 'ROW_E', '5', 'ZONE_EAST', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'occupied', true, false, false, 14.5)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000005',
    'parking_slot',
    '{"x": 657, "y": 139, "width": 41, "height": 21, "orientation": "H"}'::jsonb,
    '{"slotNumber": "5", "row": "East Wall", "slotCode": "B1-E05"}'::jsonb,
    5
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000005', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000004', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-E04', 'ROW_E', '4', 'ZONE_EAST', 'LARGE', 5600, 2800, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, true, false, 16.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000004',
    'parking_slot',
    '{"x": 657, "y": 162, "width": 41, "height": 27, "orientation": "H"}'::jsonb,
    '{"slotNumber": "4", "row": "East Wall", "slotCode": "B1-E04"}'::jsonb,
    4
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000004', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000003', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-E03', 'ROW_E', '3', 'ZONE_EAST', 'LARGE', 5600, 2800, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, true, false, 17.5)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000003',
    'parking_slot',
    '{"x": 657, "y": 189, "width": 41, "height": 27, "orientation": "H"}'::jsonb,
    '{"slotNumber": "3", "row": "East Wall", "slotCode": "B1-E03"}'::jsonb,
    3
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000003', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000002', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-E02', 'ROW_E', '2', 'ZONE_EAST', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 19.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000002',
    'parking_slot',
    '{"x": 657, "y": 216, "width": 41, "height": 21, "orientation": "H"}'::jsonb,
    '{"slotNumber": "2", "row": "East Wall", "slotCode": "B1-E02"}'::jsonb,
    2
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000002', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000001', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-E01', 'ROW_E', '1', 'ZONE_EAST', 'LARGE', 5600, 2800, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, true, false, 20.5)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000001',
    'parking_slot',
    '{"x": 657, "y": 237, "width": 41, "height": 27, "orientation": "H"}'::jsonb,
    '{"slotNumber": "1", "row": "East Wall", "slotCode": "B1-E01"}'::jsonb,
    1
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000001', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000009', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N09', 'ROW_N', '9', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 58.6)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000009',
    'parking_slot',
    '{"x": 637, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "9", "row": "North Wall", "slotCode": "B1-N09"}'::jsonb,
    9
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000009', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000010', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N10', 'ROW_N', '10', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 57.4)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000010',
    'parking_slot',
    '{"x": 617, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "10", "row": "North Wall", "slotCode": "B1-N10"}'::jsonb,
    10
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000010', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000011', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N11', 'ROW_N', '11', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 56.2)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000011',
    'parking_slot',
    '{"x": 597, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "11", "row": "North Wall", "slotCode": "B1-N11"}'::jsonb,
    11
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000011', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000012', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N12', 'ROW_N', '12', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, true, 55.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000012',
    'parking_slot',
    '{"x": 577, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "12", "row": "North Wall", "slotCode": "B1-N12"}'::jsonb,
    12
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000012', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000013', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N13', 'ROW_N', '13', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 53.8)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000013',
    'parking_slot',
    '{"x": 557, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "13", "row": "North Wall", "slotCode": "B1-N13"}'::jsonb,
    13
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000013', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000014', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N14', 'ROW_N', '14', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 52.6)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000014',
    'parking_slot',
    '{"x": 537, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "14", "row": "North Wall", "slotCode": "B1-N14"}'::jsonb,
    14
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000014', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000015', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N15', 'ROW_N', '15', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 51.4)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000015',
    'parking_slot',
    '{"x": 517, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "15", "row": "North Wall", "slotCode": "B1-N15"}'::jsonb,
    15
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000015', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000016', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N16', 'ROW_N', '16', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 50.2)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000016',
    'parking_slot',
    '{"x": 497, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "16", "row": "North Wall", "slotCode": "B1-N16"}'::jsonb,
    16
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000016', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000017', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N17', 'ROW_N', '17', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 49.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000017',
    'parking_slot',
    '{"x": 477, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "17", "row": "North Wall", "slotCode": "B1-N17"}'::jsonb,
    17
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000017', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000018', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N18', 'ROW_N', '18', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 47.8)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000018',
    'parking_slot',
    '{"x": 457, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "18", "row": "North Wall", "slotCode": "B1-N18"}'::jsonb,
    18
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000018', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000019', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N19', 'ROW_N', '19', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 46.6)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000019',
    'parking_slot',
    '{"x": 437, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "19", "row": "North Wall", "slotCode": "B1-N19"}'::jsonb,
    19
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000019', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000020', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N20', 'ROW_N', '20', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 45.4)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000020',
    'parking_slot',
    '{"x": 417, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "20", "row": "North Wall", "slotCode": "B1-N20"}'::jsonb,
    20
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000020', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000021', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N21', 'ROW_N', '21', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'occupied', true, false, false, 44.2)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000021',
    'parking_slot',
    '{"x": 397, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "21", "row": "North Wall", "slotCode": "B1-N21"}'::jsonb,
    21
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000021', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000022', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N22', 'ROW_N', '22', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 43.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000022',
    'parking_slot',
    '{"x": 377, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "22", "row": "North Wall", "slotCode": "B1-N22"}'::jsonb,
    22
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000022', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000023', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N23', 'ROW_N', '23', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 41.8)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000023',
    'parking_slot',
    '{"x": 357, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "23", "row": "North Wall", "slotCode": "B1-N23"}'::jsonb,
    23
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000023', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000024', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N24', 'ROW_N', '24', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, true, 40.6)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000024',
    'parking_slot',
    '{"x": 337, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "24", "row": "North Wall", "slotCode": "B1-N24"}'::jsonb,
    24
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000024', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000025', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N25', 'ROW_N', '25', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 39.4)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000025',
    'parking_slot',
    '{"x": 317, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "25", "row": "North Wall", "slotCode": "B1-N25"}'::jsonb,
    25
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000025', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000026', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N26', 'ROW_N', '26', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 38.2)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000026',
    'parking_slot',
    '{"x": 297, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "26", "row": "North Wall", "slotCode": "B1-N26"}'::jsonb,
    26
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000026', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000027', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N27', 'ROW_N', '27', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 37.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000027',
    'parking_slot',
    '{"x": 277, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "27", "row": "North Wall", "slotCode": "B1-N27"}'::jsonb,
    27
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000027', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000028', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N28', 'ROW_N', '28', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 35.8)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000028',
    'parking_slot',
    '{"x": 257, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "28", "row": "North Wall", "slotCode": "B1-N28"}'::jsonb,
    28
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000028', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000029', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N29', 'ROW_N', '29', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 34.6)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000029',
    'parking_slot',
    '{"x": 237, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "29", "row": "North Wall", "slotCode": "B1-N29"}'::jsonb,
    29
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000029', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000030', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N30', 'ROW_N', '30', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 33.4)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000030',
    'parking_slot',
    '{"x": 217, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "30", "row": "North Wall", "slotCode": "B1-N30"}'::jsonb,
    30
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000030', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000031', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N31', 'ROW_N', '31', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 32.2)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000031',
    'parking_slot',
    '{"x": 197, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "31", "row": "North Wall", "slotCode": "B1-N31"}'::jsonb,
    31
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000031', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000032', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N32', 'ROW_N', '32', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 31.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000032',
    'parking_slot',
    '{"x": 177, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "32", "row": "North Wall", "slotCode": "B1-N32"}'::jsonb,
    32
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000032', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000033', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N33', 'ROW_N', '33', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 29.8)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000033',
    'parking_slot',
    '{"x": 157, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "33", "row": "North Wall", "slotCode": "B1-N33"}'::jsonb,
    33
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000033', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000034', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N34', 'ROW_N', '34', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 28.6)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000034',
    'parking_slot',
    '{"x": 137, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "34", "row": "North Wall", "slotCode": "B1-N34"}'::jsonb,
    34
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000034', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000035', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N35', 'ROW_N', '35', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'occupied', true, false, false, 27.4)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000035',
    'parking_slot',
    '{"x": 117, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "35", "row": "North Wall", "slotCode": "B1-N35"}'::jsonb,
    35
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000035', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000036', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N36', 'ROW_N', '36', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, true, 26.2)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000036',
    'parking_slot',
    '{"x": 97, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "36", "row": "North Wall", "slotCode": "B1-N36"}'::jsonb,
    36
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000036', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000037', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-N37', 'ROW_N', '37', 'ZONE_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 25.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000037',
    'parking_slot',
    '{"x": 77, "y": 35, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "37", "row": "North Wall", "slotCode": "B1-N37"}'::jsonb,
    37
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000003', '00000000-0000-0000-0002-000000000037', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000038', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-W38', 'ROW_W', '38', 'ZONE_WEST', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 40.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000038',
    'parking_slot',
    '{"x": 35, "y": 77, "width": 41, "height": 21, "orientation": "H"}'::jsonb,
    '{"slotNumber": "38", "row": "West Wall", "slotCode": "B1-W38"}'::jsonb,
    38
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000004', '00000000-0000-0000-0002-000000000038', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000039', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-W39', 'ROW_W', '39', 'ZONE_WEST', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 41.4)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000039',
    'parking_slot',
    '{"x": 35, "y": 98, "width": 41, "height": 20, "orientation": "H"}'::jsonb,
    '{"slotNumber": "39", "row": "West Wall", "slotCode": "B1-W39"}'::jsonb,
    39
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000004', '00000000-0000-0000-0002-000000000039', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000040', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-W40', 'ROW_W', '40', 'ZONE_WEST', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 42.8)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000040',
    'parking_slot',
    '{"x": 35, "y": 118, "width": 41, "height": 21, "orientation": "H"}'::jsonb,
    '{"slotNumber": "40", "row": "West Wall", "slotCode": "B1-W40"}'::jsonb,
    40
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000004', '00000000-0000-0000-0002-000000000040', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000041', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-W41', 'ROW_W', '41', 'ZONE_WEST', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'occupied', true, false, false, 44.2)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000041',
    'parking_slot',
    '{"x": 35, "y": 139, "width": 41, "height": 21, "orientation": "H"}'::jsonb,
    '{"slotNumber": "41", "row": "West Wall", "slotCode": "B1-W41"}'::jsonb,
    41
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000004', '00000000-0000-0000-0002-000000000041', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000042', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-W42', 'ROW_W', '42', 'ZONE_WEST', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 45.6)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000042',
    'parking_slot',
    '{"x": 35, "y": 175, "width": 41, "height": 21, "orientation": "H"}'::jsonb,
    '{"slotNumber": "42", "row": "West Wall", "slotCode": "B1-W42"}'::jsonb,
    42
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000004', '00000000-0000-0000-0002-000000000042', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000043', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-W43', 'ROW_W', '43', 'ZONE_WEST', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 47.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000043',
    'parking_slot',
    '{"x": 35, "y": 196, "width": 41, "height": 21, "orientation": "H"}'::jsonb,
    '{"slotNumber": "43", "row": "West Wall", "slotCode": "B1-W43"}'::jsonb,
    43
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000004', '00000000-0000-0000-0002-000000000043', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000044', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-W44', 'ROW_W', '44', 'ZONE_WEST', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 48.4)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000044',
    'parking_slot',
    '{"x": 35, "y": 217, "width": 41, "height": 21, "orientation": "H"}'::jsonb,
    '{"slotNumber": "44", "row": "West Wall", "slotCode": "B1-W44"}'::jsonb,
    44
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000004', '00000000-0000-0000-0002-000000000044', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000045', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-W45', 'ROW_W', '45', 'ZONE_WEST', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'occupied', true, false, false, 49.8)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000045',
    'parking_slot',
    '{"x": 35, "y": 238, "width": 41, "height": 21, "orientation": "H"}'::jsonb,
    '{"slotNumber": "45", "row": "West Wall", "slotCode": "B1-W45"}'::jsonb,
    45
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000004', '00000000-0000-0000-0002-000000000045', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000046', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-W46', 'ROW_W', '46', 'ZONE_WEST', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 51.2)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000046',
    'parking_slot',
    '{"x": 35, "y": 259, "width": 41, "height": 21, "orientation": "H"}'::jsonb,
    '{"slotNumber": "46", "row": "West Wall", "slotCode": "B1-W46"}'::jsonb,
    46
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000004', '00000000-0000-0000-0002-000000000046', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000047', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-W47', 'ROW_W', '47', 'ZONE_WEST', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 52.6)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000047',
    'parking_slot',
    '{"x": 35, "y": 280, "width": 41, "height": 21, "orientation": "H"}'::jsonb,
    '{"slotNumber": "47", "row": "West Wall", "slotCode": "B1-W47"}'::jsonb,
    47
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000004', '00000000-0000-0000-0002-000000000047', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000048', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-S48', 'ROW_S', '48', 'ZONE_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, true, 35.9)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000048',
    'parking_slot',
    '{"x": 160, "y": 296, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "48", "row": "South Wall", "slotCode": "B1-S48"}'::jsonb,
    48
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000048', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000049', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-S49', 'ROW_S', '49', 'ZONE_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 34.8)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000049',
    'parking_slot',
    '{"x": 180, "y": 296, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "49", "row": "South Wall", "slotCode": "B1-S49"}'::jsonb,
    49
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000049', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000050', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-S50', 'ROW_S', '50', 'ZONE_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 33.7)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000050',
    'parking_slot',
    '{"x": 201, "y": 296, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "50", "row": "South Wall", "slotCode": "B1-S50"}'::jsonb,
    50
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000050', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000051', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-S51', 'ROW_S', '51', 'ZONE_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 32.6)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000051',
    'parking_slot',
    '{"x": 222, "y": 296, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "51", "row": "South Wall", "slotCode": "B1-S51"}'::jsonb,
    51
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000051', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000052', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-S52', 'ROW_S', '52', 'ZONE_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 31.5)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000052',
    'parking_slot',
    '{"x": 242, "y": 296, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "52", "row": "South Wall", "slotCode": "B1-S52"}'::jsonb,
    52
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000052', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000053', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-S53', 'ROW_S', '53', 'ZONE_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 30.4)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000053',
    'parking_slot',
    '{"x": 263, "y": 296, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "53", "row": "South Wall", "slotCode": "B1-S53"}'::jsonb,
    53
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000053', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000054', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-S54', 'ROW_S', '54', 'ZONE_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 29.3)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000054',
    'parking_slot',
    '{"x": 284, "y": 296, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "54", "row": "South Wall", "slotCode": "B1-S54"}'::jsonb,
    54
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000054', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000055', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-S55', 'ROW_S', '55', 'ZONE_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 28.2)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000055',
    'parking_slot',
    '{"x": 304, "y": 296, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "55", "row": "South Wall", "slotCode": "B1-S55"}'::jsonb,
    55
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000055', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000056', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-S56', 'ROW_S', '56', 'ZONE_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 27.1)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000056',
    'parking_slot',
    '{"x": 325, "y": 296, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "56", "row": "South Wall", "slotCode": "B1-S56"}'::jsonb,
    56
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000056', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000057', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-S57', 'ROW_S', '57', 'ZONE_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 26.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000057',
    'parking_slot',
    '{"x": 346, "y": 296, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "57", "row": "South Wall", "slotCode": "B1-S57"}'::jsonb,
    57
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000057', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000058', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-S58', 'ROW_S', '58', 'ZONE_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 24.9)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000058',
    'parking_slot',
    '{"x": 367, "y": 296, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "58", "row": "South Wall", "slotCode": "B1-S58"}'::jsonb,
    58
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000058', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000059', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-S59', 'ROW_S', '59', 'ZONE_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 23.8)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000059',
    'parking_slot',
    '{"x": 387, "y": 296, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "59", "row": "South Wall", "slotCode": "B1-S59"}'::jsonb,
    59
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000059', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000060', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-S60', 'ROW_S', '60', 'ZONE_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, true, 22.7)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000060',
    'parking_slot',
    '{"x": 408, "y": 296, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "60", "row": "South Wall", "slotCode": "B1-S60"}'::jsonb,
    60
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000060', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000061', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-S61', 'ROW_S', '61', 'ZONE_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 21.6)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000061',
    'parking_slot',
    '{"x": 429, "y": 296, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "61", "row": "South Wall", "slotCode": "B1-S61"}'::jsonb,
    61
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000061', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000062', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-S62', 'ROW_S', '62', 'ZONE_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 20.5)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000062',
    'parking_slot',
    '{"x": 449, "y": 296, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "62", "row": "South Wall", "slotCode": "B1-S62"}'::jsonb,
    62
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000062', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000063', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-S63', 'ROW_S', '63', 'ZONE_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 19.4)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000063',
    'parking_slot',
    '{"x": 470, "y": 296, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "63", "row": "South Wall", "slotCode": "B1-S63"}'::jsonb,
    63
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000063', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000064', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-S64', 'ROW_S', '64', 'ZONE_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 18.3)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000064',
    'parking_slot',
    '{"x": 491, "y": 296, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "64", "row": "South Wall", "slotCode": "B1-S64"}'::jsonb,
    64
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000064', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000065', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-S65', 'ROW_S', '65', 'ZONE_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 17.2)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000065',
    'parking_slot',
    '{"x": 511, "y": 296, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "65", "row": "South Wall", "slotCode": "B1-S65"}'::jsonb,
    65
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000065', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000066', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-S66', 'ROW_S', '66', 'ZONE_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 16.1)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000066',
    'parking_slot',
    '{"x": 532, "y": 296, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "66", "row": "South Wall", "slotCode": "B1-S66"}'::jsonb,
    66
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000066', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000067', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-S67', 'ROW_S', '67', 'ZONE_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'occupied', true, false, false, 15.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000067',
    'parking_slot',
    '{"x": 553, "y": 296, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "67", "row": "South Wall", "slotCode": "B1-S67"}'::jsonb,
    67
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000002', '00000000-0000-0000-0002-000000000067', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000068', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS68', 'ROW_CS', '68', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 41.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000068',
    'parking_slot',
    '{"x": 575, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "68", "row": "Center South", "slotCode": "B1-CS68"}'::jsonb,
    68
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000068', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000069', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS69', 'ROW_CS', '69', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 40.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000069',
    'parking_slot',
    '{"x": 554, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "69", "row": "Center South", "slotCode": "B1-CS69"}'::jsonb,
    69
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000069', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000070', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS70', 'ROW_CS', '70', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 39.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000070',
    'parking_slot',
    '{"x": 533, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "70", "row": "Center South", "slotCode": "B1-CS70"}'::jsonb,
    70
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000070', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000071', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS71', 'ROW_CS', '71', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 38.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000071',
    'parking_slot',
    '{"x": 512, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "71", "row": "Center South", "slotCode": "B1-CS71"}'::jsonb,
    71
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000071', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000072', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS72', 'ROW_CS', '72', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, true, 37.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000072',
    'parking_slot',
    '{"x": 492, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "72", "row": "Center South", "slotCode": "B1-CS72"}'::jsonb,
    72
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000072', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000073', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS73', 'ROW_CS', '73', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 36.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000073',
    'parking_slot',
    '{"x": 471, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "73", "row": "Center South", "slotCode": "B1-CS73"}'::jsonb,
    73
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000073', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000074', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS74', 'ROW_CS', '74', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 35.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000074',
    'parking_slot',
    '{"x": 450, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "74", "row": "Center South", "slotCode": "B1-CS74"}'::jsonb,
    74
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000074', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000075', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS75', 'ROW_CS', '75', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 34.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000075',
    'parking_slot',
    '{"x": 430, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "75", "row": "Center South", "slotCode": "B1-CS75"}'::jsonb,
    75
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000075', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000076', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS76', 'ROW_CS', '76', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 33.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000076',
    'parking_slot',
    '{"x": 409, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "76", "row": "Center South", "slotCode": "B1-CS76"}'::jsonb,
    76
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000076', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000077', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS77', 'ROW_CS', '77', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 32.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000077',
    'parking_slot',
    '{"x": 388, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "77", "row": "Center South", "slotCode": "B1-CS77"}'::jsonb,
    77
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000077', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000078', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS78', 'ROW_CS', '78', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 31.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000078',
    'parking_slot',
    '{"x": 368, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "78", "row": "Center South", "slotCode": "B1-CS78"}'::jsonb,
    78
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000078', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000079', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS79', 'ROW_CS', '79', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 30.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000079',
    'parking_slot',
    '{"x": 347, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "79", "row": "Center South", "slotCode": "B1-CS79"}'::jsonb,
    79
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000079', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000080', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS80', 'ROW_CS', '80', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 29.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000080',
    'parking_slot',
    '{"x": 326, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "80", "row": "Center South", "slotCode": "B1-CS80"}'::jsonb,
    80
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000080', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000081', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS81', 'ROW_CS', '81', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 28.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000081',
    'parking_slot',
    '{"x": 305, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "81", "row": "Center South", "slotCode": "B1-CS81"}'::jsonb,
    81
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000081', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000082', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS82', 'ROW_CS', '82', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 27.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000082',
    'parking_slot',
    '{"x": 285, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "82", "row": "Center South", "slotCode": "B1-CS82"}'::jsonb,
    82
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000082', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000083', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS83', 'ROW_CS', '83', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'occupied', true, false, false, 26.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000083',
    'parking_slot',
    '{"x": 264, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "83", "row": "Center South", "slotCode": "B1-CS83"}'::jsonb,
    83
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000083', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000084', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS84', 'ROW_CS', '84', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, true, 25.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000084',
    'parking_slot',
    '{"x": 243, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "84", "row": "Center South", "slotCode": "B1-CS84"}'::jsonb,
    84
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000084', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000085', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS85', 'ROW_CS', '85', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'occupied', true, false, false, 24.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000085',
    'parking_slot',
    '{"x": 223, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "85", "row": "Center South", "slotCode": "B1-CS85"}'::jsonb,
    85
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000085', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000086', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS86', 'ROW_CS', '86', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 23.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000086',
    'parking_slot',
    '{"x": 202, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "86", "row": "Center South", "slotCode": "B1-CS86"}'::jsonb,
    86
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000086', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000087', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS87', 'ROW_CS', '87', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 22.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000087',
    'parking_slot',
    '{"x": 181, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "87", "row": "Center South", "slotCode": "B1-CS87"}'::jsonb,
    87
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000087', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000088', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS88', 'ROW_CS', '88', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 21.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000088',
    'parking_slot',
    '{"x": 161, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "88", "row": "Center South", "slotCode": "B1-CS88"}'::jsonb,
    88
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000088', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000089', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CS89', 'ROW_CS', '89', 'ZONE_CENTER_SOUTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 20.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000089',
    'parking_slot',
    '{"x": 140, "y": 197, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "89", "row": "Center South", "slotCode": "B1-CS89"}'::jsonb,
    89
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000005', '00000000-0000-0000-0002-000000000089', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000090', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN90', 'ROW_CN', '90', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 43.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000090',
    'parking_slot',
    '{"x": 140, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "90", "row": "Center North", "slotCode": "B1-CN90"}'::jsonb,
    90
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000090', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000091', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN91', 'ROW_CN', '91', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 42.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000091',
    'parking_slot',
    '{"x": 160, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "91", "row": "Center North", "slotCode": "B1-CN91"}'::jsonb,
    91
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000091', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000092', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN92', 'ROW_CN', '92', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'occupied', true, false, false, 41.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000092',
    'parking_slot',
    '{"x": 181, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "92", "row": "Center North", "slotCode": "B1-CN92"}'::jsonb,
    92
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000092', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000093', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN93', 'ROW_CN', '93', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 40.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000093',
    'parking_slot',
    '{"x": 202, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "93", "row": "Center North", "slotCode": "B1-CN93"}'::jsonb,
    93
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000093', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000094', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN94', 'ROW_CN', '94', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 39.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000094',
    'parking_slot',
    '{"x": 222, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "94", "row": "Center North", "slotCode": "B1-CN94"}'::jsonb,
    94
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000094', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000095', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN95', 'ROW_CN', '95', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 38.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000095',
    'parking_slot',
    '{"x": 243, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "95", "row": "Center North", "slotCode": "B1-CN95"}'::jsonb,
    95
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000095', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000096', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN96', 'ROW_CN', '96', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, true, 37.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000096',
    'parking_slot',
    '{"x": 264, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "96", "row": "Center North", "slotCode": "B1-CN96"}'::jsonb,
    96
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000096', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000097', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN97', 'ROW_CN', '97', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 36.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000097',
    'parking_slot',
    '{"x": 284, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "97", "row": "Center North", "slotCode": "B1-CN97"}'::jsonb,
    97
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000097', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000098', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN98', 'ROW_CN', '98', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 35.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000098',
    'parking_slot',
    '{"x": 305, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "98", "row": "Center North", "slotCode": "B1-CN98"}'::jsonb,
    98
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000098', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000099', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN99', 'ROW_CN', '99', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 34.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000099',
    'parking_slot',
    '{"x": 326, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "99", "row": "Center North", "slotCode": "B1-CN99"}'::jsonb,
    99
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000099', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000100', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN100', 'ROW_CN', '100', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 33.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000100',
    'parking_slot',
    '{"x": 347, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "100", "row": "Center North", "slotCode": "B1-CN100"}'::jsonb,
    100
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000100', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000101', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN101', 'ROW_CN', '101', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 32.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000101',
    'parking_slot',
    '{"x": 367, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "101", "row": "Center North", "slotCode": "B1-CN101"}'::jsonb,
    101
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000101', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000102', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN102', 'ROW_CN', '102', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 31.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000102',
    'parking_slot',
    '{"x": 388, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "102", "row": "Center North", "slotCode": "B1-CN102"}'::jsonb,
    102
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000102', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000103', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN103', 'ROW_CN', '103', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 30.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000103',
    'parking_slot',
    '{"x": 409, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "103", "row": "Center North", "slotCode": "B1-CN103"}'::jsonb,
    103
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000103', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000104', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN104', 'ROW_CN', '104', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 29.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000104',
    'parking_slot',
    '{"x": 429, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "104", "row": "Center North", "slotCode": "B1-CN104"}'::jsonb,
    104
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000104', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000105', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN105', 'ROW_CN', '105', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 28.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000105',
    'parking_slot',
    '{"x": 450, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "105", "row": "Center North", "slotCode": "B1-CN105"}'::jsonb,
    105
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000105', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000106', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN106', 'ROW_CN', '106', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 27.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000106',
    'parking_slot',
    '{"x": 471, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "106", "row": "Center North", "slotCode": "B1-CN106"}'::jsonb,
    106
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000106', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000107', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN107', 'ROW_CN', '107', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 26.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000107',
    'parking_slot',
    '{"x": 491, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "107", "row": "Center North", "slotCode": "B1-CN107"}'::jsonb,
    107
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000107', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000108', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN108', 'ROW_CN', '108', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'occupied', true, false, true, 25.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000108',
    'parking_slot',
    '{"x": 512, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "108", "row": "Center North", "slotCode": "B1-CN108"}'::jsonb,
    108
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000108', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000109', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN109', 'ROW_CN', '109', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 24.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000109',
    'parking_slot',
    '{"x": 533, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "109", "row": "Center North", "slotCode": "B1-CN109"}'::jsonb,
    109
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000109', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000110', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN110', 'ROW_CN', '110', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 23.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000110',
    'parking_slot',
    '{"x": 554, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "110", "row": "Center North", "slotCode": "B1-CN110"}'::jsonb,
    110
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000110', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('00000000-0000-0000-0002-000000000111', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', 'B1-CN111', 'ROW_CN', '111', 'ZONE_CENTER_NORTH', 'STANDARD', 5000, 2500, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], 'available', true, false, false, 22.0)
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0002-000000000111',
    'parking_slot',
    '{"x": 574, "y": 120, "width": 20, "height": 41, "orientation": "V"}'::jsonb,
    '{"slotNumber": "111", "row": "Center North", "slotCode": "B1-CN111"}'::jsonb,
    111
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('00000000-0000-0000-0001-000000000006', '00000000-0000-0000-0002-000000000111', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;

-- 9. Initial Parked Vehicles and Active Sessions for the 10 CAD Red Cars

INSERT INTO vehicles (id, organization_id, registration_number, category_id, length_mm, width_mm, height_mm, metadata)
VALUES ('00000000-0000-0000-0003-000000000005', '00000000-0000-0000-0000-000000000001', 'KA-04-CAD-1005', 'sedan', 4600, 1780, 1450, '{"color": "RED", "source": "CAD_BLUEPRINT"}'::jsonb)
ON CONFLICT (organization_id, registration_number) DO NOTHING;

INSERT INTO parking_sessions (id, organization_id, facility_id, vehicle_id, entry_time, allocated_at, parked_at, session_status, entry_source, allocated_slot_id)
VALUES ('00000000-0000-0000-0004-000000000005', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0003-000000000005', now() - interval '30 minutes', now() - interval '28 minutes', now() - interval '25 minutes', 'occupied_confirmed', 'CAD_OVERLAY', '00000000-0000-0000-0002-000000000005')
ON CONFLICT (id) DO NOTHING;

UPDATE parking_slots SET active_session_id = '00000000-0000-0000-0004-000000000005' WHERE id = '00000000-0000-0000-0002-000000000005';

INSERT INTO slot_allocations (organization_id, facility_id, parking_session_id, parking_slot_id, allocated_at, allocation_status, allocation_score)
VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0004-000000000005', '00000000-0000-0000-0002-000000000005', now() - interval '28 minutes', 'active', 98.0)
ON CONFLICT (parking_slot_id) WHERE allocation_status = 'active' DO NOTHING;

INSERT INTO vehicles (id, organization_id, registration_number, category_id, length_mm, width_mm, height_mm, metadata)
VALUES ('00000000-0000-0000-0003-000000000021', '00000000-0000-0000-0000-000000000001', 'KA-04-CAD-1021', 'sedan', 4600, 1780, 1450, '{"color": "RED", "source": "CAD_BLUEPRINT"}'::jsonb)
ON CONFLICT (organization_id, registration_number) DO NOTHING;

INSERT INTO parking_sessions (id, organization_id, facility_id, vehicle_id, entry_time, allocated_at, parked_at, session_status, entry_source, allocated_slot_id)
VALUES ('00000000-0000-0000-0004-000000000021', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0003-000000000021', now() - interval '40 minutes', now() - interval '38 minutes', now() - interval '35 minutes', 'occupied_confirmed', 'CAD_OVERLAY', '00000000-0000-0000-0002-000000000021')
ON CONFLICT (id) DO NOTHING;

UPDATE parking_slots SET active_session_id = '00000000-0000-0000-0004-000000000021' WHERE id = '00000000-0000-0000-0002-000000000021';

INSERT INTO slot_allocations (organization_id, facility_id, parking_session_id, parking_slot_id, allocated_at, allocation_status, allocation_score)
VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0004-000000000021', '00000000-0000-0000-0002-000000000021', now() - interval '38 minutes', 'active', 98.0)
ON CONFLICT (parking_slot_id) WHERE allocation_status = 'active' DO NOTHING;

INSERT INTO vehicles (id, organization_id, registration_number, category_id, length_mm, width_mm, height_mm, metadata)
VALUES ('00000000-0000-0000-0003-000000000035', '00000000-0000-0000-0000-000000000001', 'KA-04-CAD-1035', 'sedan', 4600, 1780, 1450, '{"color": "RED", "source": "CAD_BLUEPRINT"}'::jsonb)
ON CONFLICT (organization_id, registration_number) DO NOTHING;

INSERT INTO parking_sessions (id, organization_id, facility_id, vehicle_id, entry_time, allocated_at, parked_at, session_status, entry_source, allocated_slot_id)
VALUES ('00000000-0000-0000-0004-000000000035', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0003-000000000035', now() - interval '50 minutes', now() - interval '48 minutes', now() - interval '45 minutes', 'occupied_confirmed', 'CAD_OVERLAY', '00000000-0000-0000-0002-000000000035')
ON CONFLICT (id) DO NOTHING;

UPDATE parking_slots SET active_session_id = '00000000-0000-0000-0004-000000000035' WHERE id = '00000000-0000-0000-0002-000000000035';

INSERT INTO slot_allocations (organization_id, facility_id, parking_session_id, parking_slot_id, allocated_at, allocation_status, allocation_score)
VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0004-000000000035', '00000000-0000-0000-0002-000000000035', now() - interval '48 minutes', 'active', 98.0)
ON CONFLICT (parking_slot_id) WHERE allocation_status = 'active' DO NOTHING;

INSERT INTO vehicles (id, organization_id, registration_number, category_id, length_mm, width_mm, height_mm, metadata)
VALUES ('00000000-0000-0000-0003-000000000041', '00000000-0000-0000-0000-000000000001', 'KA-04-CAD-1041', 'sedan', 4600, 1780, 1450, '{"color": "RED", "source": "CAD_BLUEPRINT"}'::jsonb)
ON CONFLICT (organization_id, registration_number) DO NOTHING;

INSERT INTO parking_sessions (id, organization_id, facility_id, vehicle_id, entry_time, allocated_at, parked_at, session_status, entry_source, allocated_slot_id)
VALUES ('00000000-0000-0000-0004-000000000041', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0003-000000000041', now() - interval '60 minutes', now() - interval '58 minutes', now() - interval '55 minutes', 'occupied_confirmed', 'CAD_OVERLAY', '00000000-0000-0000-0002-000000000041')
ON CONFLICT (id) DO NOTHING;

UPDATE parking_slots SET active_session_id = '00000000-0000-0000-0004-000000000041' WHERE id = '00000000-0000-0000-0002-000000000041';

INSERT INTO slot_allocations (organization_id, facility_id, parking_session_id, parking_slot_id, allocated_at, allocation_status, allocation_score)
VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0004-000000000041', '00000000-0000-0000-0002-000000000041', now() - interval '58 minutes', 'active', 98.0)
ON CONFLICT (parking_slot_id) WHERE allocation_status = 'active' DO NOTHING;

INSERT INTO vehicles (id, organization_id, registration_number, category_id, length_mm, width_mm, height_mm, metadata)
VALUES ('00000000-0000-0000-0003-000000000045', '00000000-0000-0000-0000-000000000001', 'KA-04-CAD-1045', 'sedan', 4600, 1780, 1450, '{"color": "RED", "source": "CAD_BLUEPRINT"}'::jsonb)
ON CONFLICT (organization_id, registration_number) DO NOTHING;

INSERT INTO parking_sessions (id, organization_id, facility_id, vehicle_id, entry_time, allocated_at, parked_at, session_status, entry_source, allocated_slot_id)
VALUES ('00000000-0000-0000-0004-000000000045', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0003-000000000045', now() - interval '70 minutes', now() - interval '68 minutes', now() - interval '65 minutes', 'occupied_confirmed', 'CAD_OVERLAY', '00000000-0000-0000-0002-000000000045')
ON CONFLICT (id) DO NOTHING;

UPDATE parking_slots SET active_session_id = '00000000-0000-0000-0004-000000000045' WHERE id = '00000000-0000-0000-0002-000000000045';

INSERT INTO slot_allocations (organization_id, facility_id, parking_session_id, parking_slot_id, allocated_at, allocation_status, allocation_score)
VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0004-000000000045', '00000000-0000-0000-0002-000000000045', now() - interval '68 minutes', 'active', 98.0)
ON CONFLICT (parking_slot_id) WHERE allocation_status = 'active' DO NOTHING;

INSERT INTO vehicles (id, organization_id, registration_number, category_id, length_mm, width_mm, height_mm, metadata)
VALUES ('00000000-0000-0000-0003-000000000067', '00000000-0000-0000-0000-000000000001', 'KA-04-CAD-1067', 'sedan', 4600, 1780, 1450, '{"color": "RED", "source": "CAD_BLUEPRINT"}'::jsonb)
ON CONFLICT (organization_id, registration_number) DO NOTHING;

INSERT INTO parking_sessions (id, organization_id, facility_id, vehicle_id, entry_time, allocated_at, parked_at, session_status, entry_source, allocated_slot_id)
VALUES ('00000000-0000-0000-0004-000000000067', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0003-000000000067', now() - interval '80 minutes', now() - interval '78 minutes', now() - interval '75 minutes', 'occupied_confirmed', 'CAD_OVERLAY', '00000000-0000-0000-0002-000000000067')
ON CONFLICT (id) DO NOTHING;

UPDATE parking_slots SET active_session_id = '00000000-0000-0000-0004-000000000067' WHERE id = '00000000-0000-0000-0002-000000000067';

INSERT INTO slot_allocations (organization_id, facility_id, parking_session_id, parking_slot_id, allocated_at, allocation_status, allocation_score)
VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0004-000000000067', '00000000-0000-0000-0002-000000000067', now() - interval '78 minutes', 'active', 98.0)
ON CONFLICT (parking_slot_id) WHERE allocation_status = 'active' DO NOTHING;

INSERT INTO vehicles (id, organization_id, registration_number, category_id, length_mm, width_mm, height_mm, metadata)
VALUES ('00000000-0000-0000-0003-000000000083', '00000000-0000-0000-0000-000000000001', 'KA-04-CAD-1083', 'sedan', 4600, 1780, 1450, '{"color": "RED", "source": "CAD_BLUEPRINT"}'::jsonb)
ON CONFLICT (organization_id, registration_number) DO NOTHING;

INSERT INTO parking_sessions (id, organization_id, facility_id, vehicle_id, entry_time, allocated_at, parked_at, session_status, entry_source, allocated_slot_id)
VALUES ('00000000-0000-0000-0004-000000000083', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0003-000000000083', now() - interval '90 minutes', now() - interval '88 minutes', now() - interval '85 minutes', 'occupied_confirmed', 'CAD_OVERLAY', '00000000-0000-0000-0002-000000000083')
ON CONFLICT (id) DO NOTHING;

UPDATE parking_slots SET active_session_id = '00000000-0000-0000-0004-000000000083' WHERE id = '00000000-0000-0000-0002-000000000083';

INSERT INTO slot_allocations (organization_id, facility_id, parking_session_id, parking_slot_id, allocated_at, allocation_status, allocation_score)
VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0004-000000000083', '00000000-0000-0000-0002-000000000083', now() - interval '88 minutes', 'active', 98.0)
ON CONFLICT (parking_slot_id) WHERE allocation_status = 'active' DO NOTHING;

INSERT INTO vehicles (id, organization_id, registration_number, category_id, length_mm, width_mm, height_mm, metadata)
VALUES ('00000000-0000-0000-0003-000000000085', '00000000-0000-0000-0000-000000000001', 'KA-04-CAD-1085', 'sedan', 4600, 1780, 1450, '{"color": "RED", "source": "CAD_BLUEPRINT"}'::jsonb)
ON CONFLICT (organization_id, registration_number) DO NOTHING;

INSERT INTO parking_sessions (id, organization_id, facility_id, vehicle_id, entry_time, allocated_at, parked_at, session_status, entry_source, allocated_slot_id)
VALUES ('00000000-0000-0000-0004-000000000085', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0003-000000000085', now() - interval '100 minutes', now() - interval '98 minutes', now() - interval '95 minutes', 'occupied_confirmed', 'CAD_OVERLAY', '00000000-0000-0000-0002-000000000085')
ON CONFLICT (id) DO NOTHING;

UPDATE parking_slots SET active_session_id = '00000000-0000-0000-0004-000000000085' WHERE id = '00000000-0000-0000-0002-000000000085';

INSERT INTO slot_allocations (organization_id, facility_id, parking_session_id, parking_slot_id, allocated_at, allocation_status, allocation_score)
VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0004-000000000085', '00000000-0000-0000-0002-000000000085', now() - interval '98 minutes', 'active', 98.0)
ON CONFLICT (parking_slot_id) WHERE allocation_status = 'active' DO NOTHING;

INSERT INTO vehicles (id, organization_id, registration_number, category_id, length_mm, width_mm, height_mm, metadata)
VALUES ('00000000-0000-0000-0003-000000000092', '00000000-0000-0000-0000-000000000001', 'KA-04-CAD-1092', 'sedan', 4600, 1780, 1450, '{"color": "RED", "source": "CAD_BLUEPRINT"}'::jsonb)
ON CONFLICT (organization_id, registration_number) DO NOTHING;

INSERT INTO parking_sessions (id, organization_id, facility_id, vehicle_id, entry_time, allocated_at, parked_at, session_status, entry_source, allocated_slot_id)
VALUES ('00000000-0000-0000-0004-000000000092', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0003-000000000092', now() - interval '110 minutes', now() - interval '108 minutes', now() - interval '105 minutes', 'occupied_confirmed', 'CAD_OVERLAY', '00000000-0000-0000-0002-000000000092')
ON CONFLICT (id) DO NOTHING;

UPDATE parking_slots SET active_session_id = '00000000-0000-0000-0004-000000000092' WHERE id = '00000000-0000-0000-0002-000000000092';

INSERT INTO slot_allocations (organization_id, facility_id, parking_session_id, parking_slot_id, allocated_at, allocation_status, allocation_score)
VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0004-000000000092', '00000000-0000-0000-0002-000000000092', now() - interval '108 minutes', 'active', 98.0)
ON CONFLICT (parking_slot_id) WHERE allocation_status = 'active' DO NOTHING;

INSERT INTO vehicles (id, organization_id, registration_number, category_id, length_mm, width_mm, height_mm, metadata)
VALUES ('00000000-0000-0000-0003-000000000108', '00000000-0000-0000-0000-000000000001', 'KA-04-CAD-1108', 'sedan', 4600, 1780, 1450, '{"color": "RED", "source": "CAD_BLUEPRINT"}'::jsonb)
ON CONFLICT (organization_id, registration_number) DO NOTHING;

INSERT INTO parking_sessions (id, organization_id, facility_id, vehicle_id, entry_time, allocated_at, parked_at, session_status, entry_source, allocated_slot_id)
VALUES ('00000000-0000-0000-0004-000000000108', '00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0003-000000000108', now() - interval '120 minutes', now() - interval '118 minutes', now() - interval '115 minutes', 'occupied_confirmed', 'CAD_OVERLAY', '00000000-0000-0000-0002-000000000108')
ON CONFLICT (id) DO NOTHING;

UPDATE parking_slots SET active_session_id = '00000000-0000-0000-0004-000000000108' WHERE id = '00000000-0000-0000-0002-000000000108';

INSERT INTO slot_allocations (organization_id, facility_id, parking_session_id, parking_slot_id, allocated_at, allocation_status, allocation_score)
VALUES ('00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0004-000000000108', '00000000-0000-0000-0002-000000000108', now() - interval '118 minutes', 'active', 98.0)
ON CONFLICT (parking_slot_id) WHERE allocation_status = 'active' DO NOTHING;

-- 10. Navigation Graph Nodes for CAD Blueprint
INSERT INTO navigation_nodes (id, facility_id, floor_id, map_version_id, node_type, x_coordinate, y_coordinate, metadata)
VALUES
    ('ENTRY', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000005', 'ENTRY', 645, 395, '{"label": "INGRESO Entrance Gate"}'::jsonb),
    ('EXIT', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000005', 'EXIT', 95, 395, '{"label": "SALIDA Exit Gate"}'::jsonb),
    ('N_EAST_ENTRY', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000005', 'LANE_INTERSECTION', 635, 360, '{"label": "East Gate Aisle"}'::jsonb),
    ('N_EAST_SOUTH_JCT', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000005', 'LANE_INTERSECTION', 635, 265, '{"label": "East-South Lane Junction"}'::jsonb),
    ('N_EAST_MID', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000005', 'LANE_INTERSECTION', 635, 180, '{"label": "East Mid Aisle"}'::jsonb),
    ('N_EAST_NORTH_JCT', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000005', 'LANE_INTERSECTION', 635, 95, '{"label": "East-North Lane Junction"}'::jsonb),
    ('N_NORTH_E', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000005', 'LANE_INTERSECTION', 615, 95, '{"label": "North Lane East"}'::jsonb),
    ('N_NORTH_CENTER', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000005', 'LANE_INTERSECTION', 367, 95, '{"label": "North Central Junction"}'::jsonb),
    ('N_NORTH_W', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000005', 'LANE_INTERSECTION', 110, 95, '{"label": "North-West Lane Turn"}'::jsonb),
    ('N_WEST_MID', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000005', 'LANE_INTERSECTION', 110, 180, '{"label": "West Mid Aisle"}'::jsonb),
    ('N_WEST_SOUTH_JCT', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000005', 'LANE_INTERSECTION', 110, 265, '{"label": "West-South Lane Junction"}'::jsonb),
    ('N_WEST_EXIT', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000005', 'LANE_INTERSECTION', 110, 360, '{"label": "Exit Approach Aisle"}'::jsonb),
    ('N_SOUTH_E', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000005', 'LANE_INTERSECTION', 615, 265, '{"label": "South Lane East"}'::jsonb),
    ('N_SOUTH_CENTER', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000005', 'LANE_INTERSECTION', 367, 265, '{"label": "South Central Junction"}'::jsonb),
    ('LIFT_CENTER', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000005', 'ELEVATOR', 367, 178, '{"label": "Central Mall Elevator"}'::jsonb)
ON CONFLICT (map_version_id, id) DO NOTHING;

-- Navigation Edges
INSERT INTO navigation_edges (map_version_id, source_node_id, destination_node_id, distance, direction, is_one_way)
VALUES
    ('00000000-0000-0000-0000-000000000005', 'ENTRY', 'N_EAST_ENTRY', 8.0, 'NORTH', true),
    ('00000000-0000-0000-0000-000000000005', 'N_EAST_ENTRY', 'N_EAST_SOUTH_JCT', 14.0, 'NORTH', true),
    ('00000000-0000-0000-0000-000000000005', 'N_EAST_SOUTH_JCT', 'N_EAST_MID', 12.0, 'NORTH', false),
    ('00000000-0000-0000-0000-000000000005', 'N_EAST_MID', 'N_EAST_NORTH_JCT', 12.0, 'NORTH', false),
    ('00000000-0000-0000-0000-000000000005', 'N_EAST_NORTH_JCT', 'N_NORTH_E', 4.0, 'WEST', false),
    ('00000000-0000-0000-0000-000000000005', 'N_NORTH_E', 'N_NORTH_CENTER', 36.0, 'WEST', false),
    ('00000000-0000-0000-0000-000000000005', 'N_NORTH_CENTER', 'N_NORTH_W', 36.0, 'WEST', false),
    ('00000000-0000-0000-0000-000000000005', 'N_NORTH_W', 'N_WEST_MID', 15.0, 'SOUTH', false),
    ('00000000-0000-0000-0000-000000000005', 'N_WEST_MID', 'N_WEST_SOUTH_JCT', 14.0, 'SOUTH', false),
    ('00000000-0000-0000-0000-000000000005', 'N_WEST_SOUTH_JCT', 'N_WEST_EXIT', 14.0, 'SOUTH', true),
    ('00000000-0000-0000-0000-000000000005', 'N_WEST_EXIT', 'EXIT', 8.0, 'SOUTH', true),
    ('00000000-0000-0000-0000-000000000005', 'N_EAST_SOUTH_JCT', 'N_SOUTH_E', 4.0, 'WEST', false),
    ('00000000-0000-0000-0000-000000000005', 'N_SOUTH_E', 'N_SOUTH_CENTER', 36.0, 'WEST', false),
    ('00000000-0000-0000-0000-000000000005', 'N_SOUTH_CENTER', 'N_WEST_SOUTH_JCT', 36.0, 'WEST', false),
    ('00000000-0000-0000-0000-000000000005', 'N_NORTH_CENTER', 'LIFT_CENTER', 11.0, 'SOUTH', false),
    ('00000000-0000-0000-0000-000000000005', 'LIFT_CENTER', 'N_SOUTH_CENTER', 11.0, 'SOUTH', false)
ON CONFLICT DO NOTHING;
