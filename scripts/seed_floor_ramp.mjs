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

async function seed() {
  await client.connect()

  const facId = '00000000-0000-0000-0000-000000000002'
  const b1Id = '00000000-0000-0000-0000-000000000003'
  const b2Id = '00000000-0000-0000-0000-000000000004'

  await client.query(`
    INSERT INTO floors (id, facility_id, floor_name, floor_number, display_order, max_clearance_height_mm, is_active)
    VALUES ('${b2Id}', '${facId}', 'Basement 2 (Extended)', -2, 2, 2400, true)
    ON CONFLICT (id) DO NOTHING;
  `)

  await client.query(`
    INSERT INTO floor_transitions (facility_id, from_floor_id, to_floor_id, from_node_id, to_node_id, transition_type, distance_meters, max_height_mm, max_width_mm, is_bidirectional, is_enabled)
    VALUES ('${facId}', '${b1Id}', '${b2Id}', 'RAMP_B1_SOUTH', 'RAMP_B2_NORTH', 'RAMP', 28.0, 2400, 3200, true, true)
    ON CONFLICT (id) DO NOTHING;
  `)

  console.log('Seeded floor B2 and vehicle ramp transition successfully!')
  await client.end()
}

seed().catch(err => {
  console.error(err)
  process.exit(1)
})
