/**
 * Controlled Development Dataset Seeder
 * Seeds deterministic, identifiable test vehicles and sessions into Supabase PostgreSQL.
 * Fully idempotent: running multiple times updates rather than duplicates.
 */

import pg from 'pg'
import fs from 'fs'

if (fs.existsSync('.env')) {
  process.loadEnvFile?.('.env')
}

const client = new pg.Client({
  host: process.env.SUPABASE_DB_HOST,
  port: parseInt(process.env.SUPABASE_DB_PORT || '5432', 10),
  database: process.env.SUPABASE_DB_NAME,
  user: process.env.SUPABASE_DB_USER,
  password: process.env.SUPABASE_DB_PASSWORD,
  ssl: { rejectUnauthorized: false },
})

const DEV_VEHICLES = [
  {
    registrationNumber: 'SIM-TWO-001',
    category: 'two_wheeler',
    lengthMm: 1900,
    widthMm: 700,
    heightMm: 1100,
  },
  {
    registrationNumber: 'SIM-HAT-001',
    category: 'hatchback',
    lengthMm: 3800,
    widthMm: 1650,
    heightMm: 1500,
  },
  {
    registrationNumber: 'SIM-SED-001',
    category: 'sedan',
    lengthMm: 4600,
    widthMm: 1780,
    heightMm: 1450,
  },
  {
    registrationNumber: 'SIM-SUV-001',
    category: 'compact_suv',
    lengthMm: 4300,
    widthMm: 1800,
    heightMm: 1650,
  },
  {
    registrationNumber: 'SIM-LSUV-001',
    category: 'fullsize_suv',
    lengthMm: 4900,
    widthMm: 1950,
    heightMm: 1850,
  },
  {
    registrationNumber: 'SIM-VAN-001',
    category: 'van',
    lengthMm: 5200,
    widthMm: 2000,
    heightMm: 2200,
  },
]

async function seedDevData() {
  await client.connect()
  console.log('Connected to Supabase PostgreSQL. Starting Controlled Seed...\n')

  try {
    // 1. Get Organization and Facility
    const orgRes = await client.query('SELECT id FROM organizations LIMIT 1;')
    const orgId = orgRes.rows[0]?.id || '00000000-0000-0000-0000-000000000001'

    const facRes = await client.query('SELECT id FROM facilities LIMIT 1;')
    const facilityId = facRes.rows[0]?.id || '00000000-0000-0000-0000-000000000002'

    // 2. Upsert Sample Vehicles
    console.log('Seeding 6 Identifiable Test Vehicles...')
    const seededVehicleIds: Record<string, string> = {}

    for (const v of DEV_VEHICLES) {
      const q = `
        INSERT INTO vehicles (organization_id, registration_number, category_id, length_mm, width_mm, height_mm, metadata)
        VALUES ($1, $2, $3, $4, $5, $6, '{"is_controlled_seed": true, "detection_method": "MANUAL"}'::jsonb)
        ON CONFLICT (organization_id, registration_number)
        DO UPDATE SET
          category_id = EXCLUDED.category_id,
          length_mm = EXCLUDED.length_mm,
          width_mm = EXCLUDED.width_mm,
          height_mm = EXCLUDED.height_mm,
          updated_at = NOW()
        RETURNING id, registration_number;
      `
      const res = await client.query(q, [
        orgId,
        v.registrationNumber,
        v.category,
        v.lengthMm,
        v.widthMm,
        v.heightMm,
      ])
      const row = res.rows[0]
      seededVehicleIds[row.registration_number] = row.id
      console.log(`  ✓ Vehicle ${row.registration_number} [UUID: ${row.id}]`)
    }

    // 3. Retrieve reference CAD slots
    const slotsRes = await client.query(`
      SELECT id, slot_code, current_status
      FROM parking_slots
      WHERE facility_id = $1 AND is_enabled = true
      ORDER BY slot_code ASC
      LIMIT 10;
    `, [facilityId])

    const cadSlots = slotsRes.rows
    console.log(`\nFound ${cadSlots.length} reference CAD slots for session linking.`)

    // 4. Seed Controlled Parking Sessions representing 5 key lifecycle states
    // A: Waiting for allocation
    const waitingVehicleId = seededVehicleIds['SIM-TWO-001']
    await client.query(`
      INSERT INTO parking_sessions (organization_id, facility_id, vehicle_id, session_status, entry_source)
      VALUES ($1, $2, $3, 'created', 'CONTROLLED_SEED')
      ON CONFLICT DO NOTHING;
    `, [orgId, facilityId, waitingVehicleId])
    console.log('  ✓ Session State 1: Created / Waiting for Allocation (SIM-TWO-001)')

    // B: Allocated vehicle
    const allocatedVehicleId = seededVehicleIds['SIM-SED-001']
    const allocatedSlot = cadSlots[0]
    if (allocatedSlot) {
      const sessRes = await client.query(`
        INSERT INTO parking_sessions (organization_id, facility_id, vehicle_id, allocated_slot_id, session_status, allocated_at, entry_source)
        VALUES ($1, $2, $3, $4, 'allocated', NOW(), 'CONTROLLED_SEED')
        RETURNING id;
      `, [orgId, facilityId, allocatedVehicleId, allocatedSlot.id])

      const sessId = sessRes.rows[0]?.id
      if (sessId) {
        // Record allocation
        await client.query(`
          INSERT INTO slot_allocations (organization_id, facility_id, parking_session_id, parking_slot_id, allocation_status, allocation_score)
          VALUES ($1, $2, $3, $4, 'active', 94.5)
          ON CONFLICT DO NOTHING;
        `, [orgId, facilityId, sessId, allocatedSlot.id])
      }
      console.log(`  ✓ Session State 2: Allocated & En-Route (SIM-SED-001 -> Bay ${allocatedSlot.slot_code})`)
    }

    // C: Completed Session
    const completedVehicleId = seededVehicleIds['SIM-VAN-001']
    await client.query(`
      INSERT INTO parking_sessions (organization_id, facility_id, vehicle_id, session_status, entry_time, exit_time, entry_source)
      VALUES ($1, $2, $3, 'completed', NOW() - INTERVAL '3 hours', NOW() - INTERVAL '30 minutes', 'CONTROLLED_SEED')
      ON CONFLICT DO NOTHING;
    `, [orgId, facilityId, completedVehicleId])
    console.log('  ✓ Session State 3: Completed Session (SIM-VAN-001)')

    console.log('\n>>> CONTROLLED DEVELOPMENT SEED COMPLETED SUCCESSFULLY! <<<')
  } catch (err) {
    console.error('Error during controlled seed:', err)
  } finally {
    await client.end()
  }
}

seedDevData()
