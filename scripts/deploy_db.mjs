import fs from 'fs'
import pg from 'pg'
const { Client } = pg

// Load .env if present
if (fs.existsSync('.env')) {
  try {
    if (typeof process.loadEnvFile === 'function') {
      process.loadEnvFile('.env')
    } else {
      const envContent = fs.readFileSync('.env', 'utf8')
      envContent.split(/\r?\n/).forEach(line => {
        const trimmed = line.trim()
        if (trimmed && !trimmed.startsWith('#') && trimmed.includes('=')) {
          const idx = trimmed.indexOf('=')
          const key = trimmed.slice(0, idx).trim()
          let val = trimmed.slice(idx + 1).trim()
          if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
            val = val.slice(1, -1)
          }
          if (!process.env[key]) {
            process.env[key] = val
          }
        }
      })
    }
  } catch (e) {
    // ignore
  }
}

const host = process.env.SUPABASE_DB_HOST || 'db.ilubuplvenvebygvpyep.supabase.co'
const port = parseInt(process.env.SUPABASE_DB_PORT || '5432', 10)
const database = process.env.SUPABASE_DB_NAME || 'postgres'
const user = process.env.SUPABASE_DB_USER || 'postgres'
const password = process.env.SUPABASE_DB_PASSWORD || process.argv[2]

if (!password) {
  console.error('Error: Database password is required.')
  console.log('Usage: node scripts/deploy_db.mjs <DATABASE_PASSWORD>')
  console.log('Or set SUPABASE_DB_PASSWORD in .env')
  process.exit(1)
}

async function deploy() {
  console.log(`Connecting to PostgreSQL at ${host}:${port}/${database} as ${user}...`)
  const client = new Client({
    host,
    port,
    database,
    user,
    password,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 10000,
  })

  try {
    await client.connect()
    console.log('Connected successfully to PostgreSQL database!')

    const sql = fs.readFileSync('supabase/full_schema_and_seed.sql', 'utf8')
    console.log(`Executing schema and seed migration (${Math.round(sql.length / 1024)} KB)...`)

    await client.query(sql)
    console.log('Migration executed successfully!')

    // Validate table count
    const res = await client.query(`
      SELECT count(*) as table_count 
      FROM information_schema.tables 
      WHERE table_schema = 'public';
    `)
    console.log(`Verified ${res.rows[0].table_count} tables created in public schema.`)

    // Verify slot inventory
    const slotRes = await client.query(`SELECT count(*) as slot_count FROM parking_slots;`)
    console.log(`Verified ${slotRes.rows[0].slot_count} parking slots seeded.`)

    await client.end()
    console.log('Database deployment complete!')
  } catch (err) {
    console.error('Deployment error:', err.message)
    process.exit(1)
  }
}

deploy()

