-- ==============================================================================
-- IMPLEMENTATION TASK 05 MIGRATION:
-- Indoor Navigation Routes, Floor Transitions & Edge Obstructions
-- ==============================================================================

-- 1. VEHICLE FLOOR TRANSITIONS (Ramps and Inter-floor driveways)
CREATE TABLE IF NOT EXISTS floor_transitions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    from_floor_id UUID NOT NULL REFERENCES floors(id) ON DELETE CASCADE,
    to_floor_id UUID NOT NULL REFERENCES floors(id) ON DELETE CASCADE,
    from_node_id TEXT NOT NULL,
    to_node_id TEXT NOT NULL,
    transition_type TEXT NOT NULL CHECK (transition_type IN ('RAMP', 'DRIVEWAY', 'SPIRAL_RAMP')),
    distance_meters NUMERIC(6, 2) NOT NULL DEFAULT 25.0,
    max_height_mm INT NOT NULL DEFAULT 2400,
    max_width_mm INT NOT NULL DEFAULT 3200,
    is_bidirectional BOOLEAN NOT NULL DEFAULT false,
    is_enabled BOOLEAN NOT NULL DEFAULT true,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_floor_transitions_facility ON floor_transitions(facility_id);
CREATE INDEX IF NOT EXISTS idx_floor_transitions_from_to ON floor_transitions(from_floor_id, to_floor_id);

-- 2. TEMPORARY NAVIGATION OBSTRUCTIONS / ROAD CLOSURES
CREATE TABLE IF NOT EXISTS navigation_edge_obstructions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    edge_id UUID REFERENCES navigation_edges(id) ON DELETE SET NULL,
    source_node_id TEXT NOT NULL,
    destination_node_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    blocked_by TEXT NOT NULL DEFAULT 'OPERATOR',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    cleared_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_edge_obstructions_active ON navigation_edge_obstructions(is_active);
CREATE INDEX IF NOT EXISTS idx_edge_obstructions_facility ON navigation_edge_obstructions(facility_id);

-- 3. PERSISTED AUDITABLE NAVIGATION ROUTES
CREATE TABLE IF NOT EXISTS navigation_routes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    facility_id UUID NOT NULL REFERENCES facilities(id) ON DELETE CASCADE,
    map_version_id UUID REFERENCES map_versions(id) ON DELETE SET NULL,
    parking_session_id UUID REFERENCES parking_sessions(id) ON DELETE SET NULL,
    vehicle_id UUID REFERENCES vehicles(id) ON DELETE SET NULL,
    origin_node_id TEXT NOT NULL,
    destination_node_id TEXT NOT NULL,
    destination_slot_code TEXT,
    total_distance_meters NUMERIC(8, 2) NOT NULL,
    estimated_duration_seconds INT NOT NULL,
    ordered_nodes JSONB NOT NULL DEFAULT '[]'::jsonb,
    ordered_edges JSONB NOT NULL DEFAULT '[]'::jsonb,
    floor_transitions JSONB NOT NULL DEFAULT '[]'::jsonb,
    turn_by_turn_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
    route_status TEXT NOT NULL DEFAULT 'active' CHECK (route_status IN ('active', 'invalidated', 'recalculated', 'completed')),
    invalidation_reason TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_navigation_routes_session ON navigation_routes(parking_session_id);
CREATE INDEX IF NOT EXISTS idx_navigation_routes_status ON navigation_routes(route_status);
CREATE INDEX IF NOT EXISTS idx_navigation_routes_map_ver ON navigation_routes(map_version_id);

-- 4. RLS POLICIES
ALTER TABLE floor_transitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE navigation_edge_obstructions ENABLE ROW LEVEL SECURITY;
ALTER TABLE navigation_routes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read floor transitions"
    ON floor_transitions FOR SELECT USING (is_enabled = true);

CREATE POLICY "Service role full access to floor_transitions"
    ON floor_transitions FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Public read active edge obstructions"
    ON navigation_edge_obstructions FOR SELECT USING (true);

CREATE POLICY "Service role full access to navigation_edge_obstructions"
    ON navigation_edge_obstructions FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Public read navigation routes"
    ON navigation_routes FOR SELECT USING (true);

CREATE POLICY "Service role full access to navigation_routes"
    ON navigation_routes FOR ALL USING (true) WITH CHECK (true);

