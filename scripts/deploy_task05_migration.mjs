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

async function deploy() {
  await client.connect()
  console.log('Connected to Supabase PostgreSQL pooler...')

  const sql = fs.readFileSync('supabase/migrations/20261114000002_task05_navigation_routes.sql', 'utf8')
  console.log('Applying Task 05 migration (floor_transitions, navigation_edge_obstructions, navigation_routes)...')
  await client.query(sql)

  // Seed sample floor transition ramp between B1 and B2
  const fac = await client.query('SELECT id FROM facilities LIMIT 1;')
  const floors = await client.query('SELECT id, floor_name FROM floors ORDER BY display_order;')

  if (fac.rows.length > 0 && floors.rows.length >= 2) {
    const facId = fac.rows[0].id
    const b1Id = floors.rows[0].id
    const b2Id = floors.rows[1].id

    await client.query(`
      INSERT INTO floor_transitions (facility_id, from_floor_id, to_floor_id, from_node_id, to_node_id, transition_type, distance_meters, max_height_mm, max_width_mm, is_bidirectional, is_enabled)
      VALUES ($1, $2, $3, 'RAMP_B1_SOUTH', 'RAMP_B2_NORTH', 'RAMP', 28.0, 2400, 3200, true, true)
      ON CONFLICT DO NOTHING;
    `, [facId, b1Id, b2Id])
    console.log('Seeded inter-floor vehicle ramp between', floors.rows[0].floor_name, 'and', floors.rows[1].floor_name)
  }

  console.log('Migration applied successfully!')

  const tables = await client.query(`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
      AND table_name IN ('floor_transitions', 'navigation_edge_obstructions', 'navigation_routes', 'navigation_nodes', 'navigation_edges');
  `)
  console.log('Verified Task 05 tables in database:', tables.rows.map(r => r.table_name))

  await client.end()
}

deploy().catch(err => {
  console.error('Migration failed:', err)
  process.exit(1)
})

