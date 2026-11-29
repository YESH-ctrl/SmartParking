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

