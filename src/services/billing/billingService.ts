import { supabase, isSupabaseConfigured } from '../supabase/supabaseClient'
import { Invoice, InvoiceStatus, PricingCalculationResult } from '@/types/pricing'
import { VehicleCategory } from '@/types/vehicle'
import { pricingEngineService } from '../pricing/pricingEngineService'
import { eventBus } from '../events/eventBus'

export interface GenerateInvoiceRequest {
  organizationId?: string
  facilityId?: string
  parkingSessionId?: string
  ticketId?: string
  ticketToken?: string
  vehicleRegistration?: string
  vehicleCategory?: VehicleCategory
  entryTimeIso: string
  exitTimeIso?: string
  pricingPlanId?: string
  promotionalDiscountPercent?: number
  isLostTicket?: boolean
  idempotencyKey?: string
}

class BillingService {
  private static idempotencyCache = new Map<string, Invoice>()
  private static inMemoryInvoices = new Map<string, Invoice>()

  /**
   * Generates a unique, formatted invoice number: INV-YYYYMMDD-XXXX
   */
  generateInvoiceNumber(): string {
    const now = new Date()
    const yyyy = now.getUTCFullYear()
    const mm = String(now.getUTCMonth() + 1).padStart(2, '0')
    const dd = String(now.getUTCDate()).padStart(2, '0')
    const randomHex = Math.floor(Math.random() * 0xfffff)
      .toString(16)
      .toUpperCase()
      .padStart(5, '0')
    return `INV-${yyyy}${mm}${dd}-${randomHex}`
  }

  /**
   * Generates or retrieves an existing idempotent invoice for a parking session
   */
  async generateInvoice(request: GenerateInvoiceRequest): Promise<Invoice> {
    const exitTimeIso = request.exitTimeIso || new Date().toISOString()
    const category = request.vehicleCategory || 'SEDAN'
    const idempotencyKey =
      request.idempotencyKey ||
      (request.parkingSessionId ? `inv-session-${request.parkingSessionId}` : undefined)

    // 1. Check in-memory idempotency cache
    if (idempotencyKey && BillingService.idempotencyCache.has(idempotencyKey)) {
      return BillingService.idempotencyCache.get(idempotencyKey)!
    }

    // 2. Check Supabase idempotency
    if (isSupabaseConfigured() && idempotencyKey) {
      try {
        const { data: existing } = await supabase
          .from('invoices')
          .select('*')
          .eq('idempotency_key', idempotencyKey)
          .maybeSingle()

        if (existing) {
          const inv = this.mapDbRowToInvoice(existing)
          BillingService.idempotencyCache.set(idempotencyKey, inv)
          return inv
        }
      } catch (err) {
        console.warn('Error checking existing invoice by idempotency key:', err)
      }
    }

    // 2. Calculate parking charges using pricing engine
    const feeResult = await pricingEngineService.calculateFee({
      entryTimeIso: request.entryTimeIso,
      exitTimeIso,
      vehicleCategory: category,
      facilityId: request.facilityId,
      planId: request.pricingPlanId,
      promotionalDiscountPercent: request.promotionalDiscountPercent,
      isLostTicket: request.isLostTicket,
    })

    const invoiceNumber = this.generateInvoiceNumber()
    const orgId = request.organizationId || '00000000-0000-0000-0000-000000000001'
    const facId = request.facilityId || '00000000-0000-0000-0000-000000000002'

    // Determine initial payment status: 0 amount (e.g. grace period) is marked EXEMPT/PAID immediately
    const initialStatus: InvoiceStatus = feeResult.finalPayableAmount === 0 ? 'EXEMPT' : 'PENDING'

    const invoice: Invoice = {
      id: crypto.randomUUID ? crypto.randomUUID() : `inv-${Date.now()}`,
      organizationId: orgId,
      facilityId: facId,
      parkingSessionId: request.parkingSessionId,
      ticketId: request.ticketId,
      invoiceNumber,
      vehicleRegistration: request.vehicleRegistration,
      vehicleCategory: category,
      entryTime: request.entryTimeIso,
      exitTime: exitTimeIso,
      totalDurationMinutes: feeResult.totalDurationMinutes,
      billableDurationMinutes: feeResult.billableDurationMinutes,
      gracePeriodMinutes: feeResult.gracePeriodMinutes,
      pricingPlanId: feeResult.planId,
      pricingPlanCode: feeResult.planCode,
      baseAmount: feeResult.baseAmount,
      additionalAmount: feeResult.additionalAmount,
      discountAmount: feeResult.discountAmount,
      taxAmount: feeResult.taxAmount,
      totalAmount: feeResult.finalPayableAmount,
      currency: feeResult.currency,
      paymentStatus: initialStatus,
      itemizedBreakdown: feeResult.breakdown,
      idempotencyKey,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }

    // 3. Persist invoice to Supabase
    const isUuid = (val?: string) =>
      val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val)
    const sessionId = isUuid(request.parkingSessionId) ? request.parkingSessionId : null
    const ticketId = isUuid(request.ticketId) ? request.ticketId : null
    const planId = isUuid(invoice.pricingPlanId) ? invoice.pricingPlanId : null

    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('invoices')
          .insert({
            id: invoice.id,
            organization_id: orgId,
            facility_id: facId,
            parking_session_id: sessionId,
            ticket_id: ticketId,
            invoice_number: invoiceNumber,
            vehicle_registration: request.vehicleRegistration,
            vehicle_category: category,
            entry_time: invoice.entryTime,
            exit_time: invoice.exitTime,
            total_duration_minutes: invoice.totalDurationMinutes,
            billable_duration_minutes: invoice.billableDurationMinutes,
            grace_period_minutes: invoice.gracePeriodMinutes,
            pricing_plan_id: planId,
            pricing_plan_code: invoice.pricingPlanCode,
            base_amount: invoice.baseAmount,
            additional_amount: invoice.additionalAmount,
            discount_amount: invoice.discountAmount,
            tax_amount: invoice.taxAmount,
            total_amount: invoice.totalAmount,
            currency: invoice.currency,
            payment_status: invoice.paymentStatus,
            itemized_breakdown: invoice.itemizedBreakdown,
            idempotency_key: idempotencyKey,
          })
          .select()
          .single()

        if (!error && data) {
          const persisted = this.mapDbRowToInvoice(data)
          if (idempotencyKey) BillingService.idempotencyCache.set(idempotencyKey, persisted)
          BillingService.inMemoryInvoices.set(persisted.id, persisted)
          return persisted
        }
      } catch (err) {
        console.warn('Error persisting invoice in DB:', err)
      }
    }

    if (idempotencyKey) {
      BillingService.idempotencyCache.set(idempotencyKey, invoice)
    }
    BillingService.inMemoryInvoices.set(invoice.id, invoice)

    eventBus.publish(
      'INVOICE_GENERATED',
      {
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        totalAmount: invoice.totalAmount,
        currency: invoice.currency,
      },
      'BILLING_ENGINE'
    )

    return invoice
  }

  /**
   * Retrieves an invoice by ID or Invoice Number
   */
  async getInvoice(invoiceIdOrNumber: string): Promise<Invoice | null> {
    if (isSupabaseConfigured()) {
      try {
        const isUuid = /^[0-9a-f-]{36}$/i.test(invoiceIdOrNumber)
        let query = supabase.from('invoices').select('*')
        if (isUuid) {
          query = query.eq('id', invoiceIdOrNumber)
        } else {
          query = query.eq('invoice_number', invoiceIdOrNumber)
        }

        const { data, error } = await query.maybeSingle()
        if (!error && data) {
          return this.mapDbRowToInvoice(data)
        }
      } catch (err) {
        console.warn('Error fetching invoice:', err)
      }
    }

    const byId = BillingService.inMemoryInvoices.get(invoiceIdOrNumber)
    if (byId) return byId
    for (const inv of BillingService.inMemoryInvoices.values()) {
      if (inv.invoiceNumber === invoiceIdOrNumber) return inv
    }

    return null
  }

  /**
   * Retrieves active invoice by Parking Session ID
   */
  async getInvoiceBySession(sessionId: string): Promise<Invoice | null> {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('invoices')
          .select('*')
          .eq('parking_session_id', sessionId)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()

        if (!error && data) {
          return this.mapDbRowToInvoice(data)
        }
      } catch (err) {
        console.warn('Error fetching invoice by session:', err)
      }
    }

    for (const inv of BillingService.inMemoryInvoices.values()) {
      if (inv.parkingSessionId === sessionId) {
        return inv
      }
    }

    return null
  }

  /**
   * Updates invoice status (e.g. upon payment confirmation)
   */
  async updateInvoiceStatus(invoiceId: string, status: InvoiceStatus): Promise<boolean> {
    const inMem = BillingService.inMemoryInvoices.get(invoiceId)
    if (inMem) {
      inMem.paymentStatus = status
    }

    if (isSupabaseConfigured()) {
      try {
        await supabase
          .from('invoices')
          .update({ payment_status: status, updated_at: new Date().toISOString() })
          .eq('id', invoiceId)
        return true
      } catch (err) {
        console.warn('Error updating invoice status:', err)
      }
    }
    return true
  }

  /**
   * Generates printable receipt HTML string for downloading / printing
   */
  generateReceiptHtml(invoice: Invoice, facilityName: string = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_DEFAULT_MALL_NAME) || 'Apex Hospital & Healthcare Center'): string {
    const formattedDuration = `${Math.floor(invoice.totalDurationMinutes / 60)}h ${invoice.totalDurationMinutes % 60}m`

    const itemsHtml = invoice.itemizedBreakdown
      .map(
        (item) => `
        <tr style="border-bottom: 1px solid #e2e8f0;">
          <td style="padding: 8px 0; font-size: 13px; color: #334155;">${item.description}</td>
          <td style="padding: 8px 0; font-size: 13px; text-align: right; font-family: monospace; color: #0f172a;">
            ${invoice.currency} ${item.subtotal.toFixed(2)}
          </td>
        </tr>
      `
      )
      .join('')

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>Receipt - ${invoice.invoiceNumber}</title>
      </head>
      <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f8fafc; padding: 20px;">
        <div style="max-width: 440px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; padding: 24px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
          <div style="text-align: center; border-bottom: 1px dashed #cbd5e1; padding-bottom: 16px;">
            <h2 style="margin: 0; font-size: 18px; color: #0f172a;">${facilityName}</h2>
            <p style="margin: 4px 0 0; font-size: 11px; color: #64748b; text-transform: uppercase; letter-spacing: 1px;">Smart Parking Tax Invoice</p>
            <div style="font-family: monospace; font-size: 12px; font-weight: bold; color: #4338ca; margin-top: 8px;">
              ${invoice.invoiceNumber}
            </div>
          </div>

          <div style="padding: 16px 0; font-size: 12px; color: #475569; border-bottom: 1px dashed #cbd5e1;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
              <span>Vehicle:</span>
              <strong style="color: #0f172a; font-family: monospace;">${invoice.vehicleRegistration || 'Visitor Vehicle'}</strong>
            </div>
            <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
              <span>Category:</span>
              <strong style="color: #0f172a;">${invoice.vehicleCategory}</strong>
            </div>
            <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
              <span>Entry:</span>
              <span>${new Date(invoice.entryTime).toLocaleString()}</span>
            </div>
            <div style="display: flex; justify-content: space-between; margin-bottom: 6px;">
              <span>Exit:</span>
              <span>${new Date(invoice.exitTime).toLocaleString()}</span>
            </div>
            <div style="display: flex; justify-content: space-between;">
              <span>Duration:</span>
              <strong style="color: #0f172a;">${formattedDuration}</strong>
            </div>
          </div>

          <table style="width: 100%; border-collapse: collapse; margin-top: 12px;">
            <thead>
              <tr style="border-bottom: 1px solid #cbd5e1; text-align: left;">
                <th style="padding: 6px 0; font-size: 11px; color: #64748b; text-transform: uppercase;">Description</th>
                <th style="padding: 6px 0; font-size: 11px; color: #64748b; text-transform: uppercase; text-align: right;">Amount</th>
              </tr>
            </thead>
            <tbody>
              ${itemsHtml}
            </tbody>
            <tfoot>
              <tr style="border-top: 2px solid #0f172a;">
                <td style="padding: 12px 0; font-size: 15px; font-weight: bold; color: #0f172a;">Total Payable</td>
                <td style="padding: 12px 0; font-size: 18px; font-weight: 800; font-family: monospace; color: #16a34a; text-align: right;">
                  ${invoice.currency} ${invoice.totalAmount.toFixed(2)}
                </td>
              </tr>
            </tfoot>
          </table>

          <div style="margin-top: 16px; padding: 12px; background: ${invoice.paymentStatus === 'PAID' ? '#f0fdf4' : '#fffbeb'}; border-radius: 8px; border: 1px solid ${invoice.paymentStatus === 'PAID' ? '#bbf7d0' : '#fde68a'}; text-align: center;">
            <div style="font-size: 12px; font-weight: bold; color: ${invoice.paymentStatus === 'PAID' ? '#15803d' : '#b45309'};">
              Status: ${invoice.paymentStatus}
            </div>
            <div style="font-size: 10px; color: #64748b; margin-top: 2px;">
              Thank you for parking with us. Have a safe journey!
            </div>
          </div>
        </div>
      </body>
      </html>
    `
  }

  private mapDbRowToInvoice(row: any): Invoice {
    return {
      id: row.id,
      organizationId: row.organization_id,
      facilityId: row.facility_id,
      parkingSessionId: row.parking_session_id,
      ticketId: row.ticket_id,
      invoiceNumber: row.invoice_number,
      vehicleRegistration: row.vehicle_registration,
      vehicleCategory: row.vehicle_category,
      entryTime: row.entry_time,
      exitTime: row.exit_time,
      totalDurationMinutes: row.total_duration_minutes,
      billableDurationMinutes: row.billable_duration_minutes,
      gracePeriodMinutes: row.grace_period_minutes,
      pricingPlanId: row.pricing_plan_id,
      pricingPlanCode: row.pricing_plan_code,
      baseAmount: parseFloat(row.base_amount),
      additionalAmount: parseFloat(row.additional_amount),
      discountAmount: parseFloat(row.discount_amount),
      taxAmount: parseFloat(row.tax_amount),
      totalAmount: parseFloat(row.total_amount),
      currency: row.currency || 'INR',
      paymentStatus: row.payment_status,
      itemizedBreakdown: row.itemized_breakdown || [],
      idempotencyKey: row.idempotency_key,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }
  }
}

export const billingService = new BillingService()
