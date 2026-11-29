import { sessionStateMachine } from './sessionStateMachine'
import { supabase, isSupabaseConfigured } from '../supabase/supabaseClient'

export interface ExpiredReservationResult {
  sessionId: string
  slotId?: string
  slotCode?: string
  allocatedAt: string
  expiredAt: string
  actionTaken: 'CANCELLED' | 'VERIFICATION_FLAGGED'
}

class ReservationTimeoutService {
  private defaultTimeoutSeconds: number = 15 * 60 // 15 minutes

  /**
   * Set global timeout threshold in seconds
   */
  setTimeoutThreshold(seconds: number): void {
    this.defaultTimeoutSeconds = Math.max(60, seconds)
  }

  /**
   * Sweeps all active reservations and releases any that have exceeded the timeout window
   * without the vehicle reaching the bay.
   */
  async sweepExpiredReservations(
    maxAgeSeconds: number = this.defaultTimeoutSeconds
  ): Promise<ExpiredReservationResult[]> {
    const expiredList: ExpiredReservationResult[] = []
    const now = Date.now()
    const activeSessions = await sessionStateMachine.getActiveSessions()

    for (const session of activeSessions) {
      if (session.currentState === 'ALLOCATED' && session.allocatedAt) {
        const allocatedTime = new Date(session.allocatedAt).getTime()
        const elapsedSeconds = (now - allocatedTime) / 1000

        if (elapsedSeconds > maxAgeSeconds) {
          // Cancel expired reservation
          const transitionRes = await sessionStateMachine.transitionSession({
            sessionId: session.id,
            targetState: 'CANCELLED',
            source: 'RESERVATION_TIMEOUT_SWEEPER',
            actor: 'CRON_TIMEOUT_DAEMON',
            metadata: {
              reason: 'RESERVATION_EXPIRED_TIMEOUT',
              elapsedSeconds,
              maxAllowedSeconds: maxAgeSeconds,
            },
          })

          if (transitionRes.success) {
            expiredList.push({
              sessionId: session.id,
              slotId: session.slotId,
              slotCode: session.slotCode,
              allocatedAt: session.allocatedAt,
              expiredAt: new Date(now).toISOString(),
              actionTaken: 'CANCELLED',
            })
          }
        }
      }
    }

    return expiredList
  }

  /**
   * Extends an active reservation expiration by a specified number of minutes
   */
  async extendReservation(sessionId: string, additionalMinutes: number = 10): Promise<boolean> {
    const session = await sessionStateMachine.getSession(sessionId)
    if (!session || session.currentState !== 'ALLOCATED') {
      return false
    }

    const currentAllocated = session.allocatedAt ? new Date(session.allocatedAt).getTime() : Date.now()
    const newAllocatedAt = new Date(currentAllocated + additionalMinutes * 60 * 1000).toISOString()
    session.allocatedAt = newAllocatedAt

    if (isSupabaseConfigured()) {
      try {
        await supabase
          .from('parking_sessions')
          .update({ allocated_at: newAllocatedAt, updated_at: new Date().toISOString() })
          .eq('id', sessionId)
      } catch (err) {
        console.warn('Failed to update session extension in DB:', err)
      }
    }

    sessionStateMachine.setSession(session)
    return true
  }
}

export const reservationTimeoutService = new ReservationTimeoutService()

