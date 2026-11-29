import { supabase, isSupabaseConfigured } from '../supabase/supabaseClient'
import { sessionStateMachine } from '../allocation/sessionStateMachine'
import { SecureTicketRecord, TicketValidationResult, TicketStatus } from '@/types/entry'

// Helper for SHA-256 hash calculation across Node and browser environments
export async function sha256Hex(message: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const msgBuffer = new TextEncoder().encode(message)
    const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer)
    const hashArray = Array.from(new Uint8Array(hashBuffer))
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('')
  }
  // Simple deterministic fallback for mock/test environments
  let hash = 0
  for (let i = 0; i < message.length; i++) {
    const char = message.charCodeAt(i)
    hash = (hash << 5) - hash + char
    hash |= 0
  }
  return `fallback_sha256_${Math.abs(hash).toString(16).padStart(16, '0')}`
}

/**
 * Generates an unpredictable cryptographically secure token
 */
export function generateSecureToken(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(24)
    crypto.getRandomValues(bytes)
    return Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
  }
  return `tok_${Date.now()}_${Math.random().toString(36).substring(2, 12)}`
}

// In-memory fallback ticket store
const inMemoryTickets = new Map<string, SecureTicketRecord>()
const tokenCache = new Map<string, string>() // reference -> raw token for local testing

export interface GenerateTicketInput {
  organizationId: string
  facilityId: string
  parkingSessionId: string
  parkingSlotId?: string
  slotCode: string
  registrationNumber: string
  vehicleCategory: string
  expiresInMinutes?: number
}

class SecureTicketService {
  /**
   * Generates a new cryptographically secure QR parking ticket.
   * Stores SHA-256 hash in database; does not expose private customer data in the QR URL.
   */
  async generateTicket(input: GenerateTicketInput): Promise<{
    ticket: SecureTicketRecord
    rawToken: string
    qrUrl: string
  }> {
    const year = new Date().getFullYear()
    const randomSuffix = Math.floor(1000 + Math.random() * 9000)
    const ticketReference = `TKT-${year}-${randomSuffix}`
    const rawToken = generateSecureToken()
    const tokenHash = await sha256Hex(rawToken)

    const now = new Date()
    const issuedAt = now.toISOString()
    const expiresAt = input.expiresInMinutes
      ? new Date(now.getTime() + input.expiresInMinutes * 60 * 1000).toISOString()
      : undefined

    const ticketRecord: SecureTicketRecord = {
      id: crypto.randomUUID ? crypto.randomUUID() : `tkt-uuid-${Date.now()}`,
      organizationId: input.organizationId,
      facilityId: input.facilityId,
      parkingSessionId: input.parkingSessionId,
      parkingSlotId: input.parkingSlotId,
      ticketReference,
      tokenHash,
      issuedAt,
      expiresAt,
      ticketStatus: 'active',
      metadata: {
        slotCode: input.slotCode,
        registrationNumber: input.registrationNumber,
        vehicleCategory: input.vehicleCategory,
      },
    }

    // Save in Supabase
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('parking_tickets')
          .insert({
            organization_id: input.organizationId,
            facility_id: input.facilityId,
            parking_session_id: input.parkingSessionId,
            parking_slot_id: input.parkingSlotId,
            ticket_reference: ticketReference,
            token_hash: tokenHash,
            issued_at: issuedAt,
            expires_at: expiresAt,
            ticket_status: 'active',
            metadata: ticketRecord.metadata,
          })
          .select('*')
          .single()

        if (!error && data) {
          ticketRecord.id = data.id
        }
      } catch (err) {
        console.warn('Supabase ticket creation warning:', err)
      }
    }

    // Cache locally
    inMemoryTickets.set(ticketReference, ticketRecord)
    tokenCache.set(ticketReference, rawToken)

    // Update active session ticket reference if present
    try {
      const activeSession = await sessionStateMachine.getSession(input.parkingSessionId)
      if (activeSession) {
        activeSession.ticketToken = ticketReference
      }
    } catch {
      // Ignore
    }

    // Secure QR Validation URL: Contains only reference and unpredictable token
    const qrUrl = `/customer/ticket?ref=${encodeURIComponent(ticketReference)}&token=${encodeURIComponent(rawToken)}`

    return {
      ticket: ticketRecord,
      rawToken,
      qrUrl,
    }
  }

  /**
   * Validates a ticket presentation at entry, parking desk, or exit.
   */
  async validateTicket(ticketReference: string, rawToken: string): Promise<TicketValidationResult> {
    const presentedHash = await sha256Hex(rawToken)
    let ticket: SecureTicketRecord | null = null

    // 1. Fetch from Supabase
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('parking_tickets')
          .select('*, parking_sessions(session_status)')
          .eq('ticket_reference', ticketReference)
          .maybeSingle()

        if (!error && data) {
          ticket = {
            id: data.id,
            organizationId: data.organization_id,
            facilityId: data.facility_id,
            parkingSessionId: data.parking_session_id,
            parkingSlotId: data.parking_slot_id,
            ticketReference: data.ticket_reference,
            tokenHash: data.token_hash,
            issuedAt: data.issued_at,
            expiresAt: data.expires_at,
            revokedAt: data.revoked_at,
            ticketStatus: data.ticket_status as TicketStatus,
            metadata: data.metadata,
          }
        }
      } catch (err) {
        console.warn('Error fetching ticket from Supabase:', err)
      }
    }

    // 2. Fallback to memory
    if (!ticket) {
      ticket = inMemoryTickets.get(ticketReference) || null
    }

    if (!ticket) {
      return {
        isValid: false,
        ticketReference,
        ticketStatus: 'revoked',
        rejectionReason: 'TICKET_NOT_FOUND',
      }
    }

    // 3. Cryptographic token hash comparison
    if (ticket.tokenHash !== presentedHash) {
      return {
        isValid: false,
        ticketReference,
        ticketStatus: ticket.ticketStatus,
        rejectionReason: 'INVALID_TOKEN_HASH',
      }
    }

    // 4. Status checks
    if (ticket.ticketStatus === 'revoked') {
      return {
        isValid: false,
        ticketReference,
        ticketStatus: 'revoked',
        rejectionReason: 'TICKET_REVOKED',
      }
    }

    if (ticket.ticketStatus === 'completed') {
      return {
        isValid: false,
        ticketReference,
        ticketStatus: 'completed',
        rejectionReason: 'TICKET_ALREADY_COMPLETED',
      }
    }

    // 5. Expiry check
    if (ticket.expiresAt && new Date(ticket.expiresAt).getTime() < Date.now()) {
      return {
        isValid: false,
        ticketReference,
        ticketStatus: 'expired',
        rejectionReason: 'TICKET_EXPIRED',
      }
    }

    return {
      isValid: true,
      ticketReference,
      ticketStatus: ticket.ticketStatus,
      sessionId: ticket.parkingSessionId,
      slotCode: ticket.metadata?.slotCode,
      registrationNumber: ticket.metadata?.registrationNumber,
      issuedAt: ticket.issuedAt,
      expiresAt: ticket.expiresAt,
    }
  }

  /**
   * Helper to look up and validate ticket status by reference alone
   */
  async validateTicketByReference(
    ticketReference: string
  ): Promise<TicketValidationResult & { ticketRecord?: SecureTicketRecord }> {
    let ticket: SecureTicketRecord | null = null

    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('parking_tickets')
          .select('*')
          .eq('ticket_reference', ticketReference)
          .maybeSingle()

        if (!error && data) {
          ticket = {
            id: data.id,
            organizationId: data.organization_id,
            facilityId: data.facility_id,
            parkingSessionId: data.parking_session_id,
            parkingSlotId: data.parking_slot_id,
            ticketReference: data.ticket_reference,
            tokenHash: data.token_hash,
            issuedAt: data.issued_at,
            expiresAt: data.expires_at,
            revokedAt: data.revoked_at,
            ticketStatus: data.ticket_status as TicketStatus,
            metadata: data.metadata,
          }
        }
      } catch (err) {
        console.warn('Error fetching ticket from Supabase:', err)
      }
    }

    if (!ticket) {
      ticket = inMemoryTickets.get(ticketReference) || null
    }

    if (!ticket) {
      return {
        isValid: false,
        ticketReference,
        ticketStatus: 'revoked',
        rejectionReason: 'TICKET_NOT_FOUND',
      }
    }

    const isValid = ticket.ticketStatus === 'active'
    return {
      isValid,
      ticketReference,
      ticketStatus: ticket.ticketStatus,
      sessionId: ticket.parkingSessionId,
      slotCode: ticket.metadata?.slotCode,
      registrationNumber: ticket.metadata?.registrationNumber,
      issuedAt: ticket.issuedAt,
      expiresAt: ticket.expiresAt,
      ticketRecord: ticket,
    }
  }

  /**
   * Revoke an active ticket
   */
  async revokeTicket(ticketReference: string, reason: string = 'OPERATOR_REVOCATION'): Promise<boolean> {
    const ticket = inMemoryTickets.get(ticketReference)
    const nowIso = new Date().toISOString()

    if (ticket) {
      ticket.ticketStatus = 'revoked'
      ticket.revokedAt = nowIso
      ticket.metadata = { ...ticket.metadata, revocationReason: reason }
    }

    if (isSupabaseConfigured()) {
      try {
        await supabase
          .from('parking_tickets')
          .update({
            ticket_status: 'revoked',
            revoked_at: nowIso,
            updated_at: nowIso,
          })
          .eq('ticket_reference', ticketReference)
      } catch (err) {
        console.warn('Error revoking ticket in DB:', err)
      }
    }

    return true
  }

  /**
   * Mark ticket completed upon departure
   */
  async completeTicket(ticketReferenceOrSessionId: string): Promise<boolean> {
    for (const ticket of inMemoryTickets.values()) {
      if (
        ticket.ticketReference === ticketReferenceOrSessionId ||
        ticket.parkingSessionId === ticketReferenceOrSessionId
      ) {
        ticket.ticketStatus = 'completed'
      }
    }
    const direct = inMemoryTickets.get(ticketReferenceOrSessionId)
    if (direct) {
      direct.ticketStatus = 'completed'
    }

    if (isSupabaseConfigured()) {
      try {
        await supabase
          .from('parking_tickets')
          .update({
            ticket_status: 'completed',
            updated_at: new Date().toISOString(),
          })
          .or(`ticket_reference.eq.${ticketReferenceOrSessionId},parking_session_id.eq.${ticketReferenceOrSessionId}`)
      } catch (err) {
        console.warn('Error completing ticket in DB:', err)
      }
    }

    return true
  }

  /**
   * Helper to retrieve raw token for testing
   */
  getRawTokenForTesting(ticketReference: string): string | undefined {
    return tokenCache.get(ticketReference)
  }

  /**
   * Reset in-memory cache (for testing)
   */
  clearCache(): void {
    inMemoryTickets.clear()
    tokenCache.clear()
  }
}

export const secureTicketService = new SecureTicketService()

