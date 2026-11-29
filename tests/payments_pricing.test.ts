import test from 'node:test'
import assert from 'node:assert/strict'
import { pricingEngineService } from '../src/services/pricing/pricingEngineService.ts'
import { billingService } from '../src/services/billing/billingService.ts'
import { paymentGatewayService } from '../src/services/payments/paymentGatewayService.ts'
import { exitValidationService } from '../src/services/exit/exitValidationService.ts'
import { sessionStateMachine } from '../src/services/allocation/sessionStateMachine.ts'
import { supabase, isSupabaseConfigured } from '../src/services/supabase/supabaseClient.ts'

// ==============================================================================
// 1. DYNAMIC PRICING ENGINE TESTS
// ==============================================================================

test('1. Pricing Engine: Grace Period Detection (12 mins <= 15 mins free)', async () => {
  const entryTime = '2026-11-14T10:00:00Z'
  const exitTime = '2026-11-14T10:12:00Z' // 12 minutes elapsed

  const res = await pricingEngineService.calculateFee({
    entryTimeIso: entryTime,
    exitTimeIso: exitTime,
    vehicleCategory: 'SEDAN',
  })

  assert.equal(res.isGracePeriodApplied, true)
  assert.equal(res.finalPayableAmount, 0)
  assert.equal(res.billableDurationMinutes, 0)
  assert.equal(res.totalDurationMinutes, 12)
})

test('2. Pricing Engine: First-Hour vs Additional-Hour Tariff', async () => {
  // Sedan standard tariff: First hour = ₹50, Additional hours = ₹25/hr
  const entryTime = '2026-11-14T10:00:00Z'
  const exitTime = '2026-11-14T12:30:00Z' // 2.5 hours -> 3 billable hours (1 first + 2 addl)

  const res = await pricingEngineService.calculateFee({
    entryTimeIso: entryTime,
    exitTimeIso: exitTime,
    vehicleCategory: 'SEDAN',
  })

  assert.equal(res.isGracePeriodApplied, false)
  assert.equal(res.baseAmount, 50.0) // First hour
  assert.equal(res.additionalAmount, 50.0) // 2 additional hours @ 25 = 50
  assert.equal(res.totalDurationMinutes, 150)
  assert.equal(res.billableDurationMinutes, 180)
  assert.ok(res.finalPayableAmount >= 100.0)
})

test('3. Pricing Engine: Vehicle Category Differentiation (Two-Wheeler vs SUV)', async () => {
  const entryTime = '2026-11-14T10:00:00Z'
  const exitTime = '2026-11-14T11:00:00Z' // 1 hour

  const twoWheeler = await pricingEngineService.calculateFee({
    entryTimeIso: entryTime,
    exitTimeIso: exitTime,
    vehicleCategory: 'TWO_WHEELER',
  })

  const fullsizeSuv = await pricingEngineService.calculateFee({
    entryTimeIso: entryTime,
    exitTimeIso: exitTime,
    vehicleCategory: 'FULLSIZE_SUV',
  })

  // Two wheeler first hour is ₹20; Fullsize SUV first hour is ₹60
  assert.equal(twoWheeler.baseAmount, 20.0)
  assert.equal(fullsizeSuv.baseAmount, 60.0)
  assert.ok(fullsizeSuv.finalPayableAmount > twoWheeler.finalPayableAmount)
})

test('4. Pricing Engine: Maximum Daily Cap Enforcement (Capped at ₹500)', async () => {
  // Long session: 24 hours of parking
  const entryTime = '2026-11-14T08:00:00Z'
  const exitTime = '2026-11-15T08:00:00Z' // 24 hours

  const res = await pricingEngineService.calculateFee({
    entryTimeIso: entryTime,
    exitTimeIso: exitTime,
    vehicleCategory: 'LARGE_SUV',
  })

  assert.equal(res.isDailyCapApplied, true)
  assert.equal(res.finalPayableAmount, 500.0) // Must not exceed daily cap of ₹500
})

test('5. Pricing Engine: Promotional Discount Application', async () => {
  const entryTime = '2026-11-13T10:00:00Z' // Friday (weekday)
  const exitTime = '2026-11-13T11:00:00Z' // 1 hour = ₹50 for Sedan

  const res = await pricingEngineService.calculateFee({
    entryTimeIso: entryTime,
    exitTimeIso: exitTime,
    vehicleCategory: 'SEDAN',
    promotionalDiscountPercent: 20, // 20% discount
  })

  assert.equal(res.baseAmount, 50.0)
  assert.equal(res.discountAmount, 10.0)
  assert.equal(res.finalPayableAmount, 40.0)
  assert.equal(res.finalPayableAmount, res.baseAmount - res.discountAmount)
})

// ==============================================================================
// 2. INVOICE GENERATION & IDEMPOTENCY TESTS
// ==============================================================================

test('6. Billing Service: Persistent & Idempotent Invoice Generation', async () => {
  const sessionId = 'test-session-' + Date.now()
  const idempotencyKey = `idem-${sessionId}`

  // 1. First generation request
  const inv1 = await billingService.generateInvoice({
    parkingSessionId: sessionId,
    vehicleRegistration: 'TS09EA1234',
    vehicleCategory: 'SEDAN',
    entryTimeIso: '2026-11-14T10:00:00Z',
    exitTimeIso: '2026-11-14T11:45:00Z',
    idempotencyKey,
  })

  assert.ok(inv1.id)
  assert.ok(inv1.invoiceNumber.startsWith('INV-'))
  assert.ok(inv1.totalAmount > 0)
  assert.equal(inv1.paymentStatus, 'PENDING')
  assert.ok(inv1.itemizedBreakdown.length >= 1)

  // 2. Second generation with same idempotency key must return the exact same invoice
  const inv2 = await billingService.generateInvoice({
    parkingSessionId: sessionId,
    vehicleRegistration: 'TS09EA1234',
    vehicleCategory: 'SEDAN',
    entryTimeIso: '2026-11-14T10:00:00Z',
    exitTimeIso: '2026-11-14T11:45:00Z',
    idempotencyKey,
  })

  assert.equal(inv1.id, inv2.id, 'Idempotency must prevent duplicate invoice creation')
  assert.equal(inv1.invoiceNumber, inv2.invoiceNumber)
})

// ==============================================================================
// 3. PAYMENT GATEWAY PROVIDER & CRYPTOGRAPHIC VERIFICATION TESTS
// ==============================================================================

test('7. Payment Gateway: Order Creation & Cryptographic Signature Verification', async () => {
  // Generate invoice
  const invoice = await billingService.generateInvoice({
    vehicleRegistration: 'KA01MJ5678',
    vehicleCategory: 'SEDAN',
    entryTimeIso: '2026-11-14T09:00:00Z',
    exitTimeIso: '2026-11-14T11:00:00Z',
  })

  // 1. Create order
  const order = await paymentGatewayService.createPaymentOrder(invoice.id, 'UPI')
  assert.equal(order.success, true)
  assert.ok(order.orderId)
  assert.equal(order.amount, invoice.totalAmount)

  // 2. Generate valid cryptographic signature using simulated provider
  const simProvider = paymentGatewayService.getSimulatedProvider()
  const paymentId = `pay_${Date.now()}`
  const validSignature = simProvider.createSignature(order.orderId, paymentId)

  // 3. Confirm payment with valid signature
  const confirmResult = await paymentGatewayService.confirmPayment({
    invoiceId: invoice.id,
    providerOrderId: order.orderId,
    providerPaymentId: paymentId,
    providerSignature: validSignature,
    paymentMethod: 'UPI',
    amount: invoice.totalAmount,
    currency: invoice.currency,
  })

  assert.equal(confirmResult.success, true)
  assert.equal(confirmResult.status, 'SUCCESS')
  assert.ok(confirmResult.transactionReference)

  // 4. Verify invoice status is updated to PAID
  const updatedInvoice = await billingService.getInvoice(invoice.id)
  assert.equal(updatedInvoice?.paymentStatus, 'PAID')
})

test('8. Payment Gateway: Signature Tampering & Forgery Rejection', async () => {
  const invoice = await billingService.generateInvoice({
    vehicleRegistration: 'DL04CD9999',
    vehicleCategory: 'HATCHBACK',
    entryTimeIso: '2026-11-14T10:00:00Z',
    exitTimeIso: '2026-11-14T12:00:00Z',
  })

  const order = await paymentGatewayService.createPaymentOrder(invoice.id, 'CARD')

  // Attempt confirmation with forged / tampered signature
  const forgedResult = await paymentGatewayService.confirmPayment({
    invoiceId: invoice.id,
    providerOrderId: order.orderId,
    providerPaymentId: 'pay_tampered_123',
    providerSignature: 'forged_fake_signature_hex_code_1234567890abcdef',
    paymentMethod: 'CARD',
    amount: invoice.totalAmount,
    currency: invoice.currency,
  })

  assert.equal(forgedResult.success, false)
  assert.equal(forgedResult.status, 'FAILED')
  assert.equal(forgedResult.error, 'INVALID_SIGNATURE_TAMPERING_DETECTED')
})

test('9. Payment Gateway: Amount Mismatch & Underpayment Rejection', async () => {
  const invoice = await billingService.generateInvoice({
    vehicleRegistration: 'MH12AB1111',
    vehicleCategory: 'SEDAN',
    entryTimeIso: '2026-11-14T08:00:00Z',
    exitTimeIso: '2026-11-14T10:00:00Z',
  })

  const order = await paymentGatewayService.createPaymentOrder(invoice.id, 'UPI')
  const simProvider = paymentGatewayService.getSimulatedProvider()
  const paymentId = `pay_${Date.now()}`
  const signature = simProvider.createSignature(order.orderId, paymentId)

  // Attempt to pay only 10% of the invoice amount
  const underpaidAmount = Math.round(invoice.totalAmount * 0.1 * 100) / 100

  const mismatchResult = await paymentGatewayService.confirmPayment({
    invoiceId: invoice.id,
    providerOrderId: order.orderId,
    providerPaymentId: paymentId,
    providerSignature: signature,
    paymentMethod: 'UPI',
    amount: underpaidAmount, // Mismatched amount
    currency: invoice.currency,
  })

  assert.equal(mismatchResult.success, false)
  assert.equal(mismatchResult.error?.includes('AMOUNT_MISMATCH'), true)
})

test('10. Payment Gateway: Operator Cash Payment Recording', async () => {
  const invoice = await billingService.generateInvoice({
    vehicleRegistration: 'TS07XY7777',
    vehicleCategory: 'MUV',
    entryTimeIso: '2026-11-14T11:00:00Z',
    exitTimeIso: '2026-11-14T12:30:00Z',
  })

  const cashRes = await paymentGatewayService.recordCashPayment(invoice.id, 'BOOTH_OPERATOR_RAMESH')
  assert.equal(cashRes.success, true)
  assert.equal(cashRes.status, 'SUCCESS')
  assert.ok(cashRes.transactionReference?.startsWith('CASH-'))

  const updatedInv = await billingService.getInvoice(invoice.id)
  assert.equal(updatedInv?.paymentStatus, 'PAID')
})

// ==============================================================================
// 4. REFUNDS & FINANCIAL ADJUSTMENTS TESTS
// ==============================================================================

test('11. Refund Engine: Full and Partial Refund Processing', async () => {
  const invoice = await billingService.generateInvoice({
    vehicleRegistration: 'KA05NB8888',
    vehicleCategory: 'SEDAN',
    entryTimeIso: '2026-11-14T09:00:00Z',
    exitTimeIso: '2026-11-14T11:00:00Z',
  })

  // Settle invoice via cash
  await paymentGatewayService.recordCashPayment(invoice.id, 'OPERATOR_01')

  // 1. Partial refund (e.g. ₹20 goodwill waiver)
  const partialAmount = 20.0
  const partialRes = await paymentGatewayService.processRefund({
    paymentTransactionId: 'tx-sim-01',
    invoiceId: invoice.id,
    amount: partialAmount,
    reason: 'Customer Disputed Overcharge',
    authorizedBy: 'DUTY_MANAGER',
  })

  assert.equal(partialRes.success, true)
  assert.ok(partialRes.refundReference?.startsWith('REF-'))

  const partialInv = await billingService.getInvoice(invoice.id)
  assert.equal(partialInv?.paymentStatus, 'PARTIALLY_REFUNDED')

  // 2. Excess refund (> invoice amount) must be rejected
  const excessRes = await paymentGatewayService.processRefund({
    paymentTransactionId: 'tx-sim-01',
    invoiceId: invoice.id,
    amount: invoice.totalAmount + 500, // Invalid excess
    reason: 'Invalid Test',
    authorizedBy: 'DUTY_MANAGER',
  })

  assert.equal(excessRes.success, false)
  assert.equal(excessRes.error?.includes('INVALID_REFUND_AMOUNT'), true)
})

// ==============================================================================
// 5. EXIT GATE VALIDATION & SLOT RELEASE INTEGRATION TESTS
// ==============================================================================

test('12. Exit Validation: Unpaid Vehicle Blocked at Barrier', async () => {
  // Seed active session in state machine
  sessionStateMachine.setSession({
    id: '00000000-0000-0000-0000-000000000999',
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000002',
    vehicleId: '00000000-0000-0000-0000-000000000001',
    slotId: '00000000-0000-0000-0000-000000000010',
    slotCode: 'B1-E01',
    currentState: 'OCCUPIED_CONFIRMED',
    entryTime: new Date(Date.now() - 3600000 * 2).toISOString(),
    ticketToken: 'TKT-TEST-999',
    metadata: { registrationNumber: 'UNPAID-001', categoryId: 'SEDAN' },
  })

  // Validate exit before paying invoice
  const validation = await exitValidationService.validateExit({
    facilityId: 'fac-main',
    registrationNumber: 'UNPAID-001',
  })

  assert.equal(validation.canExit, false, 'Unpaid vehicle must be blocked from exiting')
  assert.equal(validation.exitBarrierCommand, 'HOLD')
  assert.equal(validation.rejectionReason, 'PAYMENT_REQUIRED_BEFORE_EXIT')
  assert.ok(validation.amountDue > 0)
})

test('13. Exit Validation: Supervisor Manual Override with Reason', async () => {
  // Supervisor override without reason must be rejected
  const rejectOverride = await exitValidationService.validateExit({
    facilityId: 'fac-main',
    registrationNumber: 'UNPAID-001',
    operatorOverride: true,
    // overrideReason omitted intentionally
  })
  assert.equal(rejectOverride.canExit, false)
  assert.equal(rejectOverride.rejectionReason, 'OVERRIDE_REQUIRES_MANDATORY_REASON')

  // Supervisor override with mandatory reason must be allowed
  const validOverride = await exitValidationService.validateExit({
    facilityId: 'fac-main',
    registrationNumber: 'UNPAID-001',
    operatorOverride: true,
    overrideReason: 'Mall VIP Guest Exemption authorized by GM',
    operatorId: 'MANAGER_KUMAR',
  })

  assert.equal(validOverride.canExit, true)
  assert.equal(validOverride.exitBarrierCommand, 'OPEN')
  assert.equal(validOverride.paymentStatus, 'OVERRIDDEN')
})

test('14. Exit Validation: Paid Vehicle Clears Barrier & Releases Bay', async () => {
  // Locate or generate invoice and mark as PAID
  const invoice = await billingService.getInvoiceBySession('00000000-0000-0000-0000-000000000999')
  assert.ok(invoice, 'Invoice for test session must exist')
  await billingService.updateInvoiceStatus(invoice!.id, 'PAID')

  // Validate exit now that invoice is PAID
  const paidExit = await exitValidationService.validateExit({
    facilityId: 'fac-main',
    registrationNumber: 'UNPAID-001',
  })

  assert.equal(paidExit.canExit, true, 'Paid vehicle must be granted exit clearance')
  assert.equal(paidExit.exitBarrierCommand, 'OPEN')
  assert.equal(paidExit.paymentStatus, 'PAID')

  // Complete exit and release slot
  const released = await exitValidationService.completeExitAndReleaseSlot(paidExit.sessionId)
  assert.equal(released, true)
})

// ==============================================================================
// 6. SUPABASE DATABASE VERIFICATION
// ==============================================================================

test('15. Supabase Database: Pricing Plans & Invoices Tables Verification', async () => {
  if (isSupabaseConfigured()) {
    // 1. Verify pricing_plans table
    const { data: plans, error: planErr } = await supabase
      .from('pricing_plans')
      .select('id, plan_code, plan_name, max_daily_cap, grace_period_minutes')
      .limit(5)

    assert.equal(planErr, null, 'Querying pricing_plans should succeed')
    assert.ok(plans && plans.length >= 1, 'Default pricing plan should exist in Supabase')
    assert.equal(plans[0].plan_code, 'PLAN_STD_MALL_2026')

    // 2. Verify pricing_rules table
    const { data: rules, error: ruleErr } = await supabase
      .from('pricing_rules')
      .select('vehicle_category, first_hour_rate, additional_hour_rate')
      .limit(12)

    assert.equal(ruleErr, null, 'Querying pricing_rules should succeed')
    assert.ok(rules && rules.length >= 1)

    // 3. Verify invoices table
    const { data: invs, error: invErr } = await supabase
      .from('invoices')
      .select('id, invoice_number, total_amount, payment_status')
      .limit(5)

    assert.equal(invErr, null, 'Querying invoices should succeed')
    assert.ok(Array.isArray(invs))
  } else {
    console.log('Skipping Supabase live DB test (mock mode)')
  }
})
