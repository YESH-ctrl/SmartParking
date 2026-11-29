import { test } from 'node:test'
import assert from 'node:assert'
import { VehicleDimensionValidator } from '../src/algorithms/compatibility/vehicleDimensionValidator'
import { SlotCompatibilityAlgorithm } from '../src/algorithms/compatibility/slotCompatibility'
import { AllocationEngine } from '../src/algorithms/allocation/allocationEngine'
import { inspectorApi } from '../src/services/api/inspectorApi'
import { supabase } from '../src/services/supabase/supabaseClient'

test('1. Vehicle Dimension Validator Algorithm - Physical Bounds Check', () => {
  // Standard Sedan: Valid
  const validSedan = VehicleDimensionValidator.validate({
    lengthMm: 4600,
    widthMm: 1780,
    heightMm: 1450,
  })
  assert.strictEqual(validSedan.valid, true)
  assert.strictEqual(validSedan.code, 'VALID')

  // Excessive Height: Rejection
  const tallTruck = VehicleDimensionValidator.validate({
    lengthMm: 5500,
    widthMm: 2100,
    heightMm: 3200, // exceeds 2800mm limit
  })
  assert.strictEqual(tallTruck.valid, false)
  assert.strictEqual(tallTruck.code, 'HEIGHT_EXCEEDS')

  // Zero / Negative Dimensions
  const invalidDims = VehicleDimensionValidator.validate({
    lengthMm: -100,
    widthMm: 1800,
    heightMm: 1500,
  })
  assert.strictEqual(invalidDims.valid, false)
  assert.strictEqual(invalidDims.code, 'ZERO_OR_NEGATIVE_DIMENSIONS')
})

test('2. Slot Compatibility Algorithm - Buffer and Clearance Margin Check', () => {
  const candidateSlot = {
    id: 'slot-b1-01',
    slotCode: 'B1-01',
    floorId: 'B1',
    slotType: 'STANDARD' as const,
    lengthMm: 5000,
    widthMm: 2500,
    heightClearanceMm: 2400,
    isAccessible: false,
    hasEvCharger: false,
    isEnabled: true,
    currentStatus: 'available' as const,
  }

  // Compatible Sedan
  const res = SlotCompatibilityAlgorithm.checkCompatibility(candidateSlot, {
    lengthMm: 4500,
    widthMm: 1800,
    heightMm: 1450,
  })
  assert.strictEqual(res.isCompatible, true)
  assert.ok(res.lateralClearanceMm >= 200)

  // Oversized Vehicle exceeding slot length
  const oversizeRes = SlotCompatibilityAlgorithm.checkCompatibility(candidateSlot, {
    lengthMm: 5200, // exceeds 5000mm
    widthMm: 2000,
    heightMm: 1800,
  })
  assert.strictEqual(oversizeRes.isCompatible, false)
  assert.strictEqual(oversizeRes.rejectionCode, 'LENGTH_INSUFFICIENT')
})

test('3. Pure Allocation Engine - Multi-Objective Evaluation & Scoring', () => {
  const slots = [
    {
      id: 'slot-1',
      slotCode: 'B1-NEAR-01',
      floorId: 'B1',
      slotType: 'STANDARD' as const,
      lengthMm: 5000,
      widthMm: 2500,
      heightClearanceMm: 2400,
      isAccessible: false,
      hasEvCharger: false,
      isEnabled: true,
      currentStatus: 'available' as const,
    },
    {
      id: 'slot-2',
      slotCode: 'B1-FAR-50',
      floorId: 'B1',
      slotType: 'STANDARD' as const,
      lengthMm: 5000,
      widthMm: 2500,
      heightClearanceMm: 2400,
      isAccessible: false,
      hasEvCharger: false,
      isEnabled: true,
      currentStatus: 'available' as const,
    },
  ]

  const distances = {
    'slot-1': 10.0, // Near entrance
    'slot-2': 75.0, // Far from entrance
  }

  const result = AllocationEngine.evaluate({
    slots,
    vehicleDimensions: { lengthMm: 4600, widthMm: 1780, heightMm: 1450 },
    vehicleCategory: 'SEDAN',
    slotDistancesMeters: distances,
  })

  assert.strictEqual(result.success, true)
  assert.ok(result.bestSlot)
  // Nearer slot should score higher
  assert.strictEqual(result.bestSlot.slotId, 'slot-1')
  assert.ok(result.bestSlot.totalScore > result.rankedCandidates[1].totalScore)
})

test('4. Live Database Inspector - Direct PostgreSQL Connectivity & Live Counts', async () => {
  const health = await inspectorApi.getHealthStatus()
  assert.strictEqual(health.connected, true, 'Supabase PostgreSQL must be connected')
  assert.strictEqual(health.databaseStatus, 'HEALTHY')
  assert.ok(health.latencyMs > 0)

  const counts = await inspectorApi.getTableCounts()
  assert.ok(counts.length >= 8)

  const slotsCount = counts.find((c) => c.table === 'parking_slots')
  assert.ok(slotsCount && slotsCount.count === 111, 'Must have exactly 111 CAD blueprint slots')

  const orgsCount = counts.find((c) => c.table === 'organizations')
  assert.ok(orgsCount && (orgsCount.count || 0) >= 1)
})

test('5. Live Database Inspector - Automated Persistence & Relational Join Verification', async () => {
  const testResults = await inspectorApi.runPersistenceVerificationTest()
  assert.ok(testResults.length >= 4, 'Must execute all 4 verification steps')

  const failedSteps = testResults.filter((s) => s.status === 'FAILED')
  assert.strictEqual(failedSteps.length, 0, `All persistence test steps must pass: ${JSON.stringify(failedSteps)}`)

  // Step 1: Vehicle insertion confirmed
  assert.strictEqual(testResults[0].status, 'PASSED')
  assert.ok(testResults[0].record.id, 'Must contain database-generated UUID')

  // Step 2: Vehicle re-fetch confirmed
  assert.strictEqual(testResults[1].status, 'PASSED')

  // Step 3: Session creation confirmed
  assert.strictEqual(testResults[2].status, 'PASSED')

  // Step 4: Relational foreign key join confirmed
  assert.strictEqual(testResults[3].status, 'PASSED')
})

test('6. Controlled Development Seed Dataset - Verification of SIM Vehicles', async () => {
  const { data: vehicles, error } = await supabase
    .from('vehicles')
    .select('id, registration_number, category_id, length_mm')
    .ilike('registration_number', 'SIM-%')
    .order('registration_number', { ascending: true })

  assert.strictEqual(error, null, 'Must query vehicles without error')
  assert.ok(vehicles && vehicles.length >= 6, 'Must contain all 6 controlled seed vehicles')

  const plates = vehicles.map((v) => v.registration_number)
  assert.ok(plates.includes('SIM-TWO-001'))
  assert.ok(plates.includes('SIM-HAT-001'))
  assert.ok(plates.includes('SIM-SED-001'))
  assert.ok(plates.includes('SIM-SUV-001'))
  assert.ok(plates.includes('SIM-LSUV-001'))
  assert.ok(plates.includes('SIM-VAN-001'))
})

