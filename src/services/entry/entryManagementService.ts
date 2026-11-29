import { anprService } from '../anpr/anprService'
import { vehicleService, normalizePlate } from '../allocation/vehicleService'
import { intelligentAllocationService } from '../allocation/intelligentAllocationService'
import { sessionStateMachine } from '../allocation/sessionStateMachine'
import { secureTicketService } from '../tickets/secureTicketService'
import { supabase, isSupabaseConfigured } from '../supabase/supabaseClient'
import { eventBus } from '../events/eventBus'
import {
  AutomaticVehicleEntryInput,
  ManualVehicleRegistrationInput,
  EntryProcessResult,
  VehicleEntryEvent,
} from '@/types/entry'

// In-memory active entries cache for duplicate cooldown check (5 minutes)
const recentEntryCooldownMap = new Map<string, { timestamp: number; sessionId: string }>()

class EntryManagementService {
  private cooldownSeconds = 300 // 5 minutes duplicate protection

  /**
   * Set custom cooldown for testing
   */
  setCooldownSeconds(seconds: number): void {
    this.cooldownSeconds = seconds
  }

  /**
   * Method A: Automatic vehicle entry processing using ANPR Camera
   */
  async processAutomaticEntry(input: AutomaticVehicleEntryInput): Promise<EntryProcessResult> {
    const timestamp = new Date().toISOString()

    // 1. Log vehicle.approaching event
    await this.recordEntryEvent({
      organizationId: input.organizationId,
      facilityId: input.facilityId,
      cameraId: input.cameraId,
      eventType: 'vehicle.approaching',
      confidence: 100.0,
      source: input.cameraId,
      eventTimestamp: timestamp,
    })

    // 2. Run ANPR recognition
    const anprResult = await anprService.recognize(input.image)
    const normalizedPlate = normalizePlate(anprResult.registrationNumber)

    // Check if confidence is below threshold
    const isLowConfidence = anprResult.confidence < 80.0

    if (isLowConfidence || !normalizedPlate || normalizedPlate === 'UNKNOWN') {
      await this.recordEntryEvent({
        organizationId: input.organizationId,
        facilityId: input.facilityId,
        cameraId: input.cameraId,
        eventType: 'vehicle.unidentified',
        registrationNumber: anprResult.detectedText,
        confidence: anprResult.confidence,
        source: input.cameraId,
        metadata: { anprResult },
        eventTimestamp: timestamp,
      })

      return {
        success: false,
        sessionId: '',
        vehicleId: '',
        registrationNumber: anprResult.detectedText,
        allocatedSlotId: '',
        allocatedSlotCode: '',
        assignedBayNumber: '',
        floorId: input.floorId,
        ticketReference: '',
        token: '',
        qrUrl: '',
        entryTime: timestamp,
        confidence: anprResult.confidence,
        isManualVerificationRequired: true,
        error: 'LOW_CONFIDENCE_ANPR_MANUAL_REVIEW_REQUIRED',
      }
    }

    // 3. Duplicate Entry Check (Correlation / Idempotency)
    const existingEntry = recentEntryCooldownMap.get(normalizedPlate)
    if (existingEntry) {
      const elapsedSeconds = (Date.now() - existingEntry.timestamp) / 1000
      if (elapsedSeconds < this.cooldownSeconds) {
        await this.recordEntryEvent({
          organizationId: input.organizationId,
          facilityId: input.facilityId,
          cameraId: input.cameraId,
          eventType: 'vehicle.entry.denied',
          registrationNumber: normalizedPlate,
          confidence: anprResult.confidence,
          source: input.cameraId,
          metadata: { reason: 'DUPLICATE_ENTRY_WITHIN_COOLDOWN', elapsedSeconds },
          eventTimestamp: timestamp,
        })

        return {
          success: false,
          sessionId: existingEntry.sessionId,
          vehicleId: '',
          registrationNumber: normalizedPlate,
          allocatedSlotId: '',
          allocatedSlotCode: '',
          assignedBayNumber: '',
          floorId: input.floorId,
          ticketReference: '',
          token: '',
          qrUrl: '',
          entryTime: timestamp,
          confidence: anprResult.confidence,
          isManualVerificationRequired: false,
          error: 'DUPLICATE_ENTRY_EVENT_IGNORED',
        }
      }
    }

    // 4. Log vehicle.identified event
    await this.recordEntryEvent({
      organizationId: input.organizationId,
      facilityId: input.facilityId,
      cameraId: input.cameraId,
      eventType: 'vehicle.identified',
      registrationNumber: normalizedPlate,
      confidence: anprResult.confidence,
      source: input.cameraId,
      eventTimestamp: timestamp,
    })

    // 5. Register vehicle and invoke intelligent allocation
    const category = input.manualCategoryOverride || 'SEDAN'
    const vehicle = await vehicleService.registerOrGetVehicle({
      organizationId: input.organizationId,
      registrationNumber: normalizedPlate,
      categoryId: category,
    })

    const allocationRes = await intelligentAllocationService.allocateSlot({
      organizationId: input.organizationId,
      facilityId: input.facilityId,
      floorId: input.floorId,
      registrationNumber: normalizedPlate,
      vehicleCategory: category,
      dimensionsMm: {
        length: vehicle.lengthMm,
        width: vehicle.widthMm,
        height: vehicle.heightMm,
      },
    })

    if (!allocationRes.success) {
      return {
        success: false,
        sessionId: allocationRes.sessionId,
        vehicleId: vehicle.id,
        registrationNumber: normalizedPlate,
        allocatedSlotId: '',
        allocatedSlotCode: '',
        assignedBayNumber: '',
        floorId: input.floorId,
        ticketReference: '',
        token: '',
        qrUrl: '',
        entryTime: timestamp,
        confidence: anprResult.confidence,
        isManualVerificationRequired: false,
        error: allocationRes.failureReason || 'NO_SLOTS_AVAILABLE',
      }
    }

    // 6. Generate cryptographically secure QR ticket
    const ticketRes = await secureTicketService.generateTicket({
      organizationId: input.organizationId,
      facilityId: input.facilityId,
      parkingSessionId: allocationRes.sessionId,
      parkingSlotId: allocationRes.slotUuid,
      slotCode: allocationRes.slotCode,
      registrationNumber: normalizedPlate,
      vehicleCategory: category,
    })

    // 7. Track in cooldown
    recentEntryCooldownMap.set(normalizedPlate, {
      timestamp: Date.now(),
      sessionId: allocationRes.sessionId,
    })

    // 8. Log vehicle.entry.authorized and vehicle.entered
    await this.recordEntryEvent({
      organizationId: input.organizationId,
      facilityId: input.facilityId,
      cameraId: input.cameraId,
      eventType: 'vehicle.entry.authorized',
      registrationNumber: normalizedPlate,
      vehicleId: vehicle.id,
      parkingSessionId: allocationRes.sessionId,
      confidence: anprResult.confidence,
      source: input.cameraId,
      eventTimestamp: timestamp,
    })

    // Publish event bus notification
    eventBus.publish(
      'VEHICLE_ENTERED',
      {
        sessionId: allocationRes.sessionId,
        plate: normalizedPlate,
        slotCode: allocationRes.slotCode,
        ticketReference: ticketRes.ticket.ticketReference,
      },
      input.cameraId
    )

    return {
      success: true,
      sessionId: allocationRes.sessionId,
      vehicleId: vehicle.id,
      registrationNumber: normalizedPlate,
      allocatedSlotId: allocationRes.slotUuid,
      allocatedSlotCode: allocationRes.slotCode,
      assignedBayNumber: allocationRes.assignedBayNumber,
      floorId: input.floorId,
      ticketReference: ticketRes.ticket.ticketReference,
      token: ticketRes.rawToken,
      qrUrl: ticketRes.qrUrl,
      entryTime: timestamp,
      confidence: anprResult.confidence,
      isManualVerificationRequired: false,
      routeNodes: allocationRes.routeNodes,
    }
  }

  /**
   * Method B: Manual vehicle registration by authorized operator
   */
  async processManualEntry(input: ManualVehicleRegistrationInput): Promise<EntryProcessResult> {
    const timestamp = new Date().toISOString()
    const normalizedPlate = normalizePlate(input.registrationNumber)

    if (!normalizedPlate) {
      return {
        success: false,
        sessionId: '',
        vehicleId: '',
        registrationNumber: '',
        allocatedSlotId: '',
        allocatedSlotCode: '',
        assignedBayNumber: '',
        floorId: input.floorId,
        ticketReference: '',
        token: '',
        qrUrl: '',
        entryTime: timestamp,
        confidence: 100.0,
        isManualVerificationRequired: false,
        error: 'INVALID_PLATE_NUMBER',
      }
    }

    // Register vehicle with custom dimensions if specified
    const vehicle = await vehicleService.registerOrGetVehicle({
      organizationId: input.organizationId,
      registrationNumber: normalizedPlate,
      categoryId: input.vehicleCategory,
      lengthMm: input.lengthMm,
      widthMm: input.widthMm,
      heightMm: input.heightMm,
      metadata: {
        registeredByOperator: input.operatorName || 'OPERATOR_DESK',
        imageUrl: input.imageUrl,
        notes: input.notes,
      },
    })

    // Allocate slot
    const allocationRes = await intelligentAllocationService.allocateSlot({
      organizationId: input.organizationId,
      facilityId: input.facilityId,
      floorId: input.floorId,
      registrationNumber: normalizedPlate,
      vehicleCategory: input.vehicleCategory,
      dimensionsMm: {
        length: vehicle.lengthMm,
        width: vehicle.widthMm,
        height: vehicle.heightMm,
      },
      isAccessible: input.isAccessible,
      hasEvCharging: input.hasEvCharging,
    })

    if (!allocationRes.success) {
      return {
        success: false,
        sessionId: allocationRes.sessionId,
        vehicleId: vehicle.id,
        registrationNumber: normalizedPlate,
        allocatedSlotId: '',
        allocatedSlotCode: '',
        assignedBayNumber: '',
        floorId: input.floorId,
        ticketReference: '',
        token: '',
        qrUrl: '',
        entryTime: timestamp,
        confidence: 100.0,
        isManualVerificationRequired: false,
        error: allocationRes.failureReason || 'NO_SLOTS_AVAILABLE',
      }
    }

    // Generate ticket
    const ticketRes = await secureTicketService.generateTicket({
      organizationId: input.organizationId,
      facilityId: input.facilityId,
      parkingSessionId: allocationRes.sessionId,
      parkingSlotId: allocationRes.slotUuid,
      slotCode: allocationRes.slotCode,
      registrationNumber: normalizedPlate,
      vehicleCategory: input.vehicleCategory,
    })

    recentEntryCooldownMap.set(normalizedPlate, {
      timestamp: Date.now(),
      sessionId: allocationRes.sessionId,
    })

    await this.recordEntryEvent({
      organizationId: input.organizationId,
      facilityId: input.facilityId,
      eventType: 'vehicle.entry.authorized',
      registrationNumber: normalizedPlate,
      vehicleId: vehicle.id,
      parkingSessionId: allocationRes.sessionId,
      confidence: 100.0,
      source: input.operatorName || 'MANUAL_ENTRY_DESK',
      eventTimestamp: timestamp,
    })

    return {
      success: true,
      sessionId: allocationRes.sessionId,
      vehicleId: vehicle.id,
      registrationNumber: normalizedPlate,
      allocatedSlotId: allocationRes.slotUuid,
      allocatedSlotCode: allocationRes.slotCode,
      assignedBayNumber: allocationRes.assignedBayNumber,
      floorId: input.floorId,
      ticketReference: ticketRes.ticket.ticketReference,
      token: ticketRes.rawToken,
      qrUrl: ticketRes.qrUrl,
      entryTime: timestamp,
      confidence: 100.0,
      isManualVerificationRequired: false,
      routeNodes: allocationRes.routeNodes,
    }
  }

  /**
   * Record entry event in Supabase entry_events table
   */
  private async recordEntryEvent(event: VehicleEntryEvent): Promise<void> {
    if (isSupabaseConfigured()) {
      try {
        await supabase.from('entry_events').insert({
          organization_id: event.organizationId,
          facility_id: event.facilityId,
          camera_id: event.cameraId,
          event_type: event.eventType,
          registration_number: event.registrationNumber,
          vehicle_id: event.vehicleId,
          parking_session_id: event.parkingSessionId,
          confidence: event.confidence,
          source: event.source,
          idempotency_key: event.idempotencyKey || `entry-evt-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
          metadata: event.metadata || {},
          event_timestamp: event.eventTimestamp,
        })
      } catch (err) {
        console.warn('Error recording entry event in DB:', err)
      }
    }
  }

  /**
   * Reset cooldown cache (for testing)
   */
  clearCooldown(): void {
    recentEntryCooldownMap.clear()
  }
}

export const entryManagementService = new EntryManagementService()

