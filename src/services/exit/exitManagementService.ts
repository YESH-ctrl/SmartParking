import { sessionStateMachine } from '../allocation/sessionStateMachine'
import { secureTicketService } from '../tickets/secureTicketService'
import { normalizePlate } from '../allocation/vehicleService'
import { calculateParkingFee } from '@/utils/pricing'
import { supabase, isSupabaseConfigured } from '../supabase/supabaseClient'
import { eventBus } from '../events/eventBus'
import { billingService } from '../billing/billingService'

export interface ExitProcessRequest {
  facilityId: string
  cameraCode?: string
  registrationNumber?: string
  ticketReference?: string
  paymentMethod?: 'FASTAG' | 'UPI' | 'CARD' | 'CASH' | 'EXEMPTION'
  operatorOverride?: boolean
}

export interface ExitProcessResult {
  success: boolean
  sessionId: string
  registrationNumber: string
  slotCode: string
  durationHours: number
  feeAmount: number
  paymentStatus: 'PAID' | 'EXEMPT' | 'PENDING'
  exitTime: string
  error?: string
}

class ExitManagementService {
  /**
   * Process vehicle departure at SALIDA exit gate
   */
  async processExit(request: ExitProcessRequest): Promise<ExitProcessResult> {
    const nowIso = new Date().toISOString()
    const cameraCode = request.cameraCode || 'CAM_EXIT_01'
    const normalizedPlate = request.registrationNumber ? normalizePlate(request.registrationNumber) : undefined

    // 1. Locate active session by plate or ticket reference
    const activeSessions = await sessionStateMachine.getActiveSessions()
    let session = activeSessions.find(
      (s) =>
        (normalizedPlate && normalizePlate(s.metadata?.registrationNumber) === normalizedPlate) ||
        (request.ticketReference && s.ticketToken === request.ticketReference)
    )

    if (!session) {
      return {
        success: false,
        sessionId: '',
        registrationNumber: normalizedPlate || '',
        slotCode: '',
        durationHours: 0,
        feeAmount: 0,
        paymentStatus: 'PENDING',
        exitTime: nowIso,
        error: 'ACTIVE_SESSION_NOT_FOUND',
      }
    }

    // 2. Transition to EXIT_DETECTED
    await sessionStateMachine.transitionSession({
      sessionId: session.id,
      targetState: 'EXIT_DETECTED',
      source: cameraCode,
      actor: 'SALIDA_EXIT_BOOTH',
      metadata: { registrationNumber: normalizedPlate },
    })

    // 3. Calculate duration and fee
    const entryTimeMs = new Date(session.entryTime).getTime()
    const nowMs = new Date().getTime()
    const durationHours = Math.max(0.1, (nowMs - entryTimeMs) / (1000 * 60 * 60))

    const category = session.metadata?.categoryId || 'SEDAN'
    const feeCalculation = calculateParkingFee(
      session.entryTime,
      nowIso,
      category as any,
      {
        baseHourlyRate: 50,
        gracePeriodMinutes: 15,
        maxDailyCap: 500,
        weekendMultiplier: 1.0,
        currencySymbol: '$',
        hourlyRateMultipliers: {
          TWO_WHEELER: 0.5,
          HATCHBACK: 0.9,
          COMPACT_CAR: 0.9,
          SEDAN: 1.0,
          COMPACT_SUV: 1.1,
          MIDSIZE_SUV: 1.2,
          FULLSIZE_SUV: 1.4,
          LARGE_SUV: 1.6,
          MUV: 1.3,
          VAN: 1.4,
          OVERSIZED: 2.0,
          VAN_OVERSIZED: 2.0,
        },
      }
    )

    const feeAmount = request.paymentMethod === 'EXEMPTION' ? 0 : feeCalculation.calculatedFee

    // 4. Record Invoice & Transaction in Database
    try {
      const invoice = await billingService.generateInvoice({
        organizationId: session.organizationId,
        facilityId: session.facilityId,
        parkingSessionId: session.id,
        ticketToken: session.ticketToken,
        vehicleRegistration: normalizedPlate || session.metadata?.registrationNumber,
        vehicleCategory: category as any,
        entryTimeIso: session.entryTime,
        exitTimeIso: nowIso,
      })

      if (invoice) {
        await billingService.updateInvoiceStatus(invoice.id, 'PAID')
      }
    } catch (invErr) {
      console.warn('Error creating billing invoice on exit:', invErr)
    }

    if (isSupabaseConfigured()) {
      try {
        const { data: txData } = await supabase
          .from('transactions')
          .insert({
            organization_id: session.organizationId,
            facility_id: session.facilityId,
            parking_session_id: session.id,
            duration_minutes: Math.round(durationHours * 60),
            base_rate_applied: 50,
            rate_multiplier: 1.0,
            calculated_fee: feeAmount,
            discount_amount: request.paymentMethod === 'EXEMPTION' ? feeCalculation.calculatedFee : 0,
            net_amount_due: feeAmount,
            tax_amount: 0,
            payment_status: 'PAID',
            invoice_number: `INV-${Date.now()}`,
          })
          .select('id')
          .single()

        if (txData && feeAmount > 0) {
          await supabase.from('payments').insert({
            organization_id: session.organizationId,
            facility_id: session.facilityId,
            transaction_id: txData.id,
            amount: feeAmount,
            payment_method: request.paymentMethod || 'FASTAG',
            payment_status: 'CAPTURED',
            gateway_reference: `GW-${Date.now()}`,
          })
        }
      } catch (dbErr) {
        console.warn('Error recording transaction in DB:', dbErr)
      }
    }

    // 5. Complete Session and release slot
    await sessionStateMachine.transitionSession({
      sessionId: session.id,
      targetState: 'COMPLETED',
      source: cameraCode,
      actor: 'SALIDA_EXIT_BOOTH',
      metadata: { feeAmount, paymentMethod: request.paymentMethod || 'FASTAG' },
    })

    // 6. Complete Ticket
    if (session.ticketToken) {
      await secureTicketService.completeTicket(session.ticketToken)
    }

    // 7. Publish Event Bus notification
    eventBus.publish(
      'VEHICLE_EXITED',
      {
        sessionId: session.id,
        plate: normalizedPlate || session.metadata?.registrationNumber,
        slotCode: session.slotCode,
        feeAmount,
      },
      cameraCode
    )

    if (session.slotCode) {
      eventBus.publish('SLOT_RELEASED', { slotId: session.slotCode }, cameraCode)
    }

    return {
      success: true,
      sessionId: session.id,
      registrationNumber: session.metadata?.registrationNumber || normalizedPlate || '',
      slotCode: session.slotCode || '',
      durationHours: Math.round(durationHours * 10) / 10,
      feeAmount,
      paymentStatus: request.paymentMethod === 'EXEMPTION' ? 'EXEMPT' : 'PAID',
      exitTime: nowIso,
    }
  }
}

export const exitManagementService = new ExitManagementService()
