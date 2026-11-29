import test from 'node:test'
import assert from 'node:assert/strict'
import { anprService } from '../src/services/anpr/anprService.ts'
import { entryManagementService } from '../src/services/entry/entryManagementService.ts'
import { secureTicketService, sha256Hex } from '../src/services/tickets/secureTicketService.ts'
import { cameraManagementService } from '../src/services/camera/cameraManagementService.ts'
import { vehicleToSlotVerificationEngine } from '../src/services/camera/vehicleToSlotVerificationEngine.ts'
import { exitManagementService } from '../src/services/exit/exitManagementService.ts'
import { sessionStateMachine } from '../src/services/allocation/sessionStateMachine.ts'

test('1. ANPR Service Provider Abstraction & Plate Recognition', async () => {
  // Test simulated high-confidence plate
  const result = await anprService.recognize('PLATE=TS09EA2024')
  assert.equal(result.normalizedPlate, 'TS09EA2024')
  assert.equal(result.confidence > 80, true)
  assert.equal(result.isLowConfidence, false)
  assert.ok(result.boundingBox)

  // Test low-confidence blur simulation
  const lowConfResult = await anprService.recognize('LOW_CONF_blur_image_data')
  assert.equal(lowConfResult.isLowConfidence, true)
  assert.equal(lowConfResult.confidence < 80, true)
})

test('2. Automatic Vehicle Entry via ANPR (Method A)', async () => {
  entryManagementService.clearCooldown()

  const entryRes = await entryManagementService.processAutomaticEntry({
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000001',
    floorId: '00000000-0000-0000-0000-000000000002',
    cameraId: 'CAM_ENTRY_01',
    image: 'PLATE=DL01CA1234',
  })

  assert.equal(entryRes.success, true)
  assert.equal(entryRes.registrationNumber, 'DL01CA1234')
  assert.ok(entryRes.allocatedSlotCode)
  assert.ok(entryRes.ticketReference.startsWith('TKT-'))
  assert.ok(entryRes.token)
  assert.ok(entryRes.qrUrl.includes(entryRes.ticketReference))
})

test('3. Low-Confidence ANPR Flagging for Operator Review', async () => {
  entryManagementService.clearCooldown()

  const lowConfRes = await entryManagementService.processAutomaticEntry({
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000001',
    floorId: '00000000-0000-0000-0000-000000000002',
    cameraId: 'CAM_ENTRY_01',
    image: 'LOW_CONF_blurred_feed',
  })

  assert.equal(lowConfRes.success, false)
  assert.equal(lowConfRes.isManualVerificationRequired, true)
  assert.equal(lowConfRes.error, 'LOW_CONFIDENCE_ANPR_MANUAL_REVIEW_REQUIRED')
})

test('4. Duplicate Entry De-duplication Cooldown Protection', async () => {
  entryManagementService.clearCooldown()

  const firstEntry = await entryManagementService.processAutomaticEntry({
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000001',
    floorId: '00000000-0000-0000-0000-000000000002',
    cameraId: 'CAM_ENTRY_01',
    image: 'PLATE=KA04MH7788',
  })
  assert.equal(firstEntry.success, true)

  // Immediate second entry with same plate within cooldown must be ignored/denied
  const dupEntry = await entryManagementService.processAutomaticEntry({
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000001',
    floorId: '00000000-0000-0000-0000-000000000002',
    cameraId: 'CAM_ENTRY_01',
    image: 'PLATE=KA04MH7788',
  })

  assert.equal(dupEntry.success, false)
  assert.equal(dupEntry.error, 'DUPLICATE_ENTRY_EVENT_IGNORED')
})

test('5. Manual Vehicle Registration (Method B)', async () => {
  const manualRes = await entryManagementService.processManualEntry({
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000001',
    floorId: '00000000-0000-0000-0000-000000000002',
    registrationNumber: 'ts-08-mn-9999',
    vehicleCategory: 'SUV',
    lengthMm: 4850,
    widthMm: 1920,
    heightMm: 1770,
    operatorName: 'Operator-Desk-1',
  })

  assert.equal(manualRes.success, true)
  assert.equal(manualRes.registrationNumber, 'TS08MN9999')
  assert.ok(manualRes.allocatedSlotCode)
  assert.ok(manualRes.ticketReference)
})

test('6. Cryptographic QR Parking Ticket Hashing & Validation', async () => {
  secureTicketService.clearCache()

  const genResult = await secureTicketService.generateTicket({
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000001',
    parkingSessionId: 'sess-crypto-test-01',
    slotCode: 'B05',
    registrationNumber: 'MH12AB1234',
    vehicleCategory: 'SEDAN',
  })

  const ref = genResult.ticket.ticketReference
  const rawToken = genResult.rawToken
  const storedHash = genResult.ticket.tokenHash

  // Verify hash matches
  const expectedHash = await sha256Hex(rawToken)
  assert.equal(storedHash, expectedHash)

  // 1. Valid presentation with matching token
  const validCheck = await secureTicketService.validateTicket(ref, rawToken)
  assert.equal(validCheck.isValid, true)
  assert.equal(validCheck.ticketStatus, 'active')
  assert.equal(validCheck.slotCode, 'B05')

  // 2. Invalid presentation with wrong token
  const invalidCheck = await secureTicketService.validateTicket(ref, 'forged_fake_token')
  assert.equal(invalidCheck.isValid, false)
  assert.equal(invalidCheck.rejectionReason, 'INVALID_TOKEN_HASH')

  // 3. Ticket revocation
  await secureTicketService.revokeTicket(ref, 'DRIVER_REQUESTED_REPLACEMENT')
  const revokedCheck = await secureTicketService.validateTicket(ref, rawToken)
  assert.equal(revokedCheck.isValid, false)
  assert.equal(revokedCheck.rejectionReason, 'TICKET_REVOKED')
})

test('7. IoT Camera Management, Heartbeats & Offline Sweep', async () => {
  const cameras = await cameraManagementService.getCameras()
  assert.ok(cameras.length >= 7, 'Must register CAD blueprint cameras')

  const entryCam = cameras.find((c) => c.cameraCode === 'CAM_ENTRY_01')
  assert.ok(entryCam)
  assert.equal(entryCam?.cameraType, 'ENTRY_ANPR')

  // Record heartbeat
  const hbRes = await cameraManagementService.recordHeartbeat('CAM_ENTRY_01', 14)
  assert.equal(hbRes, true)

  // Simulate manual disconnection
  await cameraManagementService.updateCameraStatus('CAM_ROW_E', 'OFFLINE')
  const updatedCams = await cameraManagementService.getCameras()
  const rowECam = updatedCams.find((c) => c.cameraCode === 'CAM_ROW_E')
  assert.equal(rowECam?.connectionStatus, 'OFFLINE')

  // Reconnect
  await cameraManagementService.updateCameraStatus('CAM_ROW_E', 'ONLINE')
})

test('8. Vehicle-to-Slot Verification: Verified Match', async () => {
  sessionStateMachine.clearSessions()
  vehicleToSlotVerificationEngine.clearObservations()

  const sessionId = 'sess-match-01'
  const slotCode = 'C10'
  const plate = 'TS09XY5555'

  // Seed active session
  sessionStateMachine.setSession({
    id: sessionId,
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000001',
    vehicleId: 'veh-01',
    slotId: 'slot-c10',
    slotCode,
    currentState: 'ALLOCATED',
    entryTime: new Date().toISOString(),
    ticketToken: 'token-match',
    metadata: { registrationNumber: plate, slotCode },
  })

  const verificationRes = await vehicleToSlotVerificationEngine.verifyOccupancyDetection({
    cameraCode: 'CAM_ROW_C',
    slotCode,
    detectedPlate: plate,
    confidence: 96.0,
    isStationary: true,
  })

  assert.equal(verificationRes.outcome, 'verified_match')
  assert.equal(verificationRes.isConfirmed, true)
  assert.equal(verificationRes.requiresOperatorReview, false)

  // Verify session state updated to OCCUPIED_CONFIRMED
  const session = await sessionStateMachine.getSession(sessionId)
  assert.equal(session?.currentState, 'OCCUPIED_CONFIRMED')
})

test('9. Vehicle-to-Slot Verification: Wrong Slot Alert', async () => {
  sessionStateMachine.clearSessions()
  vehicleToSlotVerificationEngine.clearObservations()

  const sessionId = 'sess-wrong-slot-01'
  const assignedSlot = 'C12'
  const detectedSlot = 'B04' // Parked in wrong bay!
  const plate = 'KA05AA1111'

  sessionStateMachine.setSession({
    id: sessionId,
    organizationId: 'org-01',
    facilityId: 'fac-01',
    vehicleId: 'veh-02',
    slotId: 'slot-c12',
    slotCode: assignedSlot,
    currentState: 'ALLOCATED',
    entryTime: new Date().toISOString(),
    ticketToken: 'token-wrong-slot',
    metadata: { registrationNumber: plate, slotCode: assignedSlot },
  })

  const verificationRes = await vehicleToSlotVerificationEngine.verifyOccupancyDetection({
    cameraCode: 'CAM_ROW_B',
    slotCode: detectedSlot,
    detectedPlate: plate,
    confidence: 95.0,
    isStationary: true,
  })

  assert.equal(verificationRes.outcome, 'wrong_slot')
  assert.equal(verificationRes.isConfirmed, false)
  assert.equal(verificationRes.requiresOperatorReview, true)

  const session = await sessionStateMachine.getSession(sessionId)
  assert.equal(session?.currentState, 'VERIFICATION_REQUIRED')
})

test('10. Vehicle-to-Slot Verification: Wrong Vehicle Alert', async () => {
  sessionStateMachine.clearSessions()
  vehicleToSlotVerificationEngine.clearObservations()

  const sessionId = 'sess-wrong-veh-01'
  const assignedSlot = 'D08'
  const assignedPlate = 'DL03CD9999'
  const intruderPlate = 'MH01ZZ8888' // Different car in D08!

  sessionStateMachine.setSession({
    id: sessionId,
    organizationId: 'org-01',
    facilityId: 'fac-01',
    vehicleId: 'veh-03',
    slotId: 'slot-d08',
    slotCode: assignedSlot,
    currentState: 'ALLOCATED',
    entryTime: new Date().toISOString(),
    ticketToken: 'token-wrong-veh',
    metadata: { registrationNumber: assignedPlate, slotCode: assignedSlot },
  })

  const verificationRes = await vehicleToSlotVerificationEngine.verifyOccupancyDetection({
    cameraCode: 'CAM_ROW_D',
    slotCode: assignedSlot,
    detectedPlate: intruderPlate,
    confidence: 94.0,
    isStationary: true,
  })

  assert.equal(verificationRes.outcome, 'wrong_vehicle')
  assert.equal(verificationRes.isConfirmed, false)
  assert.equal(verificationRes.requiresOperatorReview, true)
})

test('11. Vehicle Exit Detection & Session Completion', async () => {
  sessionStateMachine.clearSessions()

  const sessionId = 'sess-exit-test-01'
  const slotCode = 'A05'
  const plate = 'TS07KJ4321'
  const entryTime = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString() // 2 hours ago

  sessionStateMachine.setSession({
    id: sessionId,
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000001',
    vehicleId: 'veh-exit-01',
    slotId: 'slot-a05',
    slotCode,
    currentState: 'OCCUPIED_CONFIRMED',
    entryTime,
    ticketToken: 'tkt-token-exit',
    metadata: { registrationNumber: plate, slotCode, categoryId: 'SEDAN' },
  })

  const exitRes = await exitManagementService.processExit({
    facilityId: '00000000-0000-0000-0000-000000000001',
    cameraCode: 'CAM_EXIT_01',
    registrationNumber: plate,
    paymentMethod: 'FASTAG',
  })

  assert.equal(exitRes.success, true)
  assert.equal(exitRes.registrationNumber, plate)
  assert.equal(exitRes.paymentStatus, 'PAID')
  assert.ok(exitRes.feeAmount > 0)
  assert.ok(exitRes.durationHours >= 1.9)

  // Verify session is now COMPLETED
  const updatedSession = await sessionStateMachine.getSession(sessionId)
  assert.equal(updatedSession?.currentState, 'COMPLETED')
})

