import { sessionStateMachine } from '../allocation/sessionStateMachine'
import { normalizePlate } from '../allocation/vehicleService'
import { supabase, isSupabaseConfigured } from '../supabase/supabaseClient'
import { eventBus } from '../events/eventBus'
import { VehicleToSlotVerificationResult, VerificationOutcome } from '@/types/entry'

export interface SlotOccupancyDetectionEvent {
  cameraCode: string
  slotCode: string
  detectedPlate: string
  confidence: number
  isStationary: boolean
  observationCount?: number
  timestamp?: string
}

class VehicleToSlotVerificationEngine {
  private minConfidence = 80.0
  private minStationaryObservations = 2
  private recentObservations = new Map<string, number>() // slotCode -> count

  /**
   * Evaluates camera occupancy detection against active session and slot allocation.
   */
  async verifyOccupancyDetection(
    event: SlotOccupancyDetectionEvent
  ): Promise<VehicleToSlotVerificationResult> {
    const timestamp = event.timestamp || new Date().toISOString()
    const detectedNormalized = normalizePlate(event.detectedPlate)

    // Check observation stability (temporal confirmation)
    const currentCount = (this.recentObservations.get(event.slotCode) || 0) + 1
    this.recentObservations.set(event.slotCode, currentCount)

    // 1. Low Confidence check
    if (event.confidence < this.minConfidence) {
      return {
        outcome: 'low_confidence',
        isConfirmed: false,
        assignedSlotCode: '',
        detectedSlotCode: event.slotCode,
        expectedRegistration: '',
        detectedRegistration: event.detectedPlate,
        confidence: event.confidence,
        timestamp,
        requiresOperatorReview: true,
        message: `Camera ${event.cameraCode} reported low confidence detection (${event.confidence}%). Verification required.`,
      }
    }

    // 2. Temporal Confirmation: requires vehicle to be stationary
    if (!event.isStationary && currentCount < this.minStationaryObservations) {
      return {
        outcome: 'manual_review_required',
        isConfirmed: false,
        assignedSlotCode: '',
        detectedSlotCode: event.slotCode,
        expectedRegistration: '',
        detectedRegistration: event.detectedPlate,
        confidence: event.confidence,
        timestamp,
        requiresOperatorReview: false,
        message: `Vehicle still in motion in bay ${event.slotCode}. Awaiting stationary confirmation.`,
      }
    }

    // 3. Find active session associated with either the detected slot OR the detected plate
    const activeSessions = await sessionStateMachine.getActiveSessions()
    const sessionBySlot = activeSessions.find(
      (s) => s.slotCode === event.slotCode || (s.metadata?.slotCode === event.slotCode)
    )
    const sessionByPlate = activeSessions.find(
      (s) => normalizePlate(s.metadata?.registrationNumber) === detectedNormalized
    )

    // CASE A: Perfect Match
    if (sessionBySlot && sessionByPlate && sessionBySlot.id === sessionByPlate.id) {
      // Confirmed vehicle parked in its assigned slot!
      await sessionStateMachine.transitionSession({
        sessionId: sessionBySlot.id,
        targetState: 'OCCUPIED_CONFIRMED',
        source: event.cameraCode,
        actor: 'ANPR_OVERHEAD_VISION_SYSTEM',
        metadata: {
          detectedPlate: detectedNormalized,
          confidence: event.confidence,
          slotCode: event.slotCode,
        },
      })

      await this.recordOccupancyEvent({
        slotCode: event.slotCode,
        sessionId: sessionBySlot.id,
        eventType: 'parking.occupancy.confirmed',
        confidence: event.confidence,
        source: event.cameraCode,
        metadata: { matchedPlate: detectedNormalized },
      })

      eventBus.publish(
        'SLOT_OCCUPIED',
        {
          slotId: event.slotCode,
          vehicleId: sessionBySlot.vehicleId,
          timestamp,
        },
        event.cameraCode
      )

      return {
        outcome: 'verified_match',
        isConfirmed: true,
        sessionId: sessionBySlot.id,
        assignedSlotCode: event.slotCode,
        detectedSlotCode: event.slotCode,
        expectedRegistration: detectedNormalized,
        detectedRegistration: detectedNormalized,
        confidence: event.confidence,
        timestamp,
        requiresOperatorReview: false,
        message: `Vehicle ${detectedNormalized} successfully verified in assigned bay ${event.slotCode}.`,
      }
    }

    // CASE B: Wrong Slot (Vehicle entered correctly, but parked in the wrong bay)
    if (sessionByPlate && sessionByPlate.slotCode !== event.slotCode) {
      await sessionStateMachine.transitionSession({
        sessionId: sessionByPlate.id,
        targetState: 'VERIFICATION_REQUIRED',
        source: event.cameraCode,
        actor: 'ANPR_OVERHEAD_VISION_SYSTEM',
        metadata: {
          reason: 'WRONG_SLOT_DETECTED',
          assignedSlot: sessionByPlate.slotCode,
          detectedSlot: event.slotCode,
        },
      })

      await this.recordOccupancyEvent({
        slotCode: event.slotCode,
        sessionId: sessionByPlate.id,
        eventType: 'parking.identity.mismatch',
        confidence: event.confidence,
        source: event.cameraCode,
        metadata: {
          assignedSlot: sessionByPlate.slotCode,
          detectedSlot: event.slotCode,
          plate: detectedNormalized,
        },
      })

      return {
        outcome: 'wrong_slot',
        isConfirmed: false,
        sessionId: sessionByPlate.id,
        assignedSlotCode: sessionByPlate.slotCode || 'N/A',
        detectedSlotCode: event.slotCode,
        expectedRegistration: detectedNormalized,
        detectedRegistration: detectedNormalized,
        confidence: event.confidence,
        timestamp,
        requiresOperatorReview: true,
        message: `MISMATCH ALERT: Vehicle ${detectedNormalized} parked in ${event.slotCode}, but was assigned to ${sessionByPlate.slotCode}!`,
      }
    }

    // CASE C: Wrong Vehicle (An unexpected vehicle is in this assigned slot)
    if (sessionBySlot && !sessionByPlate) {
      const expectedReg = sessionBySlot.metadata?.registrationNumber || 'UNKNOWN'

      await sessionStateMachine.transitionSession({
        sessionId: sessionBySlot.id,
        targetState: 'VERIFICATION_REQUIRED',
        source: event.cameraCode,
        actor: 'ANPR_OVERHEAD_VISION_SYSTEM',
        metadata: {
          reason: 'WRONG_VEHICLE_IN_ASSIGNED_SLOT',
          expectedPlate: expectedReg,
          detectedPlate: detectedNormalized,
        },
      })

      await this.recordOccupancyEvent({
        slotCode: event.slotCode,
        sessionId: sessionBySlot.id,
        eventType: 'parking.identity.mismatch',
        confidence: event.confidence,
        source: event.cameraCode,
        metadata: {
          expectedPlate: expectedReg,
          detectedPlate: detectedNormalized,
        },
      })

      return {
        outcome: 'wrong_vehicle',
        isConfirmed: false,
        sessionId: sessionBySlot.id,
        assignedSlotCode: event.slotCode,
        detectedSlotCode: event.slotCode,
        expectedRegistration: expectedReg,
        detectedRegistration: detectedNormalized,
        confidence: event.confidence,
        timestamp,
        requiresOperatorReview: true,
        message: `MISMATCH ALERT: Slot ${event.slotCode} reserved for ${expectedReg}, but occupied by ${detectedNormalized}!`,
      }
    }

    // CASE D: Unknown Vehicle parked in an unallocated slot
    return {
      outcome: 'unknown_vehicle',
      isConfirmed: false,
      assignedSlotCode: 'UNALLOCATED',
      detectedSlotCode: event.slotCode,
      expectedRegistration: 'NONE',
      detectedRegistration: detectedNormalized,
      confidence: event.confidence,
      timestamp,
      requiresOperatorReview: true,
      message: `Unidentified vehicle ${detectedNormalized} detected in unreserved bay ${event.slotCode}. Operator verification flagged.`,
    }
  }

  private async recordOccupancyEvent(params: {
    slotCode: string
    sessionId?: string
    eventType: string
    confidence: number
    source: string
    metadata?: any
  }): Promise<void> {
    if (isSupabaseConfigured()) {
      try {
        await supabase.from('occupancy_events').insert({
          organization_id: '00000000-0000-0000-0000-000000000001',
          facility_id: '00000000-0000-0000-0000-000000000001',
          floor_id: '00000000-0000-0000-0000-000000000002',
          parking_slot_id: '00000000-0000-0000-0000-000000000001', // or resolved slot UUID
          parking_session_id: params.sessionId,
          event_type: params.eventType,
          event_source: params.source,
          confidence: params.confidence,
          metadata: { slotCode: params.slotCode, ...params.metadata },
        })
      } catch (err) {
        console.warn('Error recording occupancy event in DB:', err)
      }
    }
  }

  clearObservations(): void {
    this.recentObservations.clear()
  }
}

export const vehicleToSlotVerificationEngine = new VehicleToSlotVerificationEngine()

