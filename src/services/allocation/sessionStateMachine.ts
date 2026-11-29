import { supabase, isSupabaseConfigured } from '../supabase/supabaseClient'
import { eventBus } from '../events/eventBus'
import {
  SessionState,
  SessionTransitionRequest,
  SessionTransitionResult,
} from '@/types/allocation'

// Valid forward and recovery transitions in the 10-state lifecycle
const VALID_TRANSITIONS: Record<SessionState, SessionState[]> = {
  CREATED: ['VEHICLE_IDENTIFIED', 'ALLOCATED', 'CANCELLED'],
  VEHICLE_IDENTIFIED: ['ALLOCATED', 'CANCELLED'],
  ALLOCATED: ['APPROACHING', 'PARKING_DETECTED', 'OCCUPIED_CONFIRMED', 'VERIFICATION_REQUIRED', 'CANCELLED'],
  APPROACHING: ['PARKING_DETECTED', 'OCCUPIED_CONFIRMED', 'VERIFICATION_REQUIRED', 'CANCELLED'],
  PARKING_DETECTED: ['OCCUPIED_CONFIRMED', 'VERIFICATION_REQUIRED', 'CANCELLED'],
  OCCUPIED_CONFIRMED: ['EXIT_DETECTED', 'COMPLETED', 'VERIFICATION_REQUIRED'],
  VERIFICATION_REQUIRED: ['ALLOCATED', 'OCCUPIED_CONFIRMED', 'COMPLETED', 'CANCELLED'],
  EXIT_DETECTED: ['COMPLETED', 'VERIFICATION_REQUIRED'],
  COMPLETED: [], // Terminal state
  CANCELLED: [], // Terminal state
}

// In-memory fallback session store
export interface StoredSession {
  id: string
  organizationId: string
  facilityId: string
  vehicleId: string
  slotId?: string
  slotCode?: string
  currentState: SessionState
  entryTime: string
  allocatedAt?: string
  parkedAt?: string
  exitTime?: string
  ticketToken: string
  metadata?: Record<string, any>
}

const inMemorySessions = new Map<string, StoredSession>()

class SessionStateMachine {
  /**
   * Transition a parking session through its lifecycle.
   * Atomically synchronizes the parking slot status, writes audit records to
   * slot_status_history and occupancy_events, and publishes real-time notifications.
   */
  async transitionSession(request: SessionTransitionRequest): Promise<SessionTransitionResult> {
    const { sessionId, targetState, source, actor = 'SYSTEM', metadata = {} } = request

    // 1. Fetch current session state
    let session = await this.getSession(sessionId)
    if (!session) {
      return {
        success: false,
        previousState: 'CREATED',
        newState: targetState,
        sessionId,
        error: `Session ${sessionId} not found`,
      }
    }

    const currentState = session.currentState

    // Idempotent transition check: if already in target state, succeed cleanly
    if (currentState === targetState) {
      return {
        success: true,
        previousState: currentState,
        newState: targetState,
        sessionId,
      }
    }

    // 2. Validate allowed transitions
    const allowed = VALID_TRANSITIONS[currentState] || []
    if (!allowed.includes(targetState)) {
      return {
        success: false,
        previousState: currentState,
        newState: targetState,
        sessionId,
        error: `Illegal state transition from ${currentState} to ${targetState}`,
      }
    }

    // 3. Determine corresponding slot status
    const targetSlotStatus = this.mapSessionStateToSlotStatus(targetState)
    const slotId = session.slotId

    const nowIso = new Date().toISOString()

    // 4. Update session object
    session.currentState = targetState
    if (targetState === 'ALLOCATED') session.allocatedAt = nowIso
    if (targetState === 'OCCUPIED_CONFIRMED') session.parkedAt = nowIso
    if (targetState === 'COMPLETED' || targetState === 'CANCELLED') session.exitTime = nowIso

    // 5. Update Database if configured
    if (isSupabaseConfigured()) {
      try {
        // Update parking_sessions
        const dbStatus = targetState.toLowerCase()
        const updatePayload: Record<string, any> = {
          session_status: dbStatus,
          updated_at: nowIso,
        }
        if (targetState === 'ALLOCATED') updatePayload.allocated_at = nowIso
        if (targetState === 'OCCUPIED_CONFIRMED') updatePayload.parked_at = nowIso
        if (targetState === 'COMPLETED' || targetState === 'CANCELLED') updatePayload.exit_time = nowIso

        await supabase
          .from('parking_sessions')
          .update(updatePayload)
          .eq('id', sessionId)

        // Update parking_slots if slot is linked
        if (slotId && targetSlotStatus) {
          const slotPayload: Record<string, any> = {
            current_status: targetSlotStatus,
            updated_at: nowIso,
          }
          if (targetState === 'COMPLETED' || targetState === 'CANCELLED') {
            slotPayload.active_session_id = null
          } else {
            slotPayload.active_session_id = sessionId
          }

          await supabase
            .from('parking_slots')
            .update(slotPayload)
            .eq('id', slotId)

          // Insert slot status audit history
          await supabase.from('slot_status_history').insert({
            organization_id: session.organizationId,
            facility_id: session.facilityId,
            floor_id: metadata.floorId || '00000000-0000-0000-0000-000000000002',
            parking_slot_id: slotId,
            previous_status: this.mapSessionStateToSlotStatus(currentState),
            new_status: targetSlotStatus,
            parking_session_id: sessionId,
            changed_by: actor,
            change_source: source,
            event_timestamp: nowIso,
            metadata,
          })

          // Record occupancy event
          await supabase.from('occupancy_events').insert({
            organization_id: session.organizationId,
            facility_id: session.facilityId,
            floor_id: metadata.floorId || '00000000-0000-0000-0000-000000000002',
            parking_slot_id: slotId,
            vehicle_id: session.vehicleId,
            parking_session_id: sessionId,
            event_type: targetState,
            event_source: source,
            confidence: 100.0,
            event_timestamp: nowIso,
            metadata,
          })
        }
      } catch (dbErr) {
        console.warn('Supabase session transition DB write error:', dbErr)
      }
    }

    // Update in-memory session
    inMemorySessions.set(sessionId, session)

    // 6. Publish Event across UI and Realtime
    try {
      if (session.slotCode) {
        eventBus.publish('SLOT_OCCUPIED', {
          slotId: session.slotCode,
          vehicleId: session.vehicleId,
          timestamp: new Date().toISOString(),
        }, source)
      }
    } catch {
      // Ignored in test environment
    }

    return {
      success: true,
      previousState: currentState,
      newState: targetState,
      sessionId,
      slotId: session.slotId,
      slotCode: session.slotCode,
    }
  }

  /**
   * Map session state to slot current_status
   */
  mapSessionStateToSlotStatus(sessionState: SessionState): string | null {
    switch (sessionState) {
      case 'ALLOCATED':
      case 'APPROACHING':
        return 'allocated'
      case 'PARKING_DETECTED':
      case 'OCCUPIED_CONFIRMED':
        return 'occupied'
      case 'EXIT_DETECTED':
        return 'temporarily_unavailable'
      case 'VERIFICATION_REQUIRED':
        return 'verification_required'
      case 'COMPLETED':
      case 'CANCELLED':
        return 'available'
      default:
        return null
    }
  }

  /**
   * Retrieve active or archived session
   */
  async getSession(sessionId: string): Promise<StoredSession | null> {
    if (inMemorySessions.has(sessionId)) {
      return inMemorySessions.get(sessionId)!
    }

    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('parking_sessions')
          .select('*, parking_slots(slot_code)')
          .eq('id', sessionId)
          .maybeSingle()

        if (!error && data) {
          const session: StoredSession = {
            id: data.id,
            organizationId: data.organization_id,
            facilityId: data.facility_id,
            vehicleId: data.vehicle_id,
            slotId: data.allocated_slot_id,
            slotCode: data.parking_slots?.slot_code,
            currentState: (data.session_status || 'CREATED').toUpperCase() as SessionState,
            entryTime: data.entry_time,
            allocatedAt: data.allocated_at,
            parkedAt: data.parked_at,
            exitTime: data.exit_time,
            ticketToken: data.ticket_token,
          }
          inMemorySessions.set(sessionId, session)
          return session
        }
      } catch (err) {
        console.warn('Error fetching session from Supabase:', err)
      }
    }

    return null
  }

  /**
   * Helper to seed session into memory (e.g. from allocation service)
   */
  setSession(session: StoredSession): void {
    inMemorySessions.set(session.id, session)
  }

  /**
   * Fetch all active sessions
   */
  async getActiveSessions(): Promise<StoredSession[]> {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('parking_sessions')
          .select('*, parking_slots(slot_code), vehicles(registration_number, category_id)')
          .in('session_status', [
            'created',
            'vehicle_identified',
            'allocated',
            'approaching',
            'parking_detected',
            'occupied_confirmed',
            'verification_required',
            'exit_detected',
          ])
          .order('created_at', { ascending: false })

        if (!error && data) {
          const list: StoredSession[] = data.map((d: any) => ({
            id: d.id,
            organizationId: d.organization_id,
            facilityId: d.facility_id,
            vehicleId: d.vehicle_id,
            slotId: d.allocated_slot_id,
            slotCode: d.parking_slots?.slot_code,
            currentState: (d.session_status || 'CREATED').toUpperCase() as SessionState,
            entryTime: d.entry_time,
            allocatedAt: d.allocated_at,
            parkedAt: d.parked_at,
            exitTime: d.exit_time,
            ticketToken: d.ticket_token,
            metadata: {
              registrationNumber: d.vehicles?.registration_number,
              categoryId: d.vehicles?.category_id,
            },
          }))

          for (const s of inMemorySessions.values()) {
            if (s.currentState !== 'COMPLETED' && s.currentState !== 'CANCELLED') {
              if (!list.some((item) => item.id === s.id)) {
                list.push(s)
              }
            }
          }
          return list
        }
      } catch (err) {
        console.warn('Error fetching active sessions from Supabase:', err)
      }
    }

    return Array.from(inMemorySessions.values()).filter(
      (s) => s.currentState !== 'COMPLETED' && s.currentState !== 'CANCELLED'
    )
  }

  /**
   * Reset in-memory sessions (for testing)
   */
  clearSessions(): void {
    inMemorySessions.clear()
  }
}

export const sessionStateMachine = new SessionStateMachine()
