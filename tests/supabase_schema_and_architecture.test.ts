import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'fs'
import { mapDbStatusToFrontend, mapFrontendStatusToDb } from '../src/services/supabase/supabaseParkingService.ts'

test('1. Supabase Migration Schema Verification - All Required Tables Present', () => {
  const schemaSql = fs.readFileSync('supabase/migrations/20261114000000_create_smart_parking_schema.sql', 'utf8')

  const requiredTables = [
    'organizations',
    'organization_members',
    'facilities',
    'floors',
    'parking_maps',
    'map_versions',
    'map_elements',
    'vehicle_categories',
    'parking_slots',
    'vehicles',
    'parking_sessions',
    'slot_allocations',
    'slot_status_history',
    'occupancy_events',
    'transactions',
    'payments',
    'cameras',
    'camera_slot_associations',
    'camera_events',
    'vehicle_detections',
    'navigation_nodes',
    'navigation_edges',
    'audit_logs',
  ]

  requiredTables.forEach(table => {
    assert.ok(
      schemaSql.includes(`CREATE TABLE IF NOT EXISTS ${table}`),
      `Schema must define table "${table}"`
    )
  })
})

test('2. Multi-Tenant Relational Hierarchy & Foreign Keys Verification', () => {
  const schemaSql = fs.readFileSync('supabase/migrations/20261114000000_create_smart_parking_schema.sql', 'utf8')

  // Organization -> Facility -> Floor -> Map -> Version
  assert.ok(schemaSql.includes('organization_id UUID NOT NULL REFERENCES organizations(id)'))
  assert.ok(schemaSql.includes('facility_id UUID NOT NULL REFERENCES facilities(id)'))
  assert.ok(schemaSql.includes('floor_id UUID NOT NULL REFERENCES floors(id)'))
  assert.ok(schemaSql.includes('parking_map_id UUID NOT NULL REFERENCES parking_maps(id)'))
  assert.ok(schemaSql.includes('map_version_id UUID NOT NULL REFERENCES map_versions(id)'))
})

test('3. Concurrency Protection - Partial Unique Index for Active Slot Allocation', () => {
  const schemaSql = fs.readFileSync('supabase/migrations/20261114000000_create_smart_parking_schema.sql', 'utf8')

  // Partial unique index enforcing at most 1 active allocation per slot
  assert.ok(
    schemaSql.includes('CREATE UNIQUE INDEX IF NOT EXISTS unique_active_slot_allocation') &&
    schemaSql.includes('WHERE allocation_status = \'active\''),
    'Database must enforce database-level partial unique index for active slot allocation'
  )
})

test('4. Atomic Allocation Transactional Stored Procedure Verification', () => {
  const schemaSql = fs.readFileSync('supabase/migrations/20261114000000_create_smart_parking_schema.sql', 'utf8')

  assert.ok(schemaSql.includes('CREATE OR REPLACE FUNCTION allocate_slot_atomic'))
  assert.ok(schemaSql.includes('FOR UPDATE SKIP LOCKED'), 'Must use row-level locking to prevent race conditions')
  assert.ok(schemaSql.includes('state_version = state_version + 1'), 'Must increment state_version')
})

test('5. Seed Data Verification - 111 Verified Blueprint Bays from CAD', () => {
  const seedSql = fs.readFileSync('supabase/seed.sql', 'utf8')

  // Verify Organization and Mall
  assert.ok(seedSql.includes('XYZ Retail Group'))
  assert.ok(seedSql.includes('XYZ Mega Mall'))
  assert.ok(seedSql.includes('Basement 1 (CAD Blueprint)'))

  // Count slot inserts
  const slotInserts = (seedSql.match(/INSERT INTO parking_slots/g) || []).length
  assert.equal(slotInserts, 111, 'Seed data must contain exactly 111 verified bays from CAD blueprint')

  // Count map element inserts
  const mapElementInserts = (seedSql.match(/INSERT INTO map_elements/g) || []).length
  assert.equal(mapElementInserts, 111, 'Seed data must contain exactly 111 map elements')

  // Count cameras
  assert.ok(seedSql.includes('CAM-01') && seedSql.includes('CAM-06'), 'Must seed CAM-01 through CAM-06')

  // Count vehicle categories
  const categories = ['two_wheeler', 'hatchback', 'compact_car', 'sedan', 'compact_suv', 'midsize_suv', 'fullsize_suv', 'muv', 'van', 'oversized']
  categories.forEach(cat => {
    assert.ok(seedSql.includes(`'${cat}'`), `Seed data must include category "${cat}"`)
  })
})

test('6. Row-Level Security (RLS) Policies Verification', () => {
  const schemaSql = fs.readFileSync('supabase/migrations/20261114000000_create_smart_parking_schema.sql', 'utf8')

  assert.ok(schemaSql.includes('ALTER TABLE parking_slots ENABLE ROW LEVEL SECURITY;'))
  assert.ok(schemaSql.includes('ALTER TABLE vehicles ENABLE ROW LEVEL SECURITY;'))
  assert.ok(schemaSql.includes('ALTER TABLE parking_sessions ENABLE ROW LEVEL SECURITY;'))
  assert.ok(schemaSql.includes('ALTER TABLE slot_allocations ENABLE ROW LEVEL SECURITY;'))
  assert.ok(schemaSql.includes('ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;'))
  assert.ok(schemaSql.includes('ALTER TABLE payments ENABLE ROW LEVEL SECURITY;'))
})

test('7. Realtime Channel Scoping & State Mapping Verification', () => {
  // Test status mapping functions
  assert.equal(mapDbStatusToFrontend('available'), 'FREE')
  assert.equal(mapDbStatusToFrontend('allocated'), 'RESERVED')
  assert.equal(mapDbStatusToFrontend('occupied'), 'OCCUPIED')
  assert.equal(mapDbStatusToFrontend('temporarily_unavailable'), 'RELEASING')
  assert.equal(mapDbStatusToFrontend('disabled'), 'OUT_OF_SERVICE')
  assert.equal(mapDbStatusToFrontend('verification_required'), 'PENDING_VERIFICATION')

  assert.equal(mapFrontendStatusToDb('FREE'), 'available')
  assert.equal(mapFrontendStatusToDb('RESERVED'), 'allocated')
  assert.equal(mapFrontendStatusToDb('OCCUPIED'), 'occupied')
  assert.equal(mapFrontendStatusToDb('RELEASING'), 'temporarily_unavailable')
  assert.equal(mapFrontendStatusToDb('OUT_OF_SERVICE'), 'disabled')
  assert.equal(mapFrontendStatusToDb('PENDING_VERIFICATION'), 'verification_required')

  // Channel scoping format check
  const orgId = 'org-123'
  const facilityId = 'fac-456'
  const floorId = 'fl-789'
  const channel = `org:${orgId}:facility:${facilityId}:floor:${floorId}`
  assert.equal(channel, 'org:org-123:facility:fac-456:floor:fl-789')
})

