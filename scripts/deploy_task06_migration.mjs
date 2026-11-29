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

  const sql = fs.readFileSync('supabase/migrations/20261114000003_task06_payments_pricing.sql', 'utf8')
  console.log('Applying Task 06 migration (pricing_plans, pricing_rules, invoices, payment_transactions, refunds, financial_audit_logs)...')
  await client.query(sql)

  // Seed default pricing plan for main facility
  const fac = await client.query('SELECT id, organization_id FROM facilities LIMIT 1;')
  if (fac.rows.length > 0) {
    const facId = fac.rows[0].id
    const orgId = fac.rows[0].organization_id

    // Check if plan already exists
    const existing = await client.query('SELECT id FROM pricing_plans WHERE plan_code = $1;', ['PLAN_STD_MALL_2026'])
    let planId
    if (existing.rows.length === 0) {
      const planRes = await client.query(`
        INSERT INTO pricing_plans (organization_id, facility_id, plan_name, plan_code, description, currency, grace_period_minutes, max_daily_cap, is_active, is_default)
        VALUES ($1, $2, 'Standard Mall Visitor Tariff', 'PLAN_STD_MALL_2026', 'Standard hourly pricing with 15-minute grace period and category multipliers', 'INR', 15, 500.00, true, true)
        RETURNING id;
      `, [orgId, facId])
      planId = planRes.rows[0].id
      console.log('Created default pricing plan:', planId)
    } else {
      planId = existing.rows[0].id
      console.log('Found existing default pricing plan:', planId)
    }

    // Seed vehicle category rules
    const rules = [
      { category: 'TWO_WHEELER', firstHour: 20.00, additionalHour: 10.00, overnight: 80.00 },
      { category: 'HATCHBACK', firstHour: 40.00, additionalHour: 20.00, overnight: 120.00 },
      { category: 'COMPACT_CAR', firstHour: 40.00, additionalHour: 20.00, overnight: 120.00 },
      { category: 'SEDAN', firstHour: 50.00, additionalHour: 25.00, overnight: 150.00 },
      { category: 'COMPACT_SUV', firstHour: 50.00, additionalHour: 25.00, overnight: 150.00 },
      { category: 'MIDSIZE_SUV', firstHour: 60.00, additionalHour: 30.00, overnight: 180.00 },
      { category: 'FULLSIZE_SUV', firstHour: 60.00, additionalHour: 30.00, overnight: 180.00 },
      { category: 'LARGE_SUV', firstHour: 70.00, additionalHour: 35.00, overnight: 200.00 },
      { category: 'MUV', firstHour: 70.00, additionalHour: 35.00, overnight: 200.00 },
      { category: 'VAN', firstHour: 80.00, additionalHour: 40.00, overnight: 220.00 },
      { category: 'OVERSIZED', firstHour: 100.00, additionalHour: 50.00, overnight: 300.00 },
      { category: 'VAN_OVERSIZED', firstHour: 100.00, additionalHour: 50.00, overnight: 300.00 },
    ]

    for (const r of rules) {
      await client.query(`
        INSERT INTO pricing_rules (plan_id, vehicle_category, pricing_type, first_hour_rate, additional_hour_rate, per_minute_rate, flat_rate, overnight_rate, weekend_multiplier, peak_multiplier)
        VALUES ($1, $2, 'HOURLY', $3, $4, $5, 50.00, $6, 1.20, 1.00)
        ON CONFLICT DO NOTHING;
      `, [planId, r.category, r.firstHour, r.additionalHour, Math.round((r.additionalHour / 60) * 100) / 100, r.overnight])
    }
    console.log(`Seeded ${rules.length} vehicle category pricing rules!`)
  }

  // Verify created tables
  const tables = await client.query(`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
      AND table_name IN ('pricing_plans', 'pricing_rules', 'invoices', 'payment_transactions', 'refunds', 'financial_audit_logs');
  `)
  console.log('Verified Task 06 tables in database:', tables.rows.map(r => r.table_name))

  await client.end()
}

deploy().catch(err => {
  console.error('Migration failed:', err)
  process.exit(1)
})

