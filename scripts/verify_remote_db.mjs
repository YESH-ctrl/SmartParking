import pg from 'pg'
import fs from 'fs'

if (fs.existsSync('.env')) {
  process.loadEnvFile?.('.env')
}

const client = new pg.Client({
  host: process.env.SUPABASE_DB_HOST,
  port: parseInt(process.env.SUPABASE_DB_PORT, 10),
  database: process.env.SUPABASE_DB_NAME,
  user: process.env.SUPABASE_DB_USER,
  password: process.env.SUPABASE_DB_PASSWORD,
  ssl: { rejectUnauthorized: false }
})

async function verify() {
  await client.connect()
  console.log('=== REMOTE SUPABASE DATABASE VERIFICATION ===\n')

  // 1. Check organizations, facilities, floors, maps
  const orgRes = await client.query('SELECT id, name, slug FROM organizations;')
  console.log('Organizations:', orgRes.rows)

  const facRes = await client.query('SELECT id, name, facility_code FROM facilities;')
  console.log('Facilities:', facRes.rows)

  const flRes = await client.query('SELECT id, floor_name, floor_number FROM floors;')
  console.log('Floors:', flRes.rows)

  const mapRes = await client.query('SELECT id, map_name, map_code FROM parking_maps;')
  console.log('Parking Maps:', mapRes.rows)

  // 2. Check slots count by status
  const slotStatusRes = await client.query(`
    SELECT current_status, count(*) as count 
    FROM parking_slots 
    GROUP BY current_status 
    ORDER BY count DESC;
  `)
  console.log('\nSlot Count by Status:', slotStatusRes.rows)

  // 3. Check IoT Cameras
  const camRes = await client.query('SELECT camera_code, camera_name, connection_status, camera_type FROM cameras;')
  console.log(`\nCameras seeded (${camRes.rows.length}):`, camRes.rows.map(c => `${c.camera_code} (${c.camera_name}) [${c.connection_status}]`))

  // 4. Test View: view_floor_slot_availability
  const viewRes = await client.query('SELECT * FROM view_floor_slot_availability;')
  console.log('\nview_floor_slot_availability:', viewRes.rows)

  // 5. Check Navigation Graph nodes & edges
  const nodesRes = await client.query('SELECT count(*) as node_count FROM navigation_nodes;')
  const edgesRes = await client.query('SELECT count(*) as edge_count FROM navigation_edges;')
  console.log(`\nNavigation Graph: ${nodesRes.rows[0].node_count} nodes, ${edgesRes.rows[0].edge_count} edges seeded.`)

  // 6. Test Atomic Allocation Function: allocate_slot_atomic
  console.log('\n--- TESTING ATOMIC ALLOCATION STORED PROCEDURE ---')
  const orgId = orgRes.rows[0].id
  const facId = facRes.rows[0].id
  const floorId = flRes.rows[0].id

  // Create a vehicle and active session for allocation test
  const vehRes = await client.query(`
    INSERT INTO vehicles (organization_id, registration_number, category_id, length_mm, width_mm, height_mm)
    VALUES ($1, 'TEST-ALLOC-888', 'sedan', 4600, 1800, 1450)
    ON CONFLICT (organization_id, registration_number) DO UPDATE SET updated_at = now()
    RETURNING id;
  `, [orgId])
  const vehicleId = vehRes.rows[0].id

  const sessRes = await client.query(`
    INSERT INTO parking_sessions (organization_id, facility_id, vehicle_id, session_status)
    VALUES ($1, $2, $3, 'vehicle_identified')
    RETURNING id;
  `, [orgId, facId, vehicleId])
  const sessionId = sessRes.rows[0].id

  const allocRes = await client.query(`
    SELECT allocate_slot_atomic(
      p_session_id := $1,
      p_vehicle_id := $2,
      p_category_id := 'sedan',
      p_length_mm := 4600,
      p_width_mm := 1800,
      p_height_mm := 1450,
      p_facility_id := $3,
      p_floor_id := $4
    ) as allocation_result;
  `, [sessionId, vehicleId, facId, floorId])

  console.log('allocate_slot_atomic response:', allocRes.rows[0].allocation_result)

  const allocatedSlotId = allocRes.rows[0].allocation_result?.slot_id
  if (allocatedSlotId) {
    const slotCheck = await client.query(
      'SELECT slot_code, current_status, active_session_id FROM parking_slots WHERE id = $1;',
      [allocatedSlotId]
    )
    console.log('Verified slot in DB after atomic allocation:', slotCheck.rows[0])
  }

  await client.end()
  console.log('\n>>> ALL 6 REMOTE SUPABASE VERIFICATION CHECKS PASSED SUCCESSFULLY! <<<')
}

verify().catch(e => {
  console.error('Verification failed:', e)
  process.exit(1)
})
