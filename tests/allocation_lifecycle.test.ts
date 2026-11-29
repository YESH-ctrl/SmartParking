import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizePlate, formatPlateForDisplay, vehicleService } from '../src/services/allocation/vehicleService.ts'
import { compatibilityService, SlotPhysicalSpec } from '../src/services/allocation/compatibilityService.ts'
import { intelligentAllocationService } from '../src/services/allocation/intelligentAllocationService.ts'
import { sessionStateMachine } from '../src/services/allocation/sessionStateMachine.ts'
import { reservationTimeoutService } from '../src/services/allocation/reservationTimeoutService.ts'

test('1. License Plate Normalization & Formatting', () => {
  assert.equal(normalizePlate('ts 09 ab 1234'), 'TS09AB1234')
  assert.equal(normalizePlate('KA-04-MB-5566'), 'KA04MB5566')
  assert.equal(normalizePlate('  mh.12/cd-9999  '), 'MH12CD9999')
  assert.equal(normalizePlate('DL 1C AA 1111'), 'DL1CAA1111')
  assert.equal(normalizePlate(''), '')
  assert.equal(normalizePlate(null as any), '')

  const formatted = formatPlateForDisplay('TS09AB1234')
  assert.equal(formatted, 'TS 09 AB 1234')
})

test('2. Physical Dimensional Compatibility & Rejection Codes', () => {
  const standardSlot: SlotPhysicalSpec = {
    id: 'slot-test-01',
    slot_code: 'A01',
    slot_type: 'STANDARD',
    length_mm: 5000,
    width_mm: 2500,
    height_clearance_mm: 2400,
    supported_vehicle_categories: ['SEDAN', 'HATCHBACK', 'COMPACT_SUV'],
    current_status: 'available',
    is_enabled: true,
  }

  // Compatible vehicle: Sedan (4600 x 1780 x 1450)
  // Length: 4600 + 300 = 4900 <= 5000 (OK)
  // Width: 1780 + 300 = 2080 <= 2500 (OK)
  // Height: 1450 + 150 = 1600 <= 2400 (OK)
  const compatibleVehicle = {
    lengthMm: 4600,
    widthMm: 1780,
    heightMm: 1450,
    categoryId: 'SEDAN',
  }

  const evalCompatible = compatibilityService.evaluateCompatibility(compatibleVehicle, standardSlot)
  assert.equal(evalCompatible.isCompatible, true)
  assert.equal(evalCompatible.rejectionReasons.length, 0)
  assert.equal(evalCompatible.usableClearanceMm.lengthClearance, 400) // 5000 - 4600
  assert.equal(evalCompatible.usableClearanceMm.widthClearance, 720)  // 2500 - 1780

  // Incompatible vehicle: Too Long (4800 mm vehicle + 300 buffer = 5100 > 5000 mm slot)
  const tooLongVehicle = {
    lengthMm: 4800,
    widthMm: 1800,
    heightMm: 1500,
    categoryId: 'SEDAN',
  }
  const evalTooLong = compatibilityService.evaluateCompatibility(tooLongVehicle, standardSlot)
  assert.equal(evalTooLong.isCompatible, false)
  assert.ok(evalTooLong.rejectionReasons.includes('VEHICLE_TOO_LONG'))

  // Incompatible vehicle: Too Wide (2300 mm vehicle + 300 buffer = 2600 > 2500 mm slot)
  const tooWideVehicle = {
    lengthMm: 4500,
    widthMm: 2300,
    heightMm: 1500,
    categoryId: 'SEDAN',
  }
  const evalTooWide = compatibilityService.evaluateCompatibility(tooWideVehicle, standardSlot)
  assert.equal(evalTooWide.isCompatible, false)
  assert.ok(evalTooWide.rejectionReasons.includes('VEHICLE_TOO_WIDE'))

  // Incompatible vehicle: Too Tall (2300 mm vehicle + 150 buffer = 2450 > 2400 mm clearance)
  const tooTallVehicle = {
    lengthMm: 4500,
    widthMm: 1800,
    heightMm: 2300,
    categoryId: 'SEDAN',
  }
  const evalTooTall = compatibilityService.evaluateCompatibility(tooTallVehicle, standardSlot)
  assert.equal(evalTooTall.isCompatible, false)
  assert.ok(evalTooTall.rejectionReasons.includes('VEHICLE_TOO_TALL'))

  // Incompatible vehicle: Category Not Supported (TWO_WHEELER in Sedan-only bay)
  const unsupportedCategoryVehicle = {
    lengthMm: 2000,
    widthMm: 800,
    heightMm: 1200,
    categoryId: 'TWO_WHEELER',
  }
  const evalCat = compatibilityService.evaluateCompatibility(unsupportedCategoryVehicle, standardSlot)
  assert.equal(evalCat.isCompatible, false)
  assert.ok(evalCat.rejectionReasons.includes('CATEGORY_NOT_SUPPORTED'))

  // Incompatible: Slot Unavailable
  const occupiedSlot: SlotPhysicalSpec = {
    ...standardSlot,
    current_status: 'occupied',
  }
  const evalOccupied = compatibilityService.evaluateCompatibility(compatibleVehicle, occupiedSlot)
  assert.equal(evalOccupied.isCompatible, false)
  assert.ok(evalOccupied.rejectionReasons.includes('SLOT_UNAVAILABLE'))

  // Incompatible: Slot Disabled
  const disabledSlot: SlotPhysicalSpec = {
    ...standardSlot,
    is_enabled: false,
  }
  const evalDisabled = compatibilityService.evaluateCompatibility(compatibleVehicle, disabledSlot)
  assert.equal(evalDisabled.isCompatible, false)
  assert.ok(evalDisabled.rejectionReasons.includes('SLOT_DISABLED'))
})

test('3. Intelligent Multi-Objective Slot Allocation & Scoring', async () => {
  intelligentAllocationService.clearLocks()

  const request = {
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000001',
    floorId: '00000000-0000-0000-0000-000000000002',
    registrationNumber: 'TS-09-EA-2024',
    vehicleCategory: 'SEDAN' as any,
    dimensionsMm: {
      length: 4600,
      width: 1780,
      height: 1450,
    },
  }

  const response = await intelligentAllocationService.allocateSlot(request)

  assert.equal(response.success, true)
  assert.ok(response.slotCode.length > 0)
  assert.ok(response.allocationScore > 50)
  assert.ok(response.assignedBayNumber)
  assert.ok(response.reservationExpiresAt)
  assert.ok(response.routeNodes && response.routeNodes.length >= 3)
  assert.ok(response.scoreExplanation.summary.includes(response.slotCode))

  // Concurrency check: allocating again should choose a different slot
  const secondResponse = await intelligentAllocationService.allocateSlot({
    ...request,
    registrationNumber: 'KA-01-MJ-9999',
  })

  assert.equal(secondResponse.success, true)
  assert.notEqual(secondResponse.slotUuid, response.slotUuid, 'Must not double-allocate the same slot')
})

test('4. 10-State Parking Session Lifecycle & Slot Status Synchronization', async () => {
  sessionStateMachine.clearSessions()

  const sessionId = 'sess-test-lifecycle-001'
  const slotId = 'slot-test-lifecycle-bay'
  const slotCode = 'C05'

  // Initialize session in state machine
  sessionStateMachine.setSession({
    id: sessionId,
    organizationId: 'org-01',
    facilityId: 'fac-01',
    vehicleId: 'veh-01',
    slotId,
    slotCode,
    currentState: 'CREATED',
    entryTime: new Date().toISOString(),
    ticketToken: 'token-abc',
  })

  // 1. Transition CREATED -> VEHICLE_IDENTIFIED
  const t1 = await sessionStateMachine.transitionSession({
    sessionId,
    targetState: 'VEHICLE_IDENTIFIED',
    source: 'ANPR_CAM_01',
  })
  assert.equal(t1.success, true)
  assert.equal(t1.newState, 'VEHICLE_IDENTIFIED')

  // 2. Transition VEHICLE_IDENTIFIED -> ALLOCATED
  const t2 = await sessionStateMachine.transitionSession({
    sessionId,
    targetState: 'ALLOCATED',
    source: 'ALLOCATION_ENGINE',
  })
  assert.equal(t2.success, true)
  assert.equal(t2.newState, 'ALLOCATED')
  assert.equal(sessionStateMachine.mapSessionStateToSlotStatus('ALLOCATED'), 'allocated')

  // 3. Transition ALLOCATED -> APPROACHING
  const t3 = await sessionStateMachine.transitionSession({
    sessionId,
    targetState: 'APPROACHING',
    source: 'WAYFINDING_BEACON',
  })
  assert.equal(t3.success, true)
  assert.equal(t3.newState, 'APPROACHING')

  // 4. Transition APPROACHING -> PARKING_DETECTED
  const t4 = await sessionStateMachine.transitionSession({
    sessionId,
    targetState: 'PARKING_DETECTED',
    source: 'SLOT_ULTRASONIC_SENSOR',
  })
  assert.equal(t4.success, true)
  assert.equal(t4.newState, 'PARKING_DETECTED')
  assert.equal(sessionStateMachine.mapSessionStateToSlotStatus('PARKING_DETECTED'), 'occupied')

  // 5. Transition PARKING_DETECTED -> OCCUPIED_CONFIRMED
  const t5 = await sessionStateMachine.transitionSession({
    sessionId,
    targetState: 'OCCUPIED_CONFIRMED',
    source: 'OVERHEAD_CAMERA_CAM_C05',
  })
  assert.equal(t5.success, true)
  assert.equal(t5.newState, 'OCCUPIED_CONFIRMED')

  // 6. Transition OCCUPIED_CONFIRMED -> EXIT_DETECTED
  const t6 = await sessionStateMachine.transitionSession({
    sessionId,
    targetState: 'EXIT_DETECTED',
    source: 'DEPARTURE_LANE_CAMERA',
  })
  assert.equal(t6.success, true)
  assert.equal(t6.newState, 'EXIT_DETECTED')
  assert.equal(sessionStateMachine.mapSessionStateToSlotStatus('EXIT_DETECTED'), 'temporarily_unavailable')

  // 7. Transition EXIT_DETECTED -> COMPLETED
  const t7 = await sessionStateMachine.transitionSession({
    sessionId,
    targetState: 'COMPLETED',
    source: 'SALIDA_EXIT_BOOTH',
  })
  assert.equal(t7.success, true)
  assert.equal(t7.newState, 'COMPLETED')
  assert.equal(sessionStateMachine.mapSessionStateToSlotStatus('COMPLETED'), 'available')

  // 8. Illegal transition from terminal state COMPLETED -> ALLOCATED should fail
  const tIllegal = await sessionStateMachine.transitionSession({
    sessionId,
    targetState: 'ALLOCATED',
    source: 'TEST',
  })
  assert.equal(tIllegal.success, false)
  assert.ok(tIllegal.error?.includes('Illegal state transition'))
})

test('5. Reservation Expiry and Timeout Sweeper', async () => {
  sessionStateMachine.clearSessions()

  const activeSessionId = 'sess-active-recent'
  const expiredSessionId = 'sess-expired-timeout'

  // Session created 5 minutes ago (within 15-minute timeout window)
  sessionStateMachine.setSession({
    id: activeSessionId,
    organizationId: 'org-01',
    facilityId: 'fac-01',
    vehicleId: 'veh-01',
    slotId: 'slot-01',
    slotCode: 'A01',
    currentState: 'ALLOCATED',
    entryTime: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    allocatedAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    ticketToken: 'tok-01',
  })

  // Session created 20 minutes ago (exceeded 15-minute timeout window)
  sessionStateMachine.setSession({
    id: expiredSessionId,
    organizationId: 'org-01',
    facilityId: 'fac-01',
    vehicleId: 'veh-02',
    slotId: 'slot-02',
    slotCode: 'A02',
    currentState: 'ALLOCATED',
    entryTime: new Date(Date.now() - 20 * 60 * 1000).toISOString(),
    allocatedAt: new Date(Date.now() - 20 * 60 * 1000).toISOString(),
    ticketToken: 'tok-02',
  })

  // Run timeout sweeper with default 15-minute threshold (900 seconds)
  const swept = await reservationTimeoutService.sweepExpiredReservations(900)

  assert.equal(swept.length, 1)
  assert.equal(swept[0].sessionId, expiredSessionId)
  assert.equal(swept[0].actionTaken, 'CANCELLED')

  // Verify the expired session is now CANCELLED in session state machine
  const updatedExpired = await sessionStateMachine.getSession(expiredSessionId)
  assert.equal(updatedExpired?.currentState, 'CANCELLED')

  // Verify the active session is still ALLOCATED
  const updatedActive = await sessionStateMachine.getSession(activeSessionId)
  assert.equal(updatedActive?.currentState, 'ALLOCATED')
})

