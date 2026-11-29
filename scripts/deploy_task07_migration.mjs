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

  const sql = fs.readFileSync('supabase/migrations/20261114000004_task07_admin_analytics_ops.sql', 'utf8')
  console.log('Applying Task 07 migration (admin_users, operational_alerts, audit_logs extension)...')
  await client.query(sql)

  // Fetch organization and facility for seeding
  const orgRes = await client.query('SELECT id FROM organizations LIMIT 1;')
  const facRes = await client.query('SELECT id, organization_id FROM facilities LIMIT 1;')
  const floorRes = await client.query('SELECT id FROM floors LIMIT 1;')

  if (facRes.rows.length > 0) {
    const orgId = facRes.rows[0].organization_id
    const facId = facRes.rows[0].id
    const floorId = floorRes.rows.length > 0 ? floorRes.rows[0].id : null

    console.log(`Seeding admin users for Org ${orgId}, Fac ${facId}...`)

    const usersToSeed = [
      {
        email: 'super.admin@parkiq.com',
        fullName: 'Elena Rostova',
        role: 'SUPER_ADMIN',
        organizationId: null,
        facilityId: null,
        phone: '+91 98765 00001'
      },
      {
        email: 'org.admin@parkiq.com',
        fullName: 'Vikram Malhotra',
        role: 'ORGANIZATION_ADMIN',
        organizationId: orgId,
        facilityId: null,
        phone: '+91 98765 00002'
      },
      {
        email: 'facility.admin@parkiq.com',
        fullName: 'Aditi Sharma',
        role: 'FACILITY_ADMIN',
        organizationId: orgId,
        facilityId: facId,
        phone: '+91 98765 00003'
      },
      {
        email: 'operator.ramesh@parkiq.com',
        fullName: 'Ramesh Patel',
        role: 'PARKING_OPERATOR',
        organizationId: orgId,
        facilityId: facId,
        phone: '+91 98765 00004'
      },
      {
        email: 'finance.accounts@parkiq.com',
        fullName: 'Sneha Roy',
        role: 'FINANCE_USER',
        organizationId: orgId,
        facilityId: facId,
        phone: '+91 98765 00005'
      }
    ]

    for (const u of usersToSeed) {
      await client.query(`
        INSERT INTO admin_users (email, full_name, role, organization_id, facility_id, phone, is_active)
        VALUES ($1, $2, $3, $4, $5, $6, true)
        ON CONFLICT (email) DO UPDATE SET
          full_name = EXCLUDED.full_name,
          role = EXCLUDED.role,
          organization_id = EXCLUDED.organization_id,
          facility_id = EXCLUDED.facility_id;
      `, [u.email, u.fullName, u.role, u.organizationId, u.facilityId, u.phone])
    }
    console.log('Seeded 5 administrative users with role personas.')

    // Seed sample operational alerts
    console.log('Seeding sample operational alerts...')
    const sampleAlerts = [
      {
        alertType: 'CAMERA_OFFLINE',
        severity: 'HIGH',
        title: 'Entrance ANPR Camera Stale Heartbeat',
        description: 'Camera CAM-B1-ENTRY-01 has not reported a heartbeat for > 180 seconds.',
        entityType: 'camera',
        entityId: 'CAM-B1-ENTRY-01',
        status: 'OPEN',
        dedupKey: `alert-cam-offline-${facId}`
      },
      {
        alertType: 'OCCUPANCY_MISMATCH',
        severity: 'MEDIUM',
        title: 'Bay B1-E04 Occupancy Mismatch',
        description: 'Overhead sensor detected vehicle but state machine recorded bay as FREE.',
        entityType: 'slot',
        entityId: 'B1-E04',
        status: 'ACKNOWLEDGED',
        dedupKey: `alert-mismatch-e04-${facId}`
      },
      {
        alertType: 'LOW_CONFIDENCE_ANPR',
        severity: 'LOW',
        title: 'Low Confidence Plate Detection at Gate 1',
        description: 'Detected plate TS09EA??34 with confidence score 62.4% (Threshold: 85%).',
        entityType: 'vehicle',
        entityId: 'TS09EA??34',
        status: 'OPEN',
        dedupKey: `alert-anpr-lowconf-${facId}`
      },
      {
        alertType: 'SLOT_UNAVAILABLE',
        severity: 'MEDIUM',
        title: 'Bay B1-N18 Flagged for Maintenance',
        description: 'Oil spill reported by operator Ramesh Patel; bay temporarily disabled.',
        entityType: 'slot',
        entityId: 'B1-N18',
        status: 'IN_PROGRESS',
        dedupKey: `alert-slot-maint-n18-${facId}`
      }
    ]

    for (const a of sampleAlerts) {
      await client.query(`
        INSERT INTO operational_alerts (
          organization_id, facility_id, floor_id, alert_type, severity, title,
          description, related_entity_type, related_entity_id, status, dedup_key
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        ON CONFLICT (dedup_key) DO UPDATE SET
          title = EXCLUDED.title,
          status = EXCLUDED.status;
      `, [orgId, facId, floorId, a.alertType, a.severity, a.title, a.description, a.entityType, a.entityId, a.status, a.dedupKey])
    }
    console.log('Seeded 4 initial operational alerts.')
  }

  await client.end()
  console.log('Task 07 Database Migration and Seeding Complete!')
}

deploy().catch((err) => {
  console.error('Migration failed:', err)
  process.exit(1)
})

