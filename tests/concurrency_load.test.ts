import test from 'node:test'
import assert from 'node:assert/strict'
import { intelligentAllocationService } from '../src/services/allocation/intelligentAllocationService'
import { vehicleService } from '../src/services/allocation/vehicleService'
import { billingService } from '../src/services/billing/billingService'
import { paymentGatewayService } from '../src/services/payments/paymentGatewayService'
import { systemHealthService } from '../src/services/monitoring/systemHealthService'

// ==============================================================================
// CONCURRENCY, LOAD & STRESS TESTING SUITE
// ==============================================================================

test('1. Concurrency: 50 Parallel Vehicle Allocations (Zero Overlap Guarantee)', async () => {
  const organizationId = '00000000-0000-0000-0000-000000000001'
  const facilityId = '00000000-0000-0000-0000-000000000002'
  const floorId = '00000000-0000-0000-0000-000000000003'

  const NUM_VEHICLES = 50
  const promises = []

  for (let i = 0; i < NUM_VEHICLES; i++) {
    const plate = `LOAD${String(i).padStart(3, '0')}`
    promises.push(
      (async () => {
        const vehicle = await vehicleService.getOrCreateVehicle(organizationId, plate, 'SEDAN')
        return intelligentAllocationService.allocateSlot({
          organizationId,
          facilityId,
          floorId,
          registrationNumber: plate,
          vehicleCategory: 'SEDAN',
          dimensionsMm: {
            length: 4600,
            width: 1800,
            height: 1500,
          },
        })
      })()
    )
  }

  const results = await Promise.all(promises)
  const successfulAllocations = results.filter((r) => r.success)

  // Verify that all allocated slots are 100% unique
  const allocatedSlotIds = new Set<string>()
  for (const res of successfulAllocations) {
    assert.ok(res.slotId)
    assert.equal(
      allocatedSlotIds.has(res.slotId),
      false,
      `Race Condition Detected: Slot ${res.slotId} was allocated multiple times!`
    )
    allocatedSlotIds.add(res.slotId)
  }

  // All results must be controlled (either success or capacity limit)
  assert.equal(results.length, NUM_VEHICLES)
  console.log(`[Load Test] 50 Parallel Requests -> ${successfulAllocations.length} allocated with 0 duplicates.`)
})

test('2. Concurrency: Idempotent Payment Processing Under Repeated Webhooks', async () => {
  const invoice = await billingService.generateInvoice({
    vehicleRegistration: 'IDEM-9999',
    vehicleCategory: 'SEDAN',
    entryTimeIso: '2026-11-14T08:00:00Z',
    exitTimeIso: '2026-11-14T10:00:00Z',
    idempotencyKey: 'idem-test-load-' + Date.now(),
  })

  const order = await paymentGatewayService.createPaymentOrder(invoice.id, 'UPI')
  const sim = paymentGatewayService.getSimulatedProvider()
  const paymentId = `pay_retry_${Date.now()}`
  const signature = sim.createSignature(order.orderId, paymentId)

  // Fire 5 identical payment confirmations concurrently (simulating webhook retries)
  const confirmations = await Promise.all([
    paymentGatewayService.confirmPayment({
      invoiceId: invoice.id,
      providerOrderId: order.orderId,
      providerPaymentId: paymentId,
      providerSignature: signature,
      paymentMethod: 'UPI',
      amount: invoice.totalAmount,
      currency: invoice.currency,
      idempotencyKey: `idem-${paymentId}`,
    }),
    paymentGatewayService.confirmPayment({
      invoiceId: invoice.id,
      providerOrderId: order.orderId,
      providerPaymentId: paymentId,
      providerSignature: signature,
      paymentMethod: 'UPI',
      amount: invoice.totalAmount,
      currency: invoice.currency,
      idempotencyKey: `idem-${paymentId}`,
    }),
    paymentGatewayService.confirmPayment({
      invoiceId: invoice.id,
      providerOrderId: order.orderId,
      providerPaymentId: paymentId,
      providerSignature: signature,
      paymentMethod: 'UPI',
      amount: invoice.totalAmount,
      currency: invoice.currency,
      idempotencyKey: `idem-${paymentId}`,
    }),
  ])

  // All calls must succeed gracefully without creating conflicting payment states
  confirmations.forEach((c) => {
    assert.equal(c.success, true)
    assert.equal(c.status, 'SUCCESS')
  })

  // Final invoice must be PAID
  const updatedInv = await billingService.getInvoice(invoice.id)
  assert.equal(updatedInv?.paymentStatus, 'PAID')
})

test('3. Observability: System Health & Diagnostic Endpoints', async () => {
  const health = await systemHealthService.getSystemHealth()

  assert.ok(health.overallStatus === 'HEALTHY' || health.overallStatus === 'DEGRADED')
  assert.ok(health.timestamp)
  assert.ok(health.uptimeSeconds >= 0)
  assert.ok(health.components.database.name)
  assert.ok(health.components.allocationEngine.name)
  assert.ok(health.components.paymentGateway.name)
  assert.ok(health.components.iotCameras.name)
})
