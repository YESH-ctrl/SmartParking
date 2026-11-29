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

async function seedCameras() {
  await client.connect()
  console.log('Connected to DB pooler...')

  const fac = await client.query('SELECT id, organization_id FROM facilities LIMIT 1;')
  const fl = await client.query('SELECT id FROM floors LIMIT 1;')
  const facilityId = fac.rows[0].id
  const orgId = fac.rows[0].organization_id
  const floorId = fl.rows[0].id

  const cameras = [
    { code: 'CAM_ENTRY_01', name: 'Ingreso Gate High-Speed ANPR', type: 'ENTRY_ANPR', loc: 'Main Ingress Gate lane 1 overhead gantry' },
    { code: 'CAM_EXIT_01', name: 'Salida Gate Departure ANPR', type: 'EXIT_ANPR', loc: 'Main Exit Barrier check station' },
    { code: 'CAM_ROW_A', name: 'Row A Ceiling Multicamera (North)', type: 'OVERHEAD_OCCUPANCY', loc: 'North perimeter bays A01 - A20' },
    { code: 'CAM_ROW_B', name: 'Row B Ceiling Multicamera', type: 'OVERHEAD_OCCUPANCY', loc: 'North-center horizontal bays B01 - B18' },
    { code: 'CAM_ROW_C', name: 'Row C Central Driving Aisle Camera', type: 'OVERHEAD_OCCUPANCY', loc: 'Central driving aisle bays C01 - C18' },
    { code: 'CAM_ROW_D', name: 'Row D South-Center Camera', type: 'OVERHEAD_OCCUPANCY', loc: 'South-center horizontal bays D01 - D18' },
    { code: 'CAM_ROW_E', name: 'Row E South Wall Camera', type: 'OVERHEAD_OCCUPANCY', loc: 'South perimeter bays E01 - E20' },
    { code: 'CAM_ROW_F', name: 'Row F Perimeter Bays Camera', type: 'OVERHEAD_OCCUPANCY', loc: 'Perimeter vertical bays F01 - F17' },
  ]

  for (const c of cameras) {
    await client.query(`
      INSERT INTO cameras (organization_id, facility_id, floor_id, camera_code, camera_name, camera_type, location_description, connection_status)
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, 'ONLINE'
      )
      ON CONFLICT (facility_id, camera_code) DO UPDATE
      SET camera_name = EXCLUDED.camera_name,
          camera_type = EXCLUDED.camera_type,
          location_description = EXCLUDED.location_description,
          connection_status = 'ONLINE',
          last_heartbeat_at = now();
    `, [orgId, facilityId, floorId, c.code, c.name, c.type, c.loc])
  }

  const res = await client.query('SELECT count(*) FROM cameras;')
  console.log(`Total cameras now in Supabase database: ${res.rows[0].count}`)

  await client.end()
}

seedCameras().catch(err => {
  console.error(err)
  process.exit(1)
})
