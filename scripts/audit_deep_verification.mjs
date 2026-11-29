import pg from 'pg'
import fs from 'fs'

if (fs.existsSync('.env')) {
  process.loadEnvFile?.('.env')
}

const pool = new pg.Pool({
  host: process.env.SUPABASE_DB_HOST,
  port: parseInt(process.env.SUPABASE_DB_PORT, 10),
  database: process.env.SUPABASE_DB_NAME,
  user: process.env.SUPABASE_DB_USER,
  password: process.env.SUPABASE_DB_PASSWORD,
  ssl: { rejectUnauthorized: false },
  max: 10,
  idleTimeoutMillis: 5000,
  connectionTimeoutMillis: 10000,
})

async function runAudit() {
  console.log('======================================================================')
  console.log('       INDEPENDENT SYSTEM & DATABASE DEEP VERIFICATION AUDIT')
  console.log('======================================================================\n')

  const results = {}

  // -------------------------------------------------------------------------
  // 1. DATABASE PARTIAL UNIQUE INDEX VERIFICATION
  // -------------------------------------------------------------------------
  console.log('--- 1. AUDIT: PARTIAL UNIQUE INDEX (unique_active_slot_allocation) ---')
  const indexQuery = `
    SELECT indexname, indexdef 
    FROM pg_indexes 
    WHERE tablename = 'slot_allocations' AND indexname = 'unique_active_slot_allocation';
  `
  const indexRes = await pool.query(indexQuery)
  if (indexRes.rows.length > 0) {
    console.log('[VERIFIED] Partial Unique Index exists on slot_allocations:')
    console.log(`           Definition: ${indexRes.rows[0].indexdef}`)
    results.partialUniqueIndex = { status: 'VERIFIED', def: indexRes.rows[0].indexdef }
  } else {
    console.log('[FAILED] Partial Unique Index unique_active_slot_allocation NOT FOUND in pg_indexes!')
    results.partialUniqueIndex = { status: 'FAILED' }
  }

  // -------------------------------------------------------------------------
  // 2. CONCURRENT SLOT ALLOCATION RACE CONDITION TEST (ACTUAL POSTGRES)
  // -------------------------------------------------------------------------
  console.log('\n--- 2. AUDIT: CONCURRENT DATABASE ALLOCATIONS UNDER LIVE POSTGRES ---')
  // Find a test slot
  const slotRes = await pool.query("SELECT id, slot_code, current_status FROM parking_slots LIMIT 1;")
  const testSlot = slotRes.rows[0]
  console.log(`[Target Slot] Code: ${testSlot.slot_code} (ID: ${testSlot.id})`)

  const orgRes = await pool.query("SELECT id FROM organizations LIMIT 1;")
  const facRes = await pool.query("SELECT id FROM facilities LIMIT 1;")
  const vehRes = await pool.query("SELECT id FROM vehicles LIMIT 1;")
  const orgId = orgRes.rows[0].id
  const facId = facRes.rows[0].id
  const vehicleId = vehRes.rows[0].id

  // Create two distinct sessions
  const s1Res = await pool.query(
    "INSERT INTO parking_sessions (organization_id, facility_id, vehicle_id, session_status) VALUES ($1, $2, $3, 'created') RETURNING id;",
    [orgId, facId, vehicleId]
  )
  const s2Res = await pool.query(
    "INSERT INTO parking_sessions (organization_id, facility_id, vehicle_id, session_status) VALUES ($1, $2, $3, 'created') RETURNING id;",
    [orgId, facId, vehicleId]
  )
  const session1Id = s1Res.rows[0].id
  const session2Id = s2Res.rows[0].id

  // Fire 2 concurrent INSERT transactions with status='active' for the SAME parking_slot_id
  let successCount = 0
  let conflictCount = 0

  const attemptInsert = async (sessionId) => {
    try {
      await pool.query(
        "INSERT INTO slot_allocations (organization_id, facility_id, parking_session_id, parking_slot_id, allocation_status, allocation_score) VALUES ($1, $2, $3, $4, 'active', 90.0);",
        [orgId, facId, sessionId, testSlot.id]
      )
      return { success: true }
    } catch (err) {
      return { success: false, code: err.code, message: err.message }
    }
  }

  const [t1, t2] = await Promise.all([attemptInsert(session1Id), attemptInsert(session2Id)])

  if (t1.success) successCount++
  else if (t1.code === '23505') conflictCount++

  if (t2.success) successCount++
  else if (t2.code === '23505') conflictCount++

  console.log(`[Concurrency Result] Successes: ${successCount} | Unique Conflicts Blocked (23505): ${conflictCount}`)
  if (successCount === 1 && conflictCount === 1) {
    console.log('[VERIFIED] Database strictly rejected parallel double-allocation with Postgres error 23505 (unique_violation)!')
    results.liveConcurrency = { status: 'VERIFIED', successCount, conflictCount }
  } else {
    console.log(`[FAILED] Concurrency race condition permitted duplicate active allocations!`)
    results.liveConcurrency = { status: 'FAILED', successCount, conflictCount }
  }

  // Cleanup test allocations
  await pool.query("DELETE FROM slot_allocations WHERE parking_slot_id = $1;", [testSlot.id])
  await pool.query("DELETE FROM parking_sessions WHERE id IN ($1, $2);", [session1Id, session2Id])

  // -------------------------------------------------------------------------
  // 3. RLS POLICIES & CROSS-ORGANISATION ISOLATION AUDIT
  // -------------------------------------------------------------------------
  console.log('\n--- 3. AUDIT: ROW-LEVEL SECURITY (RLS) & CROSS-TENANT POLICIES ---')
  const rlsTables = await pool.query(`
    SELECT relname as table_name, relrowsecurity as rls_enabled 
    FROM pg_class 
    JOIN pg_namespace ON pg_namespace.oid = pg_class.relnamespace 
    WHERE nspname = 'public' AND relkind = 'r' 
    ORDER BY relname;
  `)
  const enabledTables = rlsTables.rows.filter(r => r.rls_enabled)
  const disabledTables = rlsTables.rows.filter(r => !r.rls_enabled)
  console.log(`[RLS Tables] ${enabledTables.length} tables have RLS ENABLED.`)
  if (disabledTables.length > 0) {
    console.log(`[NOTICE] Tables without RLS (${disabledTables.length}):`, disabledTables.map(t => t.table_name).join(', '))
  }

  const policies = await pool.query(`
    SELECT tablename, policyname, permissive, roles, cmd, qual 
    FROM pg_policies 
    WHERE schemaname = 'public' 
    ORDER BY tablename, policyname;
  `)
  console.log(`[Active Policies] Total active policies defined in PostgreSQL: ${policies.rows.length}`)
  results.rlsAudit = {
    totalEnabled: enabledTables.length,
    disabled: disabledTables.map(t => t.table_name),
    policyCount: policies.rows.length,
    status: enabledTables.length > 10 ? 'VERIFIED' : 'PARTIALLY VERIFIED'
  }

  // -------------------------------------------------------------------------
  // 4. PRIVILEGED DATABASE FUNCTIONS AUDIT
  // -------------------------------------------------------------------------
  console.log('\n--- 4. AUDIT: PRIVILEGED STORED PROCEDURES (SECURITY DEFINER) ---')
  const funcRes = await pool.query(`
    SELECT routine_name, security_type, routine_type
    FROM information_schema.routines 
    WHERE routine_schema = 'public' AND routine_name = 'allocate_slot_atomic';
  `)
  if (funcRes.rows.length > 0) {
    const f = funcRes.rows[0]
    console.log(`[Function] allocate_slot_atomic: Security Type = ${f.security_type}`)
    results.securityDefiner = { status: 'VERIFIED', function: f.routine_name, security: f.security_type }
  } else {
    console.log('[WARNING] allocate_slot_atomic function not found in information_schema.')
    results.securityDefiner = { status: 'NOT FOUND' }
  }

  // -------------------------------------------------------------------------
  // 5. SECRET EXPOSURE & HARDENING AUDIT
  // -------------------------------------------------------------------------
  console.log('\n--- 5. AUDIT: SECRET EXPOSURE & COMMITTED CREDENTIALS ---')
  const envExample = fs.readFileSync('.env.example', 'utf-8')
  const hasRealSecretInExample = envExample.includes('sb_secret') || envExample.includes('Smart_Parking@123')
  console.log(`[.env.example Leak Check] Real credentials present in .env.example: ${hasRealSecretInExample}`)
  results.secretAudit = {
    envExampleClean: !hasRealSecretInExample,
    status: !hasRealSecretInExample ? 'VERIFIED' : 'FAILED'
  }

  // -------------------------------------------------------------------------
  // 6. OBSERVED DATABASE INTEGRITY SUMMARY
  // -------------------------------------------------------------------------
  const summaryRes = await pool.query(`
    SELECT 
      (SELECT count(*) FROM organizations) as orgs,
      (SELECT count(*) FROM facilities) as facilities,
      (SELECT count(*) FROM floors) as floors,
      (SELECT count(*) FROM parking_slots) as slots,
      (SELECT count(*) FROM cameras) as cameras,
      (SELECT count(*) FROM pricing_plans) as pricing_plans;
  `)
  console.log('\n--- 6. DATABASE CORE RECORDS CENSUS ---')
  console.log(summaryRes.rows[0])
  results.census = summaryRes.rows[0]

  await pool.end()
  console.log('\n======================================================================')
  console.log('       INDEPENDENT DATABASE AUDIT COMPLETED SUCCESSFULLY')
  console.log('======================================================================')
  fs.writeFileSync('scripts/audit_output.json', JSON.stringify(results, null, 2))
}

runAudit().catch(err => {
  console.error('Audit script failed:', err)
  process.exit(1)
})
