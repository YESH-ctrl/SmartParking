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

  const sql = fs.readFileSync('supabase/migrations/20261114000001_task04_entry_tickets_iot.sql', 'utf8')
  console.log('Applying Task 04 migration (parking_tickets, entry_events, device_health_events)...')
  await client.query(sql)

  console.log('Migration applied successfully!')

  // Verify tables
  const tables = await client.query(`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
      AND table_name IN ('parking_tickets', 'entry_events', 'device_health_events', 'cameras', 'camera_events', 'vehicle_detections');
  `)
  console.log('Verified Task 04 tables in database:', tables.rows.map(r => r.table_name))

  await client.end()
}

deploy().catch(err => {
  console.error('Migration failed:', err)
  process.exit(1)
})

