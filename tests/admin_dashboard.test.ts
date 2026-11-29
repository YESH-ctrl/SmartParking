import test from 'node:test'
import assert from 'node:assert/strict'
import { adminAuthService, SEED_ADMIN_USERS } from '../src/services/admin/adminAuthService'
import { adminDashboardService } from '../src/services/admin/adminDashboardService'
import { alertService } from '../src/services/admin/alertService'
import { userManagementService } from '../src/services/admin/userManagementService'
import { analyticsService } from '../src/services/admin/analyticsService'
import { reportExportService } from '../src/services/admin/reportExportService'
import { adminAuditService } from '../src/services/admin/adminAuditService'
import { supabase, isSupabaseConfigured } from '../src/services/supabase/supabaseClient'

// ==============================================================================
// 1. ROLE-BASED ACCESS CONTROL (RBAC) & LEAST-PRIVILEGE TESTS
// ==============================================================================

test('1. RBAC: Super Admin has platform-wide global access', async () => {
  const superAdmin = SEED_ADMIN_USERS.SUPER_ADMIN
  assert.equal(superAdmin.role, 'SUPER_ADMIN')
  assert.equal(adminAuthService.hasPermission('PLATFORM_MANAGE', superAdmin), true)
  assert.equal(adminAuthService.hasPermission('USER_MANAGE', superAdmin), true)
  assert.equal(adminAuthService.hasPermission('AUDIT_LOG_VIEW', superAdmin), true)
  assert.equal(adminAuthService.canAccessOrganization('any-org-id', superAdmin), true)
  assert.equal(adminAuthService.canAccessFacility('any-fac-id', superAdmin), true)
})

test('2. RBAC: Organization Admin Tenant Isolation & Scope Limits', async () => {
  const orgAdmin = SEED_ADMIN_USERS.ORGANIZATION_ADMIN
  assert.equal(orgAdmin.role, 'ORGANIZATION_ADMIN')
  assert.equal(adminAuthService.hasPermission('ORGANIZATION_MANAGE', orgAdmin), true)
  assert.equal(adminAuthService.hasPermission('PLATFORM_MANAGE', orgAdmin), false, 'Org Admin must not have platform-manage')

  // Scoped to own organization only
  const myOrg = orgAdmin.organizationId!
  const foreignOrg = '00000000-0000-0000-0000-999999999999'
  assert.equal(adminAuthService.canAccessOrganization(myOrg, orgAdmin), true)
  assert.equal(adminAuthService.canAccessOrganization(foreignOrg, orgAdmin), false, 'Org Admin cannot access foreign org')
})

test('3. RBAC: Parking Operator Role Limits (Least Privilege Enforcement)', async () => {
  const operator = SEED_ADMIN_USERS.PARKING_OPERATOR
  assert.equal(operator.role, 'PARKING_OPERATOR')

  // Allowed operational permissions
  assert.equal(adminAuthService.hasPermission('SLOT_MANAGE', operator), true)
  assert.equal(adminAuthService.hasPermission('VEHICLE_REGISTER', operator), true)
  assert.equal(adminAuthService.hasPermission('PAYMENT_COLLECT_CASH', operator), true)

  // Disallowed administrative permissions
  assert.equal(adminAuthService.hasPermission('USER_MANAGE', operator), false, 'Operator cannot manage users')
  assert.equal(adminAuthService.hasPermission('REFUND_ISSUE', operator), false, 'Operator cannot authorize refunds')
  assert.equal(adminAuthService.hasPermission('REPORT_EXPORT', operator), false, 'Operator cannot export reports')
})

test('4. RBAC: Privilege Escalation Prevention', async () => {
  const orgAdmin = SEED_ADMIN_USERS.ORGANIZATION_ADMIN

  // Attempt 1: Org Admin trying to invite a SUPER_ADMIN
  const escalateAttempt = await userManagementService.inviteUser(
    {
      email: 'hacker@parkiq.com',
      fullName: 'Escalation Attempt',
      role: 'SUPER_ADMIN',
    },
    orgAdmin
  )

  assert.equal(escalateAttempt.success, false)
  assert.ok(escalateAttempt.error?.includes('PRIVILEGE_ESCALATION_BLOCKED'))

  // Attempt 2: Org Admin trying to assign a user to a foreign organization
  const crossOrgAttempt = await userManagementService.inviteUser(
    {
      email: 'outsider@parkiq.com',
      fullName: 'Foreign Member',
      role: 'PARKING_OPERATOR',
      organizationId: '00000000-0000-0000-0000-999999999999', // Foreign org
    },
    orgAdmin
  )

  assert.equal(crossOrgAttempt.success, false)
  assert.ok(crossOrgAttempt.error?.includes('CROSS_ORGANIZATION_ACCESS_VIOLATION'))
})

test('5. RBAC: Authorized User Invitation & Status Toggle', async () => {
  const superAdmin = SEED_ADMIN_USERS.SUPER_ADMIN
  const uniqueEmail = `operator.${Date.now()}@parkiq.com`

  // 1. Super Admin invites new operator
  const inviteRes = await userManagementService.inviteUser(
    {
      email: uniqueEmail,
      fullName: 'Dev Test Operator',
      role: 'PARKING_OPERATOR',
      organizationId: '00000000-0000-0000-0000-000000000001',
      facilityId: '00000000-0000-0000-0000-000000000002',
    },
    superAdmin
  )

  assert.equal(inviteRes.success, true)
  assert.ok(inviteRes.user?.id)
  assert.equal(inviteRes.user?.isActive, true)

  // 2. Toggle active status to false (deactivate)
  const deactivateRes = await userManagementService.setUserActiveStatus(
    inviteRes.user!.id,
    false,
    superAdmin
  )
  assert.equal(deactivateRes.success, true)
  assert.equal(deactivateRes.user?.isActive, false)
})

// ==============================================================================
// 2. DASHBOARD KPIS & AGGREGATION ACCURACY TESTS
// ==============================================================================

test('6. Dashboard KPIs: Calculation Integrity & No Double Counting', async () => {
  const kpis = await adminDashboardService.getKPIs({
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000002',
    floorId: 'B1',
  })

  // 1. Verify capacity equals 111 blueprint bays
  assert.ok(kpis.totalCapacity >= 111, `Expected total capacity >= 111, got ${kpis.totalCapacity}`)

  // 2. Verify sub-statuses sum up to capacity without double counting
  const countedSum =
    kpis.availableSlots +
    kpis.allocatedSlots +
    kpis.occupiedSlots +
    kpis.temporarilyUnavailableSlots +
    kpis.disabledSlots +
    kpis.verificationRequiredSlots

  assert.equal(
    countedSum,
    kpis.totalCapacity,
    'Sub-statuses must partition the total capacity exactly without overlap or double-counting'
  )

  // 3. Occupancy percentage must be bounded between 0% and 100%
  assert.ok(kpis.occupancyPercentage >= 0 && kpis.occupancyPercentage <= 100)

  // 4. Financial sanity
  assert.ok(kpis.todayRevenue >= 0)
  assert.ok(kpis.pendingPayments >= 0)
})

// ==============================================================================
// 3. OPERATIONAL ALERTS & EXCEPTION LIFECYCLE TESTS
// ==============================================================================

test('7. Operational Alerts: Deduplication & Active Cooldown Protection', async () => {
  const dedupKey = `test-alert-dedup-${Date.now()}`

  // 1. Create initial alert
  const first = await alertService.createAlert({
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000002',
    alertType: 'CAMERA_OFFLINE',
    severity: 'HIGH',
    title: 'Camera CAM-B1-01 Stale Heartbeat',
    description: 'No heartbeat received in 180 seconds',
    relatedEntityType: 'camera',
    relatedEntityId: 'CAM-B1-01',
    dedupKey,
  })

  assert.equal(first.isDuplicate, false, 'First alert must be created')
  assert.equal(first.alert.status, 'OPEN')

  // 2. Create duplicate alert with same dedupKey while first is active
  const second = await alertService.createAlert({
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000002',
    alertType: 'CAMERA_OFFLINE',
    severity: 'HIGH',
    title: 'Camera CAM-B1-01 Stale Heartbeat',
    description: 'Repeated trigger',
    relatedEntityType: 'camera',
    relatedEntityId: 'CAM-B1-01',
    dedupKey,
  })

  assert.equal(second.isDuplicate, true, 'Duplicate active alert must be suppressed')
  assert.equal(second.alert.id, first.alert.id, 'Must return existing alert reference')
})

test('8. Operational Alerts: Full Lifecycle (Open -> Acknowledged -> In_Progress -> Resolved)', async () => {
  const res = await alertService.createAlert({
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000002',
    alertType: 'SLOT_UNAVAILABLE',
    severity: 'MEDIUM',
    title: 'Bay B1-E08 Oil Spill',
    description: 'Surface cleaning in progress',
    relatedEntityType: 'slot',
    relatedEntityId: 'B1-E08',
  })

  const alertId = res.alert.id

  // 1. Acknowledge
  const acked = await alertService.acknowledgeAlert(alertId, 'Ramesh Patel')
  assert.equal(acked?.status, 'ACKNOWLEDGED')

  // 2. Assign to Operator
  const assigned = await alertService.assignAlert(alertId, 'user-123', 'Ramesh Patel')
  assert.equal(assigned?.status, 'IN_PROGRESS')
  assert.equal(assigned?.assignedOperatorName, 'Ramesh Patel')

  // 3. Resolve with mandatory notes
  const resolved = await alertService.resolveAlert(
    alertId,
    'Bay cleaned and inspected. Re-enabled for allocation.',
    'Ramesh Patel'
  )
  assert.equal(resolved?.status, 'RESOLVED')
  assert.ok(resolved?.resolvedAt)
})

// ==============================================================================
// 4. ADMINISTRATIVE AUDIT TRAIL TESTS
// ==============================================================================

test('9. Audit Trail: Sensitive Administrative Operations Recording', async () => {
  const record = await adminAuditService.recordAudit({
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000002',
    actorName: 'Aditi Sharma',
    action: 'UPDATE_PRICING_PLAN',
    entityType: 'PRICING_PLAN',
    entityId: 'PLAN_STD_MALL_2026',
    newData: { maxDailyCap: 600.00 },
    reason: 'Weekend festival tariff surge',
  })

  assert.ok(record.id)
  assert.equal(record.action, 'UPDATE_PRICING_PLAN')
  assert.equal(record.reason, 'Weekend festival tariff surge')

  const logs = await adminAuditService.getAuditLogs({ limit: 10 })
  assert.ok(logs.length >= 1)
})

// ==============================================================================
// 5. PARKING UTILISATION & REVENUE ANALYTICS TESTS
// ==============================================================================

test('10. Utilisation Analytics: Dwell Time, Turnover & Automated Insights', async () => {
  const util = await analyticsService.getUtilisationAnalytics()

  assert.ok(util.averageParkingDurationMinutes > 0)
  assert.ok(util.parkingTurnoverRate > 0)
  assert.ok(util.peakArrivalHours.length >= 1)
  assert.ok(util.vehicleCategoryDistribution.length >= 1)
  assert.ok(util.insights.length >= 2, 'Must generate derived operational intelligence observations')
})

test('11. Revenue Analytics: Financial KPIs & Payment Method Breakdown', async () => {
  const rev = await analyticsService.getRevenueAnalytics()

  assert.ok(rev.todayRevenue >= 0)
  assert.ok(rev.weeklyRevenue >= rev.todayRevenue)
  assert.ok(rev.totalCollectedRevenue >= rev.todayRevenue)
  assert.ok(rev.revenueByMethod.length >= 2, 'Must report UPI, Card, and Cash breakdowns')
  assert.ok(rev.revenueByCategory.length >= 3, 'Must report Sedans, SUVs, and Two-Wheelers')
})

// ==============================================================================
// 6. ENTERPRISE REPORTING & CSV EXPORT TESTS
// ==============================================================================

test('12. Reports: Occupancy Report Generation & Compliant CSV Export', async () => {
  const report = await reportExportService.generateReport('OCCUPANCY', {
    facilityId: '00000000-0000-0000-0000-000000000002',
  })

  assert.equal(report.reportType, 'OCCUPANCY')
  assert.ok(report.rowCount > 0)
  assert.ok(report.headers.includes('Slot Code'))
  assert.ok(report.csvContent.includes('# Parking Slot Occupancy & Inventory Report'))
  assert.ok(report.csvContent.includes('Slot Code,Floor,Zone,Status'))
})

test('13. Reports: Revenue Report Generation & Compliant CSV Export', async () => {
  const report = await reportExportService.generateReport('REVENUE')

  assert.equal(report.reportType, 'REVENUE')
  assert.ok(report.rowCount > 0)
  assert.ok(report.headers.includes('Collected Amount (INR)'))
  assert.ok(report.csvContent.includes('# Financial Parking Revenue & Collection Report'))
})

test('14. Reports: Operational Alerts Log Generation', async () => {
  const report = await reportExportService.generateReport('ALERTS')

  assert.equal(report.reportType, 'ALERTS')
  assert.ok(report.headers.includes('Alert ID'))
  assert.ok(report.headers.includes('Severity'))
})

// ==============================================================================
// 7. SUPABASE DATABASE SCHEMA VERIFICATION
// ==============================================================================

test('15. Supabase Database: admin_users & operational_alerts Tables Verification', async () => {
  if (isSupabaseConfigured()) {
    // 1. Verify admin_users table
    const { data: users, error: uErr } = await supabase
      .from('admin_users')
      .select('id, email, role, is_active')
      .limit(5)

    assert.equal(uErr, null, 'admin_users table should query without error')
    assert.ok(users && users.length >= 1, 'Default admin users should be present')

    // 2. Verify operational_alerts table
    const { data: alerts, error: aErr } = await supabase
      .from('operational_alerts')
      .select('id, alert_type, severity, status')
      .limit(5)

    assert.equal(aErr, null, 'operational_alerts table should query without error')
    assert.ok(alerts && alerts.length >= 1, 'Default operational alerts should be present')
  } else {
    console.log('Skipping Supabase live DB test (mock mode)')
  }
})

