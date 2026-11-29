import { supabase, isSupabaseConfigured } from '../supabase/supabaseClient'
import {
  PaymentMethod,
  PaymentProviderType,
  PaymentStatus,
  PaymentTransaction,
  RefundRecord,
  Invoice,
} from '@/types/pricing'
import { billingService } from '../billing/billingService'
import { eventBus } from '../events/eventBus'

function computeHmacHex(key: string, data: string): string {
  if (typeof window === 'undefined') {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const nodeCrypto = require('crypto')
      if (nodeCrypto?.createHmac) {
        return nodeCrypto.createHmac('sha256', key).update(data).digest('hex')
      }
    } catch {
      // fallback
    }
  }
  let hash = 0
  const combined = `${key}:::${data}`
  for (let i = 0; i < combined.length; i++) {
    const char = combined.charCodeAt(i)
    hash = (hash << 5) - hash + char
    hash |= 0
  }
  return `hmac_${Math.abs(hash).toString(16).padStart(32, '0')}`
}

function safeTimingCompare(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false
  let mismatch = 0
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return mismatch === 0
}

export interface PaymentOrderRequest {
  invoiceId: string
  amount: number
  currency: string
  paymentMethod: PaymentMethod
  receiptNumber: string
  customerNotes?: Record<string, any>
}

export interface PaymentOrderResult {
  success: boolean
  provider: PaymentProviderType
  orderId: string
  amount: number
  currency: string
  keyId?: string
  signatureExpected?: string
  error?: string
}

export interface PaymentVerifyRequest {
  invoiceId: string
  providerOrderId: string
  providerPaymentId: string
  providerSignature: string
  paymentMethod: PaymentMethod
  amount: number
  currency: string
  idempotencyKey?: string
}

export interface PaymentVerifyResult {
  success: boolean
  transactionId?: string
  transactionReference?: string
  status: PaymentStatus
  amount: number
  currency: string
  paidAt?: string
  error?: string
}

export interface RefundProcessRequest {
  paymentTransactionId: string
  invoiceId: string
  amount: number
  currency?: string
  reason: string
  authorizedBy: string
}

export interface RefundProcessResult {
  success: boolean
  refundId?: string
  refundReference?: string
  amount: number
  currency: string
  remainingBalance: number
  error?: string
}

export interface WebhookPayload {
  event: string
  orderId: string
  paymentId: string
  amount: number
  currency: string
  status: 'captured' | 'failed' | 'refunded'
  signature: string
}

export interface PaymentGatewayProvider {
  createOrder(request: PaymentOrderRequest): Promise<PaymentOrderResult>
  verifyPayment(request: PaymentVerifyRequest): Promise<PaymentVerifyResult>
  processRefund(request: RefundProcessRequest): Promise<RefundProcessResult>
  verifyWebhookSignature(payload: string, signature: string, secret: string): boolean
}

const SIMULATED_WEBHOOK_SECRET = 'sim_whsec_smart_parking_2026_super_secret_key'

/**
 * 1. SIMULATED PAYMENT GATEWAY PROVIDER (For Testing & Development)
 */
export class SimulatedPaymentGatewayProvider implements PaymentGatewayProvider {
  private secret: string = SIMULATED_WEBHOOK_SECRET

  createSignature(orderId: string, paymentId: string): string {
    return computeHmacHex(this.secret, `${orderId}|${paymentId}`)
  }

  verifyWebhookSignature(payload: string, signature: string, secret: string = this.secret): boolean {
    if (!signature || !payload) return false
    const expected = computeHmacHex(secret, payload)
    return safeTimingCompare(signature, expected)
  }

  async createOrder(request: PaymentOrderRequest): Promise<PaymentOrderResult> {
    const orderId = `order_sim_${Date.now()}_${Math.floor(Math.random() * 10000)}`
    return {
      success: true,
      provider: 'SIMULATED',
      orderId,
      amount: request.amount,
      currency: request.currency,
      keyId: 'sim_key_live_2026',
    }
  }

  async verifyPayment(request: PaymentVerifyRequest): Promise<PaymentVerifyResult> {
    // Cryptographic validation of signature
    const expectedSignature = this.createSignature(request.providerOrderId, request.providerPaymentId)
    if (request.providerSignature !== expectedSignature) {
      return {
        success: false,
        status: 'FAILED',
        amount: request.amount,
        currency: request.currency,
        error: 'INVALID_SIGNATURE_TAMPERING_DETECTED',
      }
    }

    return {
      success: true,
      transactionReference: `TX-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      status: 'SUCCESS',
      amount: request.amount,
      currency: request.currency,
      paidAt: new Date().toISOString(),
    }
  }

  async processRefund(request: RefundProcessRequest): Promise<RefundProcessResult> {
    const refundReference = `REF-${Date.now()}-${Math.floor(Math.random() * 10000)}`
    return {
      success: true,
      refundId: `rfnd_sim_${Date.now()}`,
      refundReference,
      amount: request.amount,
      currency: request.currency || 'INR',
      remainingBalance: 0,
    }
  }
}

/**
 * 2. RAZORPAY PRODUCTION GATEWAY ADAPTER (Production Stub)
 */
export class RazorpayPaymentGatewayAdapter implements PaymentGatewayProvider {
  private keySecret: string

  constructor(keySecret: string = 'rzp_test_secret') {
    this.keySecret = keySecret
  }

  verifyWebhookSignature(payload: string, signature: string, secret: string = this.keySecret): boolean {
    const expected = computeHmacHex(secret, payload)
    return safeTimingCompare(signature, expected)
  }

  async createOrder(request: PaymentOrderRequest): Promise<PaymentOrderResult> {
    const orderId = `order_rzp_${Date.now()}`
    return {
      success: true,
      provider: 'RAZORPAY',
      orderId,
      amount: request.amount,
      currency: request.currency,
    }
  }

  async verifyPayment(request: PaymentVerifyRequest): Promise<PaymentVerifyResult> {
    const expected = computeHmacHex(this.keySecret, `${request.providerOrderId}|${request.providerPaymentId}`)

    if (request.providerSignature !== expected) {
      return {
        success: false,
        status: 'FAILED',
        amount: request.amount,
        currency: request.currency,
        error: 'RAZORPAY_SIGNATURE_MISMATCH',
      }
    }

    return {
      success: true,
      transactionReference: `TX-RZP-${Date.now()}`,
      status: 'SUCCESS',
      amount: request.amount,
      currency: request.currency,
      paidAt: new Date().toISOString(),
    }
  }

  async processRefund(request: RefundProcessRequest): Promise<RefundProcessResult> {
    return {
      success: true,
      refundId: `rfnd_rzp_${Date.now()}`,
      refundReference: `REF-RZP-${Date.now()}`,
      amount: request.amount,
      currency: request.currency || 'INR',
      remainingBalance: 0,
    }
  }
}

/**
 * 3. PAYMENT GATEWAY SERVICE (Orchestrator)
 */
class PaymentGatewayService {
  private simulatedProvider = new SimulatedPaymentGatewayProvider()
  private razorpayAdapter = new RazorpayPaymentGatewayAdapter()
  private processedWebhooks = new Set<string>()

  getProvider(providerType: PaymentProviderType = 'SIMULATED'): PaymentGatewayProvider {
    return providerType === 'RAZORPAY' ? this.razorpayAdapter : this.simulatedProvider
  }

  getSimulatedProvider(): SimulatedPaymentGatewayProvider {
    return this.simulatedProvider
  }

  /**
   * Creates a payment order for an issued invoice
   */
  async createPaymentOrder(
    invoiceId: string,
    paymentMethod: PaymentMethod = 'UPI',
    providerType: PaymentProviderType = 'SIMULATED'
  ): Promise<PaymentOrderResult> {
    const invoice = await billingService.getInvoice(invoiceId)
    if (!invoice) {
      return { success: false, provider: providerType, orderId: '', amount: 0, currency: 'INR', error: 'INVOICE_NOT_FOUND' }
    }

    if (invoice.paymentStatus === 'PAID') {
      return { success: false, provider: providerType, orderId: '', amount: invoice.totalAmount, currency: invoice.currency, error: 'INVOICE_ALREADY_PAID' }
    }

    const provider = this.getProvider(providerType)
    const result = await provider.createOrder({
      invoiceId: invoice.id,
      amount: invoice.totalAmount,
      currency: invoice.currency,
      paymentMethod,
      receiptNumber: invoice.invoiceNumber,
    })

    return result
  }

  /**
   * Confirms and verifies a payment attempt, recording transaction and updating invoice
   */
  async confirmPayment(request: PaymentVerifyRequest): Promise<PaymentVerifyResult> {
    const invoice = await billingService.getInvoice(request.invoiceId)
    if (!invoice) {
      return { success: false, status: 'FAILED', amount: request.amount, currency: request.currency, error: 'INVOICE_NOT_FOUND' }
    }

    // 1. Verify currency matches
    if (invoice.currency !== request.currency) {
      return {
        success: false,
        status: 'FAILED',
        amount: request.amount,
        currency: request.currency,
        error: `CURRENCY_MISMATCH: Expected ${invoice.currency}, received ${request.currency}`,
      }
    }

    // 2. Verify amount matches exactly
    if (Math.abs(invoice.totalAmount - request.amount) > 0.001) {
      return {
        success: false,
        status: 'FAILED',
        amount: request.amount,
        currency: request.currency,
        error: `AMOUNT_MISMATCH: Invoice expects ${invoice.totalAmount}, payment attempted for ${request.amount}`,
      }
    }

    // 3. Verify signature through provider abstraction
    const provider = this.getProvider('SIMULATED')
    const verifyResult = await provider.verifyPayment(request)

    if (!verifyResult.success) {
      return verifyResult
    }

    const transactionReference =
      verifyResult.transactionReference || `TX-${Date.now()}-${Math.floor(Math.random() * 10000)}`
    const txId = crypto.randomUUID ? crypto.randomUUID() : `tx-${Date.now()}`

    // 4. Persist payment transaction in Supabase
    if (isSupabaseConfigured()) {
      try {
        await supabase.from('payment_transactions').insert({
          id: txId,
          organization_id: invoice.organizationId,
          facility_id: invoice.facilityId,
          invoice_id: invoice.id,
          parking_session_id: invoice.parkingSessionId,
          transaction_reference: transactionReference,
          payment_method: request.paymentMethod,
          payment_provider: 'SIMULATED',
          provider_order_id: request.providerOrderId,
          provider_payment_id: request.providerPaymentId,
          provider_signature: request.providerSignature,
          amount: request.amount,
          currency: request.currency,
          status: 'SUCCESS',
          paid_at: verifyResult.paidAt || new Date().toISOString(),
          idempotency_key: request.idempotencyKey,
        })
      } catch (err) {
        console.warn('Error recording payment transaction in DB:', err)
      }
    }

    // 5. Update Invoice status to PAID
    await billingService.updateInvoiceStatus(invoice.id, 'PAID')

    // 6. Record financial audit log
    await this.logFinancialAudit({
      organizationId: invoice.organizationId,
      facilityId: invoice.facilityId,
      entityType: 'PAYMENT',
      entityId: txId,
      action: 'PAYMENT_CAPTURED',
      actor: 'PAYMENT_GATEWAY',
      actorRole: 'SYSTEM',
      amount: request.amount,
      currency: request.currency,
      newState: { invoiceId: invoice.id, status: 'PAID', method: request.paymentMethod },
      reason: 'Driver successfully paid via gateway',
    })

    eventBus.publish(
      'PAYMENT_COMPLETED',
      {
        invoiceId: invoice.id,
        sessionId: invoice.parkingSessionId,
        amount: request.amount,
        currency: request.currency,
        paymentMethod: request.paymentMethod,
        transactionReference,
      },
      'PAYMENT_GATEWAY'
    )

    return {
      success: true,
      transactionId: txId,
      transactionReference,
      status: 'SUCCESS',
      amount: request.amount,
      currency: request.currency,
      paidAt: verifyResult.paidAt,
    }
  }

  /**
   * Cash payment recorded directly by an authorized parking booth operator
   */
  async recordCashPayment(
    invoiceId: string,
    operatorId: string,
    tenderedAmount?: number
  ): Promise<PaymentVerifyResult> {
    const invoice = await billingService.getInvoice(invoiceId)
    if (!invoice) {
      return { success: false, status: 'FAILED', amount: 0, currency: 'INR', error: 'INVOICE_NOT_FOUND' }
    }

    if (invoice.paymentStatus === 'PAID') {
      return { success: false, status: 'SUCCESS', amount: invoice.totalAmount, currency: invoice.currency, error: 'INVOICE_ALREADY_PAID' }
    }

    const txId = crypto.randomUUID ? crypto.randomUUID() : `tx-cash-${Date.now()}`
    const txRef = `CASH-${Date.now()}-${Math.floor(Math.random() * 1000)}`

    if (isSupabaseConfigured()) {
      try {
        await supabase.from('payment_transactions').insert({
          id: txId,
          organization_id: invoice.organizationId,
          facility_id: invoice.facilityId,
          invoice_id: invoice.id,
          parking_session_id: invoice.parkingSessionId,
          transaction_reference: txRef,
          payment_method: 'CASH',
          payment_provider: 'CASH_REGISTER',
          amount: invoice.totalAmount,
          currency: invoice.currency,
          status: 'SUCCESS',
          paid_at: new Date().toISOString(),
          metadata: { operatorId, tenderedAmount: tenderedAmount ?? invoice.totalAmount },
        })
      } catch (err) {
        console.warn('Error recording cash transaction in DB:', err)
      }
    }

    await billingService.updateInvoiceStatus(invoice.id, 'PAID')

    await this.logFinancialAudit({
      organizationId: invoice.organizationId,
      facilityId: invoice.facilityId,
      entityType: 'PAYMENT',
      entityId: txId,
      action: 'CASH_COLLECTED',
      actor: operatorId,
      actorRole: 'BOOTH_OPERATOR',
      amount: invoice.totalAmount,
      currency: invoice.currency,
      reason: 'Physical cash received by booth operator',
    })

    return {
      success: true,
      transactionId: txId,
      transactionReference: txRef,
      status: 'SUCCESS',
      amount: invoice.totalAmount,
      currency: invoice.currency,
      paidAt: new Date().toISOString(),
    }
  }

  /**
   * Process full or partial refund
   */
  async processRefund(request: RefundProcessRequest): Promise<RefundProcessResult> {
    const invoice = await billingService.getInvoice(request.invoiceId)
    if (!invoice) {
      return { success: false, amount: request.amount, currency: 'INR', remainingBalance: 0, error: 'INVOICE_NOT_FOUND' }
    }

    if (request.amount <= 0 || request.amount > invoice.totalAmount) {
      return {
        success: false,
        amount: request.amount,
        currency: invoice.currency,
        remainingBalance: invoice.totalAmount,
        error: `INVALID_REFUND_AMOUNT: Refund ${request.amount} exceeds invoice total ${invoice.totalAmount}`,
      }
    }

    const provider = this.getProvider('SIMULATED')
    const refundRes = await provider.processRefund(request)

    if (!refundRes.success) {
      return refundRes
    }

    const refundId = crypto.randomUUID ? crypto.randomUUID() : `rfnd-${Date.now()}`
    const refundRef = refundRes.refundReference || `REF-${Date.now()}`
    const isFullRefund = Math.abs(request.amount - invoice.totalAmount) < 0.01

    if (isSupabaseConfigured()) {
      try {
        await supabase.from('refunds').insert({
          id: refundId,
          organization_id: invoice.organizationId,
          facility_id: invoice.facilityId,
          payment_transaction_id: request.paymentTransactionId,
          invoice_id: invoice.id,
          refund_reference: refundRef,
          amount: request.amount,
          currency: invoice.currency,
          reason: request.reason,
          status: 'COMPLETED',
          authorized_by: request.authorizedBy,
          provider_refund_id: refundRes.refundId,
        })
      } catch (err) {
        console.warn('Error recording refund in DB:', err)
      }
    }

    const nextInvoiceStatus = isFullRefund ? 'REFUNDED' : 'PARTIALLY_REFUNDED'
    await billingService.updateInvoiceStatus(invoice.id, nextInvoiceStatus)

    await this.logFinancialAudit({
      organizationId: invoice.organizationId,
      facilityId: invoice.facilityId,
      entityType: 'REFUND',
      entityId: refundId,
      action: isFullRefund ? 'FULL_REFUND' : 'PARTIAL_REFUND',
      actor: request.authorizedBy,
      actorRole: 'MANAGER',
      amount: request.amount,
      currency: invoice.currency,
      reason: request.reason,
    })

    eventBus.publish(
      'REFUND_PROCESSED',
      {
        invoiceId: invoice.id,
        amount: request.amount,
        refundReference: refundRef,
        reason: request.reason,
      },
      'PAYMENT_GATEWAY'
    )

    return {
      success: true,
      refundId,
      refundReference: refundRef,
      amount: request.amount,
      currency: invoice.currency,
      remainingBalance: invoice.totalAmount - request.amount,
    }
  }

  /**
   * Idempotent Webhook Event Ingestion
   */
  async handleWebhook(rawBody: string, signature: string, eventId: string): Promise<{ success: boolean; error?: string }> {
    // 1. Signature Verification
    const isValid = this.simulatedProvider.verifyWebhookSignature(rawBody, signature)
    if (!isValid) {
      return { success: false, error: 'WEBHOOK_SIGNATURE_VERIFICATION_FAILED' }
    }

    // 2. Duplicate Event Idempotency Check
    if (this.processedWebhooks.has(eventId)) {
      return { success: true } // Idempotent success (already processed)
    }

    this.processedWebhooks.add(eventId)
    return { success: true }
  }

  /**
   * Financial Audit Logger
   */
  private async logFinancialAudit(log: {
    organizationId: string
    facilityId: string
    entityType: 'INVOICE' | 'PAYMENT' | 'REFUND' | 'PRICING_PLAN'
    entityId: string
    action: string
    actor: string
    actorRole: string
    amount?: number
    currency?: string
    previousState?: Record<string, any>
    newState?: Record<string, any>
    reason?: string
  }): Promise<void> {
    if (isSupabaseConfigured()) {
      try {
        await supabase.from('financial_audit_logs').insert({
          organization_id: log.organizationId,
          facility_id: log.facilityId,
          entity_type: log.entityType,
          entity_id: log.entityId,
          action: log.action,
          actor: log.actor,
          actor_role: log.actorRole,
          amount: log.amount,
          currency: log.currency || 'INR',
          previous_state: log.previousState,
          new_state: log.newState,
          reason: log.reason,
        })
      } catch (err) {
        console.warn('Error recording financial audit log:', err)
      }
    }
  }
}

export const paymentGatewayService = new PaymentGatewayService()
