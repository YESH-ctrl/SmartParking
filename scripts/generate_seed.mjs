import fs from 'fs'
import path from 'path'

const slotsData = JSON.parse(fs.readFileSync('extracted_slots.json', 'utf8'))

const ORG_ID = '00000000-0000-0000-0000-000000000001'
const FACILITY_ID = '00000000-0000-0000-0000-000000000002'
const FLOOR_ID = '00000000-0000-0000-0000-000000000003'
const MAP_ID = '00000000-0000-0000-0000-000000000004'
const MAP_VERSION_ID = '00000000-0000-0000-0000-000000000005'

const initialOccupiedSlotNumbers = ['5', '21', '35', '41', '45', '67', '83', '85', '92', '108']

let sql = `-- ==============================================================================
-- ParkIQ Smart Vehicle Parking Management System - Idempotent Seed Data
-- 111 Bays Extracted from CAD Blueprint (Parking_slot.jpeg)
-- ==============================================================================

-- 1. Organizations
INSERT INTO organizations (id, name, slug)
VALUES ('${ORG_ID}', 'XYZ Retail Group', 'xyz-retail-group')
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;

-- 2. Facilities
INSERT INTO facilities (id, organization_id, name, facility_code, address, timezone)
VALUES ('${FACILITY_ID}', '${ORG_ID}', 'XYZ Mega Mall', 'XYZ-MALL-MAIN', '100 Metro Boulevard, Central Mall District', 'Asia/Kolkata')
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name;

-- 3. Floors
INSERT INTO floors (id, facility_id, floor_name, floor_number, display_order, max_clearance_height_mm)
VALUES ('${FLOOR_ID}', '${FACILITY_ID}', 'Basement 1 (CAD Blueprint)', -1, 1, 2400)
ON CONFLICT (id) DO UPDATE SET floor_name = EXCLUDED.floor_name;

-- 4. Parking Map
INSERT INTO parking_maps (id, facility_id, floor_id, map_name, map_code, description)
VALUES ('${MAP_ID}', '${FACILITY_ID}', '${FLOOR_ID}', 'B1 Main Parking Layout', 'MAP-B1-CAD', 'Master AutoCAD blueprint replication with 111 verified bays')
ON CONFLICT (id) DO UPDATE SET map_name = EXCLUDED.map_name;

-- 5. Map Version (Published)
INSERT INTO map_versions (id, parking_map_id, version_number, original_blueprint_path, coordinate_system, coordinate_unit, calibration_metadata, status, published_at)
VALUES (
    '${MAP_VERSION_ID}',
    '${MAP_ID}',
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
UPDATE parking_maps SET active_version_id = '${MAP_VERSION_ID}' WHERE id = '${MAP_ID}';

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
    ('00000000-0000-0000-0001-000000000001', '${ORG_ID}', '${FACILITY_ID}', '${FLOOR_ID}', 'CAM-01', 'High-Res Entry ANPR Camera', 'ANPR_ENTRY', 'Positioned over INGRESO Entry Gate', 'ONLINE'),
    ('00000000-0000-0000-0001-000000000002', '${ORG_ID}', '${FACILITY_ID}', '${FLOOR_ID}', 'CAM-02', 'East & Accessible Bays Camera', 'OVERHEAD_BAYS', 'Mount covering Zone East (Bays 1-8)', 'ONLINE'),
    ('00000000-0000-0000-0001-000000000003', '${ORG_ID}', '${FACILITY_ID}', '${FLOOR_ID}', 'CAM-03', 'North Wall Perimeter Camera', 'OVERHEAD_BAYS', 'Mount covering Zone North (Bays 9-37)', 'ONLINE'),
    ('00000000-0000-0000-0001-000000000004', '${ORG_ID}', '${FACILITY_ID}', '${FLOOR_ID}', 'CAM-04', 'West Wall & SALIDA Exit Camera', 'ANPR_EXIT', 'Mount covering Zone West and Exit Gate', 'ONLINE'),
    ('00000000-0000-0000-0001-000000000005', '${ORG_ID}', '${FACILITY_ID}', '${FLOOR_ID}', 'CAM-05', 'Center Island South Camera', 'OVERHEAD_BAYS', 'Mount covering Row CS (Bays 68-89)', 'ONLINE'),
    ('00000000-0000-0000-0001-000000000006', '${ORG_ID}', '${FACILITY_ID}', '${FLOOR_ID}', 'CAM-06', 'Center Island North Camera', 'OVERHEAD_BAYS', 'Mount covering Row CN (Bays 90-111)', 'ONLINE')
ON CONFLICT (facility_id, camera_code) DO UPDATE SET camera_name = EXCLUDED.camera_name, connection_status = EXCLUDED.connection_status;

-- 8. Parking Slots (111 Verified Blueprint Bays)
`

// Generate slot records
const slotIdMap = {}

slotsData.forEach((s, idx) => {
  const num = parseInt(s.slotNumber, 10)
  const slotUuid = `00000000-0000-0000-0002-${String(num).padStart(12, '0')}`
  slotIdMap[s.id] = slotUuid

  let rowCode = 'ROW_E'
  let zoneId = 'ZONE_EAST'
  let camUuid = '00000000-0000-0000-0001-000000000002'
  let distanceMeters = 10 + num * 0.4

  if (num >= 1 && num <= 8) {
    rowCode = 'ROW_E'
    zoneId = 'ZONE_EAST'
    camUuid = '00000000-0000-0000-0001-000000000002'
    distanceMeters = 10 + (8 - num) * 1.5
  } else if (num >= 9 && num <= 37) {
    rowCode = 'ROW_N'
    zoneId = 'ZONE_NORTH'
    camUuid = '00000000-0000-0000-0001-000000000003'
    distanceMeters = 25 + (37 - num) * 1.2
  } else if (num >= 38 && num <= 47) {
    rowCode = 'ROW_W'
    zoneId = 'ZONE_WEST'
    camUuid = '00000000-0000-0000-0001-000000000004'
    distanceMeters = 40 + (num - 38) * 1.4
  } else if (num >= 48 && num <= 67) {
    rowCode = 'ROW_S'
    zoneId = 'ZONE_SOUTH'
    camUuid = '00000000-0000-0000-0001-000000000002'
    distanceMeters = 15 + (67 - num) * 1.1
  } else if (num >= 68 && num <= 89) {
    rowCode = 'ROW_CS'
    zoneId = 'ZONE_CENTER_SOUTH'
    camUuid = '00000000-0000-0000-0001-000000000005'
    distanceMeters = 20 + (89 - num) * 1.0
  } else if (num >= 90 && num <= 111) {
    rowCode = 'ROW_CN'
    zoneId = 'ZONE_CENTER_NORTH'
    camUuid = '00000000-0000-0000-0001-000000000006'
    distanceMeters = 22 + (111 - num) * 1.0
  }

  const isOccupied = initialOccupiedSlotNumbers.includes(s.slotNumber)
  const status = isOccupied ? 'occupied' : 'available'
  const isAccessible = !!s.isAccessible
  const hasEvCharging = num % 12 === 0
  const slotType = s.type || 'STANDARD'
  const lengthMm = slotType === 'COMPACT' ? 4200 : slotType === 'LARGE' ? 5600 : 5000
  const widthMm = slotType === 'COMPACT' ? 2200 : slotType === 'LARGE' ? 2800 : 2500

  sql += `INSERT INTO parking_slots (id, organization_id, facility_id, floor_id, slot_code, row_code, slot_number, zone_id, slot_type, length_mm, width_mm, height_clearance_mm, supported_vehicle_categories, current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters)
VALUES ('${slotUuid}', '${ORG_ID}', '${FACILITY_ID}', '${FLOOR_ID}', 'B1-${s.id}', '${rowCode}', '${s.slotNumber}', '${zoneId}', '${slotType}', ${lengthMm}, ${widthMm}, 2400, ARRAY['SEDAN','HATCHBACK','COMPACT_CAR','COMPACT_SUV','MIDSIZE_SUV'], '${status}', true, ${isAccessible}, ${hasEvCharging}, ${distanceMeters.toFixed(1)})
ON CONFLICT (floor_id, slot_code) DO UPDATE SET current_status = EXCLUDED.current_status, slot_number = EXCLUDED.slot_number;

-- Map element geometry
INSERT INTO map_elements (id, map_version_id, parking_slot_id, element_type, geometry, properties, display_order)
VALUES (
    gen_random_uuid(),
    '${MAP_VERSION_ID}',
    '${slotUuid}',
    'parking_slot',
    '{"x": ${s.x}, "y": ${s.y}, "width": ${s.width}, "height": ${s.height}, "orientation": "${s.orientation}"}'::jsonb,
    '{"slotNumber": "${s.slotNumber}", "row": "${s.row}", "slotCode": "B1-${s.id}"}'::jsonb,
    ${num}
);

-- Camera slot association
INSERT INTO camera_slot_associations (camera_id, parking_slot_id, coverage_geometry, is_active)
VALUES ('${camUuid}', '${slotUuid}', '{"viewBoxCoverage": "FULL"}'::jsonb, true)
ON CONFLICT (camera_id, parking_slot_id) DO NOTHING;
`
})

// 9. Initial Occupied Vehicles & Sessions
sql += `\n-- 9. Initial Parked Vehicles and Active Sessions for the 10 CAD Red Cars\n`

initialOccupiedSlotNumbers.forEach((slotNum, i) => {
  const vehUuid = `00000000-0000-0000-0003-${String(slotNum).padStart(12, '0')}`
  const sessUuid = `00000000-0000-0000-0004-${String(slotNum).padStart(12, '0')}`
  const slotUuid = `00000000-0000-0000-0002-${String(slotNum).padStart(12, '0')}`
  const reg = `KA-04-CAD-${String(1000 + parseInt(slotNum, 10))}`

  sql += `
INSERT INTO vehicles (id, organization_id, registration_number, category_id, length_mm, width_mm, height_mm, metadata)
VALUES ('${vehUuid}', '${ORG_ID}', '${reg}', 'sedan', 4600, 1780, 1450, '{"color": "RED", "source": "CAD_BLUEPRINT"}'::jsonb)
ON CONFLICT (organization_id, registration_number) DO NOTHING;

INSERT INTO parking_sessions (id, organization_id, facility_id, vehicle_id, entry_time, allocated_at, parked_at, session_status, entry_source, allocated_slot_id)
VALUES ('${sessUuid}', '${ORG_ID}', '${FACILITY_ID}', '${vehUuid}', now() - interval '${30 + i * 10} minutes', now() - interval '${28 + i * 10} minutes', now() - interval '${25 + i * 10} minutes', 'occupied_confirmed', 'CAD_OVERLAY', '${slotUuid}')
ON CONFLICT (id) DO NOTHING;

UPDATE parking_slots SET active_session_id = '${sessUuid}' WHERE id = '${slotUuid}';

INSERT INTO slot_allocations (organization_id, facility_id, parking_session_id, parking_slot_id, allocated_at, allocation_status, allocation_score)
VALUES ('${ORG_ID}', '${FACILITY_ID}', '${sessUuid}', '${slotUuid}', now() - interval '${28 + i * 10} minutes', 'active', 98.0)
ON CONFLICT (parking_slot_id) WHERE allocation_status = 'active' DO NOTHING;
`
})

// 10. Navigation Graph Nodes & Edges
sql += `
-- 10. Navigation Graph Nodes for CAD Blueprint
INSERT INTO navigation_nodes (id, facility_id, floor_id, map_version_id, node_type, x_coordinate, y_coordinate, metadata)
VALUES
    ('ENTRY', '${FACILITY_ID}', '${FLOOR_ID}', '${MAP_VERSION_ID}', 'ENTRY', 645, 395, '{"label": "INGRESO Entrance Gate"}'::jsonb),
    ('EXIT', '${FACILITY_ID}', '${FLOOR_ID}', '${MAP_VERSION_ID}', 'EXIT', 95, 395, '{"label": "SALIDA Exit Gate"}'::jsonb),
    ('N_EAST_ENTRY', '${FACILITY_ID}', '${FLOOR_ID}', '${MAP_VERSION_ID}', 'LANE_INTERSECTION', 635, 360, '{"label": "East Gate Aisle"}'::jsonb),
    ('N_EAST_SOUTH_JCT', '${FACILITY_ID}', '${FLOOR_ID}', '${MAP_VERSION_ID}', 'LANE_INTERSECTION', 635, 265, '{"label": "East-South Lane Junction"}'::jsonb),
    ('N_EAST_MID', '${FACILITY_ID}', '${FLOOR_ID}', '${MAP_VERSION_ID}', 'LANE_INTERSECTION', 635, 180, '{"label": "East Mid Aisle"}'::jsonb),
    ('N_EAST_NORTH_JCT', '${FACILITY_ID}', '${FLOOR_ID}', '${MAP_VERSION_ID}', 'LANE_INTERSECTION', 635, 95, '{"label": "East-North Lane Junction"}'::jsonb),
    ('N_NORTH_E', '${FACILITY_ID}', '${FLOOR_ID}', '${MAP_VERSION_ID}', 'LANE_INTERSECTION', 615, 95, '{"label": "North Lane East"}'::jsonb),
    ('N_NORTH_CENTER', '${FACILITY_ID}', '${FLOOR_ID}', '${MAP_VERSION_ID}', 'LANE_INTERSECTION', 367, 95, '{"label": "North Central Junction"}'::jsonb),
    ('N_NORTH_W', '${FACILITY_ID}', '${FLOOR_ID}', '${MAP_VERSION_ID}', 'LANE_INTERSECTION', 110, 95, '{"label": "North-West Lane Turn"}'::jsonb),
    ('N_WEST_MID', '${FACILITY_ID}', '${FLOOR_ID}', '${MAP_VERSION_ID}', 'LANE_INTERSECTION', 110, 180, '{"label": "West Mid Aisle"}'::jsonb),
    ('N_WEST_SOUTH_JCT', '${FACILITY_ID}', '${FLOOR_ID}', '${MAP_VERSION_ID}', 'LANE_INTERSECTION', 110, 265, '{"label": "West-South Lane Junction"}'::jsonb),
    ('N_WEST_EXIT', '${FACILITY_ID}', '${FLOOR_ID}', '${MAP_VERSION_ID}', 'LANE_INTERSECTION', 110, 360, '{"label": "Exit Approach Aisle"}'::jsonb),
    ('N_SOUTH_E', '${FACILITY_ID}', '${FLOOR_ID}', '${MAP_VERSION_ID}', 'LANE_INTERSECTION', 615, 265, '{"label": "South Lane East"}'::jsonb),
    ('N_SOUTH_CENTER', '${FACILITY_ID}', '${FLOOR_ID}', '${MAP_VERSION_ID}', 'LANE_INTERSECTION', 367, 265, '{"label": "South Central Junction"}'::jsonb),
    ('LIFT_CENTER', '${FACILITY_ID}', '${FLOOR_ID}', '${MAP_VERSION_ID}', 'ELEVATOR', 367, 178, '{"label": "Central Mall Elevator"}'::jsonb)
ON CONFLICT (map_version_id, id) DO NOTHING;

-- Navigation Edges
INSERT INTO navigation_edges (map_version_id, source_node_id, destination_node_id, distance, direction, is_one_way)
VALUES
    ('${MAP_VERSION_ID}', 'ENTRY', 'N_EAST_ENTRY', 8.0, 'NORTH', true),
    ('${MAP_VERSION_ID}', 'N_EAST_ENTRY', 'N_EAST_SOUTH_JCT', 14.0, 'NORTH', true),
    ('${MAP_VERSION_ID}', 'N_EAST_SOUTH_JCT', 'N_EAST_MID', 12.0, 'NORTH', false),
    ('${MAP_VERSION_ID}', 'N_EAST_MID', 'N_EAST_NORTH_JCT', 12.0, 'NORTH', false),
    ('${MAP_VERSION_ID}', 'N_EAST_NORTH_JCT', 'N_NORTH_E', 4.0, 'WEST', false),
    ('${MAP_VERSION_ID}', 'N_NORTH_E', 'N_NORTH_CENTER', 36.0, 'WEST', false),
    ('${MAP_VERSION_ID}', 'N_NORTH_CENTER', 'N_NORTH_W', 36.0, 'WEST', false),
    ('${MAP_VERSION_ID}', 'N_NORTH_W', 'N_WEST_MID', 15.0, 'SOUTH', false),
    ('${MAP_VERSION_ID}', 'N_WEST_MID', 'N_WEST_SOUTH_JCT', 14.0, 'SOUTH', false),
    ('${MAP_VERSION_ID}', 'N_WEST_SOUTH_JCT', 'N_WEST_EXIT', 14.0, 'SOUTH', true),
    ('${MAP_VERSION_ID}', 'N_WEST_EXIT', 'EXIT', 8.0, 'SOUTH', true),
    ('${MAP_VERSION_ID}', 'N_EAST_SOUTH_JCT', 'N_SOUTH_E', 4.0, 'WEST', false),
    ('${MAP_VERSION_ID}', 'N_SOUTH_E', 'N_SOUTH_CENTER', 36.0, 'WEST', false),
    ('${MAP_VERSION_ID}', 'N_SOUTH_CENTER', 'N_WEST_SOUTH_JCT', 36.0, 'WEST', false),
    ('${MAP_VERSION_ID}', 'N_NORTH_CENTER', 'LIFT_CENTER', 11.0, 'SOUTH', false),
    ('${MAP_VERSION_ID}', 'LIFT_CENTER', 'N_SOUTH_CENTER', 11.0, 'SOUTH', false)
ON CONFLICT DO NOTHING;
`

fs.writeFileSync('supabase/seed.sql', sql)
console.log('Successfully generated supabase/seed.sql with 111 verified bays!')

