import { sessionStateMachine } from '../allocation/sessionStateMachine'
import { secureTicketService } from '../tickets/secureTicketService'
import { billingService } from '../billing/billingService'
import { paymentGatewayService } from '../payments/paymentGatewayService'
import { supabase, isSupabaseConfigured } from '../supabase/supabaseClient'
import { eventBus } from '../events/eventBus'
import { normalizePlate } from '../allocation/vehicleService'

export interface ExitValidationRequest {
  facilityId: string
  cameraCode?: string
  registrationNumber?: string
  ticketReference?: string
  operatorOverride?: boolean
  overrideReason?: string
  operatorId?: string
}

export interface ExitValidationResult {
  canExit: boolean
  sessionId: string
  invoiceId?: string
  registrationNumber: string
  slotCode: string
  paymentStatus: 'PAID' | 'EXEMPT' | 'PENDING' | 'OVERRIDDEN'
  amountDue: number
  currency: string
  rejectionReason?: string
  exitBarrierCommand?: 'OPEN' | 'HOLD'
}

class ExitValidationService {
  /**
   * Validates whether a vehicle at the SALIDA gate is eligible to exit and open barrier
   */
  async validateExit(request: ExitValidationRequest): Promise<ExitValidationResult> {
    const cameraCode = request.cameraCode || 'CAM_EXIT_01'
    const normalizedPlate = request.registrationNumber ? normalizePlate(request.registrationNumber) : undefined

    // 1. Locate active session
    const activeSessions = await sessionStateMachine.getActiveSessions()
    const session = activeSessions.find(
      (s) =>
        (normalizedPlate && normalizePlate(s.metadata?.registrationNumber) === normalizedPlate) ||
        (request.ticketReference && s.ticketToken === request.ticketReference)
    )

    if (!session) {
      return {
        canExit: false,
        sessionId: '',
        registrationNumber: normalizedPlate || '',
        slotCode: '',
        paymentStatus: 'PENDING',
        amountDue: 0,
        currency: 'INR',
        rejectionReason: 'ACTIVE_SESSION_NOT_FOUND',
        exitBarrierCommand: 'HOLD',
      }
    }

    // 2. Retrieve or generate the session invoice
    let invoice = await billingService.getInvoiceBySession(session.id)
    if (!invoice) {
      invoice = await billingService.generateInvoice({
        organizationId: session.organizationId,
        facilityId: session.facilityId,
        parkingSessionId: session.id,
        ticketToken: session.ticketToken,
        vehicleRegistration: normalizedPlate || session.metadata?.registrationNumber,
        vehicleCategory: session.metadata?.categoryId as any,
        entryTimeIso: session.entryTime,
        exitTimeIso: new Date().toISOString(),
      })
    }

    // 3. Check Payment Status
    const isPaid = invoice.paymentStatus === 'PAID' || invoice.paymentStatus === 'EXEMPT'

    // 4. Handle Operator Override (if unpaid but manager authorized with reason)
    if (!isPaid && request.operatorOverride) {
      if (!request.overrideReason) {
        return {
          canExit: false,
          sessionId: session.id,
          invoiceId: invoice.id,
          registrationNumber: normalizedPlate || session.metadata?.registrationNumber || '',
          slotCode: session.slotCode || '',
          paymentStatus: 'PENDING',
          amountDue: invoice.totalAmount,
          currency: invoice.currency,
          rejectionReason: 'OVERRIDE_REQUIRES_MANDATORY_REASON',
          exitBarrierCommand: 'HOLD',
        }
      }

      // Log financial audit of manual override
      if (isSupabaseConfigured()) {
        try {
          await supabase.from('financial_audit_logs').insert({
            organization_id: session.organizationId,
            facility_id: session.facilityId,
            entity_type: 'INVOICE',
            entity_id: invoice.id,
            action: 'EXIT_OPERATOR_OVERRIDE',
            actor: request.operatorId || 'OPERATOR',
            actor_role: 'SUPERVISOR',
            amount: invoice.totalAmount,
            currency: invoice.currency,
            reason: request.overrideReason,
          })
        } catch (err) {
          console.warn('Error recording override in audit log:', err)
        }
      }

      return {
        canExit: true,
        sessionId: session.id,
        invoiceId: invoice.id,
        registrationNumber: normalizedPlate || session.metadata?.registrationNumber || '',
        slotCode: session.slotCode || '',
        paymentStatus: 'OVERRIDDEN',
        amountDue: invoice.totalAmount,
        currency: invoice.currency,
        exitBarrierCommand: 'OPEN',
      }
    }

    // 5. If unpaid and not overridden -> BLOCK EXIT
    if (!isPaid) {
      return {
        canExit: false,
        sessionId: session.id,
        invoiceId: invoice.id,
        registrationNumber: normalizedPlate || session.metadata?.registrationNumber || '',
        slotCode: session.slotCode || '',
        paymentStatus: 'PENDING',
        amountDue: invoice.totalAmount,
        currency: invoice.currency,
        rejectionReason: 'PAYMENT_REQUIRED_BEFORE_EXIT',
        exitBarrierCommand: 'HOLD',
      }
    }

    // 6. Valid payment verified -> ALLOW EXIT
    return {
      canExit: true,
      sessionId: session.id,
      invoiceId: invoice.id,
      registrationNumber: normalizedPlate || session.metadata?.registrationNumber || '',
      slotCode: session.slotCode || '',
      paymentStatus: invoice.paymentStatus as 'PAID' | 'EXEMPT',
      amountDue: 0,
      currency: invoice.currency,
      exitBarrierCommand: 'OPEN',
    }
  }

  /**
   * Completes exit and releases parking slot once physical gate opens
   */
  async completeExitAndReleaseSlot(sessionId: string, cameraCode: string = 'CAM_EXIT_01'): Promise<boolean> {
    const activeSessions = await sessionStateMachine.getActiveSessions()
    const session = activeSessions.find((s) => s.id === sessionId)
    if (!session) return false

    // Transition session to COMPLETED
    await sessionStateMachine.transitionSession({
      sessionId: session.id,
      targetState: 'COMPLETED',
      source: cameraCode,
      actor: 'SALIDA_EXIT_BOOTH',
    })

    // Release QR ticket
    if (session.ticketToken) {
      await secureTicketService.completeTicket(session.ticketToken)
    }

    // Publish release events
    if (session.slotCode) {
      eventBus.publish('SLOT_RELEASED', { slotId: session.slotCode }, cameraCode)
    }

    eventBus.publish(
      'VEHICLE_EXITED',
      {
        sessionId: session.id,
        plate: session.metadata?.registrationNumber,
        slotCode: session.slotCode,
      },
      cameraCode
    )

    return true
  }
}

export const exitValidationService = new ExitValidationService()

