import test from 'node:test'
import assert from 'node:assert/strict'
import { vehicleService } from '../src/services/allocation/vehicleService'
import { intelligentAllocationService } from '../src/services/allocation/intelligentAllocationService'
import { sessionStateMachine } from '../src/services/allocation/sessionStateMachine'
import { secureTicketService } from '../src/services/tickets/secureTicketService'
import { indoorNavigationService } from '../src/services/navigation/indoorNavigationService'
import { vehicleVerificationService } from '../src/services/anpr/vehicleVerificationService'
import { pricingEngineService } from '../src/services/pricing/pricingEngineService'
import { billingService } from '../src/services/billing/billingService'
import { paymentGatewayService } from '../src/services/payments/paymentGatewayService'
import { exitValidationService } from '../src/services/exit/exitValidationService'
import { anprService } from '../src/services/anpr/anprService'

// ==============================================================================
// END-TO-END UNIFIED VEHICLE LIFECYCLE INTEGRATION TEST
// ==============================================================================

test('E2E Lifecycle: Complete 14-Step Vehicle Parking & Exit Clearance Journey', async () => {
  const plateNumber = 'TS09EA' + Math.floor(1000 + Math.random() * 9000)
  const categoryId = 'SEDAN'
  const facilityId = '00000000-0000-0000-0000-000000000002'
  const organizationId = '00000000-0000-0000-0000-000000000001'
  const floorId = '00000000-0000-0000-0000-000000000003'

  // STEP 1: VEHICLE ARRIVAL & ANPR DETECTION
  const anprResult = await anprService.recognizePlate({
    cameraId: 'CAM-B1-ENTRY-01',
    mockPlateText: plateNumber,
  })
  assert.equal(anprResult.success, true)
  assert.equal(anprResult.plate, plateNumber)
  assert.ok(anprResult.confidence >= 85.0)

  // STEP 2: VEHICLE CLASSIFICATION & DIMENSIONAL VALIDATION
  const vehicle = await vehicleService.getOrCreateVehicle(organizationId, plateNumber, categoryId)
  assert.ok(vehicle.id)
  assert.equal(vehicle.categoryId, 'SEDAN')
  assert.ok(vehicle.lengthMm > 4000)
  assert.ok(vehicle.widthMm > 1500)

  // STEP 3: INTELLIGENT ATOMIC SLOT ALLOCATION
  const allocation = await intelligentAllocationService.allocateSlot({
    organizationId,
    facilityId,
    floorId,
    registrationNumber: plateNumber,
    vehicleCategory: 'SEDAN',
    dimensionsMm: {
      length: vehicle.lengthMm,
      width: vehicle.widthMm,
      height: vehicle.heightMm,
    },
  })

  assert.equal(allocation.success, true, 'Atomic allocation must succeed')
  assert.ok(allocation.slotId)
  assert.ok(allocation.slotCode)
  assert.ok(allocation.sessionId)
  assert.ok(allocation.allocationScore! > 0)

  const sessionId = allocation.sessionId!
  const slotCode = allocation.slotCode!

  // STEP 4: CRYPTOGRAPHIC QR PARKING TICKET GENERATION
  const ticketRes = await secureTicketService.generateTicket({
    organizationId,
    facilityId,
    parkingSessionId: sessionId,
    parkingSlotId: allocation.slotId,
    slotCode,
    registrationNumber: plateNumber,
    vehicleCategory: categoryId,
  })

  const ticket = ticketRes.ticket
  assert.ok(ticket.ticketReference.startsWith('TKT-'))
  assert.ok(ticket.tokenHash)
  assert.equal(ticket.ticketStatus, 'active')

  // STEP 5: INDOOR NAVIGATION ROUTE CALCULATION
  const route = await indoorNavigationService.calculateRoute({
    facilityId: 'fac-main',
    floorId: 'B1',
    originNodeId: 'ENTRY',
    destinationSlotCode: slotCode,
    avoidBlockedEdges: true,
  })

  assert.ok(route, 'Navigation route to bay must be found')
  assert.ok(route.totalDistanceMeters > 0)
  assert.ok(route.pathNodeIds.length >= 2)
  assert.ok(route.steps.length >= 1)

  // STEP 6 & 7: VEHICLE-TO-SLOT IDENTITY VERIFICATION (MATCH)
  const verification = await vehicleVerificationService.verifyVehicleAtSlot({
    facilityId,
    slotCode,
    detectedPlate: plateNumber,
    expectedPlate: plateNumber,
    detectionConfidence: 96.5,
    cameraCode: 'CAM_BAY_' + slotCode,
  })

  assert.equal(verification.isMatch, true, 'ANPR vehicle-to-slot plate must match')
  assert.equal(verification.alertRequired, false)

  // STEP 8: 10-STATE LIFECYCLE TRANSITION TO OCCUPIED_CONFIRMED
  const parkTransition = await sessionStateMachine.transitionSession({
    sessionId,
    targetState: 'OCCUPIED_CONFIRMED',
    source: 'BAY_SENSOR',
    actor: 'SYSTEM',
  })

  assert.equal(parkTransition.success, true)
  assert.equal(parkTransition.newState, 'OCCUPIED_CONFIRMED')

  // STEP 9: PARKING DURATION & FEE CALCULATION
  const entryTime = new Date(Date.now() - 3600000 * 2).toISOString() // 2 hours duration
  const exitTime = new Date().toISOString()

  const fee = await pricingEngineService.calculateFee({
    entryTimeIso: entryTime,
    exitTimeIso: exitTime,
    vehicleCategory: categoryId,
  })

  assert.ok(fee.finalPayableAmount > 0)
  assert.equal(fee.isGracePeriodApplied, false)

  // STEP 10: IDEMPOTENT INVOICE GENERATION
  const invoice = await billingService.generateInvoice({
    organizationId,
    facilityId,
    parkingSessionId: sessionId,
    ticketToken: ticket.ticketReference,
    vehicleRegistration: plateNumber,
    vehicleCategory: categoryId,
    entryTimeIso: entryTime,
    exitTimeIso: exitTime,
  })

  assert.ok(invoice.id)
  assert.ok(invoice.invoiceNumber.startsWith('INV-'))
  assert.equal(invoice.paymentStatus, 'PENDING')
  assert.equal(invoice.totalAmount, fee.finalPayableAmount)

  // STEP 11: EXIT BARRIER ATTEMPT BEFORE PAYMENT (MUST BE HELD)
  const prePaymentExit = await exitValidationService.validateExit({
    facilityId,
    registrationNumber: plateNumber,
  })
  assert.equal(prePaymentExit.canExit, false, 'Unpaid vehicle must be blocked at barrier')
  assert.equal(prePaymentExit.exitBarrierCommand, 'HOLD')
  assert.equal(prePaymentExit.rejectionReason, 'PAYMENT_REQUIRED_BEFORE_EXIT')

  // STEP 12: PAYMENT ORDER CREATION & CRYPTOGRAPHIC CONFIRMATION
  const paymentOrder = await paymentGatewayService.createPaymentOrder(invoice.id, 'UPI')
  assert.equal(paymentOrder.success, true)

  const simProvider = paymentGatewayService.getSimulatedProvider()
  const providerPaymentId = `pay_e2e_${Date.now()}`
  const signature = simProvider.createSignature(paymentOrder.orderId, providerPaymentId)

  const paymentConfirm = await paymentGatewayService.confirmPayment({
    invoiceId: invoice.id,
    providerOrderId: paymentOrder.orderId,
    providerPaymentId,
    providerSignature: signature,
    paymentMethod: 'UPI',
    amount: invoice.totalAmount,
    currency: invoice.currency,
  })

  assert.equal(paymentConfirm.success, true)
  assert.equal(paymentConfirm.status, 'SUCCESS')

  // STEP 13: EXIT VALIDATION AFTER PAYMENT (BARRIER MUST OPEN)
  const postPaymentExit = await exitValidationService.validateExit({
    facilityId,
    registrationNumber: plateNumber,
  })
  assert.equal(postPaymentExit.canExit, true, 'Paid vehicle must clear barrier')
  assert.equal(postPaymentExit.exitBarrierCommand, 'OPEN')
  assert.equal(postPaymentExit.paymentStatus, 'PAID')

  // STEP 14: COMPLETE EXIT, INVALIDATE TICKET & RELEASE PARKING BAY
  const releaseSuccess = await exitValidationService.completeExitAndReleaseSlot(sessionId)
  assert.equal(releaseSuccess, true, 'Bay must be freed and session finalized')

  // Verify ticket invalidation
  const validatedTicket = await secureTicketService.validateTicketByReference(ticket.ticketReference)
  assert.equal(validatedTicket.isValid, false, 'Ticket must no longer be valid after exit')
  assert.equal(validatedTicket.ticketRecord?.ticketStatus, 'completed')
})
