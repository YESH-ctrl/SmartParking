import { create } from 'zustand'
import { ParkingSlot, ParkingFloor, ParkingZone, ParkingSlotStatus } from '@/types/parking'
import { ParkingTicket } from '@/types/ticket'
import { ParkingDevice, DeviceStatus } from '@/types/device'
import { SystemSettings, DEFAULT_SYSTEM_SETTINGS } from '@/types/settings'
import { VehicleCategory, VehicleDimensions, VEHICLE_CATEGORY_CONFIGS } from '@/types/vehicle'
import { ParkingSession, CameraEvent, ParkingSessionStatus } from '@/types/session'
import { SimulatedVehicle } from '@/types/simulation'
import { buildFloorGraph } from '@/engines/navigation/graph'
import { findShortestRoute } from '@/engines/navigation/dijkstra'
import { interpolatePathPosition } from '@/utils/pathInterpolator'
import { supabaseParkingService, mapDbStatusToFrontend, mapFrontendStatusToDb } from '@/services/supabase/supabaseParkingService'
import { isSupabaseConfigured } from '@/services/supabase/supabaseClient'
import {
  MOCK_FLOORS,
  MOCK_ZONES,
  generateInitialSlots,
  INITIAL_MOCK_TICKETS,
  INITIAL_MOCK_SESSIONS,
  INITIAL_MOCK_DEVICES,
  INITIAL_CAMERA_EVENTS
} from '@/services/mock/mockData'
import { allocateParkingSlot, acquireAllocationLock, AllocationResult } from '@/engines/allocation/allocationEngine'
import { eventBus } from '@/services/events/eventBus'
import { calculateParkingFee } from '@/utils/pricing'
import { normalizePlate, vehicleService } from '@/services/allocation/vehicleService'
import { sessionStateMachine } from '@/services/allocation/sessionStateMachine'

const STORAGE_KEYS = {
  SLOTS: 'parkiq_blueprint_slots_v2',
  TICKETS: 'parkiq_tickets_v2',
  SESSIONS: 'parkiq_sessions_v2',
  DEVICES: 'parkiq_devices_v2',
  CAMERA_EVENTS: 'parkiq_cam_events_v2',
  SETTINGS: 'parkiq_settings_v2',
  RECENT_TICKET_ID: 'parkiq_recent_ticket_id_v2',
  BLUEPRINT_HISTORY: 'parkiq_blueprint_history_v2',
}

export interface BlueprintVersion {
  id: string
  versionName: string
  timestamp: string
  notes: string
  totalSlots: number
  slotsSnapshot: ParkingSlot[]
}

interface ParkingState {
  floors: ParkingFloor[]
  zones: ParkingZone[]
  slots: ParkingSlot[]
  tickets: ParkingTicket[]
  sessions: ParkingSession[]
  devices: ParkingDevice[]
  cameraEvents: CameraEvent[]
  blueprintVersions: BlueprintVersion[]
  settings: SystemSettings
  activeTicketId: string | null
  lastAllocationResult: AllocationResult | null
  todayEntriesCount: number
  todayExitsCount: number

  // Core Actions
  requestAllocation: (
    category: VehicleCategory,
    dimensions: VehicleDimensions,
    regNumber?: string,
    options?: { hasEv?: boolean; isAccessible?: boolean }
  ) => Promise<{ success: boolean; ticket?: ParkingTicket; session?: ParkingSession; error?: string }>

  confirmVehicleParked: (slotId: string, ticketId?: string) => void
  processVehicleExit: (tokenOrId: string, paymentMethod?: 'FASTAG' | 'UPI' | 'CARD' | 'CASH') => { success: boolean; fee: number; duration: number; error?: string }
  cancelTicket: (ticketId: string) => void
  updateSlotStatus: (slotId: string, newStatus: ParkingSlotStatus, reason?: string) => void
  addOrUpdateSlot: (slot: Partial<ParkingSlot> & { id: string }) => void
  deleteSlot: (slotId: string) => void
  addNewSlot: (slot: ParkingSlot) => void
  resetToBlueprint: () => void
  publishBlueprintVersion: (versionName: string, notes?: string) => void
  updateDeviceStatus: (deviceId: string, status: DeviceStatus, errorDetails?: string) => void
  updateSettings: (newSettings: Partial<SystemSettings>) => void
  setActiveTicketId: (ticketId: string | null) => void
  resetEnvironment: () => void

  // Camera & IoT Simulation Ingestion Actions
  ingestCameraEvent: (event: {
    cameraId: string
    cameraName?: string
    eventType: CameraEvent['eventType']
    detectedPlate: string
    detectedSlotId?: string
    confidence: number
    imageUrl?: string
    details?: string
  }) => { success: boolean; event: CameraEvent; alertRaised?: boolean }

  verifySessionManually: (sessionId: string, verifiedSlotId?: string, operatorName?: string) => void
  reassignSessionSlot: (sessionId: string, newSlotId: string) => { success: boolean; error?: string }
  completeSession: (sessionId: string) => void

  // Query Selectors
  getSlotById: (slotId: string) => ParkingSlot | undefined
  getTicketByToken: (token: string) => ParkingTicket | undefined
  getTicketById: (id: string) => ParkingTicket | undefined
  getSessionById: (id: string) => ParkingSession | undefined
  getActiveSessionForSlot: (slotId: string) => ParkingSession | undefined
  getActiveTicketForSlot: (slotId: string) => ParkingTicket | undefined

  // Multi-Vehicle Animated Simulation
  simulatedVehicles: SimulatedVehicle[]
  spawnSimulatedVehicle: (
    category: VehicleCategory,
    dimensions?: VehicleDimensions,
    regNumber?: string,
    color?: string,
    simulateMismatch?: boolean,
    overrideSlotId?: string
  ) => Promise<{ success: boolean; vehicle?: SimulatedVehicle; error?: string }>
  startVehicleMovement: (vehicleId: string) => void
  pauseVehicleMovement: (vehicleId: string) => void
  resumeVehicleMovement: (vehicleId: string) => void
  resetVehicleMovement: (vehicleId: string) => void
  stepVehicleMovement: (vehicleId: string, deltaProgress: number) => void
  confirmVehicleArrivalManually: (vehicleId: string) => void
  triggerVehicleExit: (vehicleId: string) => void
  departVehicleInstantly: (vehicleId: string) => void
  departAllVehicles: () => void
  clearSimulatedVehicles: () => void
  spawnMultiVehicleScenario: (count?: number) => Promise<Array<{ success: boolean; vehicle?: SimulatedVehicle; error?: string }>>

  // Supabase Database Integration & Realtime Sync
  isSupabaseConnected: boolean
  syncWithSupabase: () => Promise<void>
  subscribeToRealtimeChannel: () => (() => void)
}

// Helpers for localStorage sync
function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as T
    return parsed
  } catch (e) {
    console.warn(`Failed to read from localStorage [${key}]:`, e)
    return fallback
  }
}

function saveToStorage<T>(key: string, data: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(data))
  } catch (e) {
    console.warn(`Failed to save to localStorage [${key}]:`, e)
  }
}

// Ensure full 111-slot initial load matching authoritative CAD blueprint
const initialSlotsLoaded = (() => {
  const stored = loadFromStorage<ParkingSlot[]>(STORAGE_KEYS.SLOTS, [])
  if (stored && stored.length === 111) {
    return stored
  }
  if (stored && stored.length > 111) {
    const b1Only = stored.filter(s => s.floorId === 'B1')
    if (b1Only.length === 111) {
      saveToStorage(STORAGE_KEYS.SLOTS, b1Only)
      return b1Only
    }
  }
  const fresh = generateInitialSlots()
  saveToStorage(STORAGE_KEYS.SLOTS, fresh)
  return fresh
})()

export const useParkingStore = create<ParkingState>((set, get) => ({
  floors: MOCK_FLOORS,
  zones: MOCK_ZONES,
  slots: initialSlotsLoaded,
  tickets: loadFromStorage<ParkingTicket[]>(STORAGE_KEYS.TICKETS, INITIAL_MOCK_TICKETS),
  sessions: loadFromStorage<ParkingSession[]>(STORAGE_KEYS.SESSIONS, INITIAL_MOCK_SESSIONS),
  devices: loadFromStorage<ParkingDevice[]>(STORAGE_KEYS.DEVICES, INITIAL_MOCK_DEVICES),
  cameraEvents: loadFromStorage<CameraEvent[]>(STORAGE_KEYS.CAMERA_EVENTS, INITIAL_CAMERA_EVENTS),
  blueprintVersions: loadFromStorage<BlueprintVersion[]>(STORAGE_KEYS.BLUEPRINT_HISTORY, [
    {
      id: 'ver-cad-orig',
      versionName: 'V1.0 - Initial AutoCAD Blueprint Extraction',
      timestamp: new Date().toISOString(),
      notes: 'Initial automated blueprint extraction containing 111 CAD bays',
      totalSlots: 111,
      slotsSnapshot: initialSlotsLoaded,
    }
  ]),
  settings: loadFromStorage<SystemSettings>(STORAGE_KEYS.SETTINGS, DEFAULT_SYSTEM_SETTINGS),
  activeTicketId: loadFromStorage<string | null>(STORAGE_KEYS.RECENT_TICKET_ID, null),
  lastAllocationResult: null,
  todayEntriesCount: 38,
  todayExitsCount: 19,
  simulatedVehicles: [],
  isSupabaseConnected: isSupabaseConfigured(),

  requestAllocation: async (category, dimensions, regNumber, options) => {
    // Acquire concurrency mutex lock
    const releaseLock = await acquireAllocationLock()

    try {
      const state = get()
      const result = allocateParkingSlot(
        category,
        dimensions,
        state.slots,
        state.floors,
        state.settings.allocation,
        options?.hasEv || false,
        options?.isAccessible || false
      )

      set({ lastAllocationResult: result })

      if (!result.success || !result.assignedSlot) {
        return {
          success: false,
          error: result.failureReason || 'No suitable parking bay found',
        }
      }

      const assignedSlot = result.assignedSlot
      const ticketId = `tkt-${Date.now()}`
      const sessionId = `PS-${Math.floor(10000 + Math.random() * 90000)}`
      const ticketNum = `TKT-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`
      const token = `tk_${Math.random().toString(36).substring(2, 10)}${Math.random().toString(36).substring(2, 6)}`
      const entryTime = new Date().toISOString()
      const rawPlate = (regNumber && regNumber.trim()) ? regNumber.trim() : `IND-${Math.floor(1000 + Math.random() * 9000)}`
      const regFormatted = normalizePlate(rawPlate) || rawPlate.toUpperCase()

      // Asynchronously register in vehicle service and session state machine
      vehicleService.registerOrGetVehicle({
        organizationId: '00000000-0000-0000-0000-000000000001',
        registrationNumber: regFormatted,
        categoryId: category,
        lengthMm: dimensions?.length ? Math.round(dimensions.length * 1000) : undefined,
        widthMm: dimensions?.width ? Math.round(dimensions.width * 1000) : undefined,
        heightMm: dimensions?.height ? Math.round(dimensions.height * 1000) : undefined,
      }).catch(err => console.warn('Vehicle async registration info:', err))

      sessionStateMachine.setSession({
        id: sessionId,
        organizationId: '00000000-0000-0000-0000-000000000001',
        facilityId: '00000000-0000-0000-0000-000000000001',
        vehicleId: `veh-${Date.now()}`,
        slotId: assignedSlot.id,
        slotCode: assignedSlot.id,
        currentState: 'ALLOCATED',
        entryTime,
        allocatedAt: entryTime,
        ticketToken: token,
      })

      const newTicket: ParkingTicket = {
        id: ticketId,
        ticketNumber: ticketNum,
        token,
        vehicleCategory: category,
        registrationNumber: regFormatted,
        floorId: assignedSlot.floorId,
        zoneId: assignedSlot.zoneId,
        slotId: assignedSlot.id,
        entryTime,
        feeAmount: state.settings.pricing.baseHourlyRate * (state.settings.pricing.hourlyRateMultipliers[category] || 1),
        status: 'ACTIVE_RESERVED',
        allocationReason: result.allocationReason || 'Assigned via Intelligent Allocation Engine',
        qrUrl: `/customer/ticket/${token}`,
        paymentStatus: 'UNPAID',
      }

      const newSession: ParkingSession = {
        id: sessionId,
        ticketId,
        token,
        vehicleId: `veh-${Date.now()}`,
        registrationNumber: regFormatted,
        vehicleCategory: category,
        allocatedSlotId: assignedSlot.id,
        entryTimestamp: entryTime,
        allocationTimestamp: entryTime,
        status: 'ALLOCATED',
        associatedCameraId: assignedSlot.associatedCameraId || 'CAM-01',
        verificationConfidence: 95.0,
        timeline: [
          {
            id: `evt-${Date.now()}`,
            timestamp: entryTime,
            state: 'ALLOCATED',
            description: `Vehicle arrived at INGRESO Gate. Allocated Slot ${assignedSlot.id} (Bay #${assignedSlot.slotNumber})`,
            source: 'CAM-01',
            confidence: 95.0,
          }
        ]
      }

      // Atomically transition assigned slot to RESERVED
      const updatedSlots = state.slots.map(s => {
        if (s.id === assignedSlot.id) {
          return {
            ...s,
            status: 'RESERVED' as ParkingSlotStatus,
            currentTicketId: ticketId,
            currentSessionId: sessionId,
            currentVehicleReg: regFormatted,
            currentVehicleCategory: category,
            lastStatusChangeTime: entryTime,
          }
        }
        return s
      })

      const updatedTickets = [newTicket, ...state.tickets]
      const updatedSessions = [newSession, ...state.sessions]
      const nextEntriesCount = state.todayEntriesCount + 1

      saveToStorage(STORAGE_KEYS.SLOTS, updatedSlots)
      saveToStorage(STORAGE_KEYS.TICKETS, updatedTickets)
      saveToStorage(STORAGE_KEYS.SESSIONS, updatedSessions)
      saveToStorage(STORAGE_KEYS.RECENT_TICKET_ID, ticketId)

      set({
        slots: updatedSlots,
        tickets: updatedTickets,
        sessions: updatedSessions,
        activeTicketId: ticketId,
        todayEntriesCount: nextEntriesCount,
      })

      eventBus.publish('SLOT_ALLOCATED', { slotId: assignedSlot.id, ticketId, floorId: assignedSlot.floorId, zoneId: assignedSlot.zoneId }, 'ALLOCATION_ENGINE')
      eventBus.publish('TICKET_GENERATED', { ticket: newTicket }, 'KIOSK')
      eventBus.publish('VEHICLE_ENTERED', { regNumber: regFormatted, category, slotId: assignedSlot.id }, 'GATE_SENSOR')

      return {
        success: true,
        ticket: newTicket,
        session: newSession,
      }
    } finally {
      releaseLock()
    }
  },

  confirmVehicleParked: (slotId, ticketId) => {
    const state = get()
    const now = new Date().toISOString()

    const updatedSlots = state.slots.map(s => {
      if (s.id === slotId) {
        return {
          ...s,
          status: 'OCCUPIED' as ParkingSlotStatus,
          lastStatusChangeTime: now,
        }
      }
      return s
    })

    const targetTicketId = ticketId || state.slots.find(s => s.id === slotId)?.currentTicketId

    const updatedTickets = state.tickets.map(t => {
      if (t.id === targetTicketId || t.slotId === slotId) {
        return {
          ...t,
          status: 'ACTIVE_PARKED' as const,
          parkedTime: now,
        }
      }
      return t
    })

    const updatedSessions = state.sessions.map(sess => {
      if (sess.allocatedSlotId === slotId || sess.ticketId === targetTicketId) {
        return {
          ...sess,
          status: 'OCCUPIED_CONFIRMED' as ParkingSessionStatus,
          confirmationTimestamp: now,
          timeline: [
            ...sess.timeline,
            {
              id: `evt-${Date.now()}`,
              timestamp: now,
              state: 'OCCUPIED_CONFIRMED' as ParkingSessionStatus,
              description: `Vehicle confirmed parked in slot ${slotId}.`,
              source: sess.associatedCameraId || 'OVERHEAD_SENSOR',
              confidence: 99.0,
            }
          ]
        }
      }
      return sess
    })

    saveToStorage(STORAGE_KEYS.SLOTS, updatedSlots)
    saveToStorage(STORAGE_KEYS.TICKETS, updatedTickets)
    saveToStorage(STORAGE_KEYS.SESSIONS, updatedSessions)

    set({ slots: updatedSlots, tickets: updatedTickets, sessions: updatedSessions })
    eventBus.publish('SLOT_OCCUPIED', { slotId, ticketId: targetTicketId, timestamp: now }, 'OVERHEAD_SENSOR')
  },

  processVehicleExit: (tokenOrId, paymentMethod = 'FASTAG') => {
    const state = get()
    const ticket = state.tickets.find(t => t.id === tokenOrId || t.token === tokenOrId || t.ticketNumber === tokenOrId)

    if (!ticket) {
      return { success: false, fee: 0, duration: 0, error: 'Ticket not found in active database' }
    }

    if (ticket.status === 'COMPLETED_PAID') {
      return { success: false, fee: ticket.feeAmount, duration: ticket.durationMinutes || 0, error: 'Ticket already completed.' }
    }

    const exitTime = new Date().toISOString()
    const feeCalculation = calculateParkingFee(ticket.entryTime, exitTime, ticket.vehicleCategory, state.settings.pricing)

    // Update ticket
    const updatedTickets = state.tickets.map(t => {
      if (t.id === ticket.id) {
        return {
          ...t,
          status: 'COMPLETED_PAID' as const,
          exitTime,
          durationMinutes: feeCalculation.durationMinutes,
          feeAmount: feeCalculation.calculatedFee,
          paymentStatus: 'PAID' as const,
          paymentMethod,
        }
      }
      return t
    })

    // Step 1: Transition slot to RELEASING
    const releasingSlots = state.slots.map(s => {
      if (s.id === ticket.slotId) {
        return {
          ...s,
          status: 'RELEASING' as ParkingSlotStatus,
          lastStatusChangeTime: exitTime,
        }
      }
      return s
    })

    // Update session
    const updatedSessions = state.sessions.map(sess => {
      if (sess.ticketId === ticket.id || sess.allocatedSlotId === ticket.slotId) {
        return {
          ...sess,
          status: 'SESSION_COMPLETED' as ParkingSessionStatus,
          exitTimestamp: exitTime,
          completedTimestamp: exitTime,
          timeline: [
            ...sess.timeline,
            {
              id: `evt-${Date.now()}`,
              timestamp: exitTime,
              state: 'SESSION_COMPLETED' as ParkingSessionStatus,
              description: `Payment confirmed via ${paymentMethod}. Exited through SALIDA Gate.`,
              source: 'CAM-06',
              confidence: 99.5,
            }
          ]
        }
      }
      return sess
    })

    const nextExitsCount = state.todayExitsCount + 1

    saveToStorage(STORAGE_KEYS.SLOTS, releasingSlots)
    saveToStorage(STORAGE_KEYS.TICKETS, updatedTickets)
    saveToStorage(STORAGE_KEYS.SESSIONS, updatedSessions)

    set({
      slots: releasingSlots,
      tickets: updatedTickets,
      sessions: updatedSessions,
      todayExitsCount: nextExitsCount,
    })

    eventBus.publish('VEHICLE_EXITED', { ticketId: ticket.id, slotId: ticket.slotId, fee: feeCalculation.calculatedFee }, 'EXIT_GATE')

    // Step 2: Automatically release slot to FREE after delay
    setTimeout(() => {
      const currentState = get()
      const freedSlots = currentState.slots.map(s => {
        if (s.id === ticket.slotId) {
          return {
            ...s,
            status: 'FREE' as ParkingSlotStatus,
            currentTicketId: null,
            currentSessionId: null,
            currentVehicleReg: null,
            currentVehicleCategory: null,
            lastStatusChangeTime: new Date().toISOString(),
          }
        }
        return s
      })
      saveToStorage(STORAGE_KEYS.SLOTS, freedSlots)
      set({ slots: freedSlots })
      eventBus.publish('SLOT_RELEASED', { slotId: ticket.slotId }, 'SYSTEM')
    }, 3000)

    return {
      success: true,
      fee: feeCalculation.calculatedFee,
      duration: feeCalculation.durationMinutes,
    }
  },

  cancelTicket: (ticketId) => {
    const state = get()
    const ticket = state.tickets.find(t => t.id === ticketId)
    if (!ticket) return

    const updatedTickets = state.tickets.map(t => (t.id === ticketId ? { ...t, status: 'CANCELLED' as const } : t))
    const updatedSlots = state.slots.map(s => {
      if (s.id === ticket.slotId) {
        return {
          ...s,
          status: 'FREE' as ParkingSlotStatus,
          currentTicketId: null,
          currentSessionId: null,
          currentVehicleReg: null,
          currentVehicleCategory: null,
        }
      }
      return s
    })

    saveToStorage(STORAGE_KEYS.SLOTS, updatedSlots)
    saveToStorage(STORAGE_KEYS.TICKETS, updatedTickets)
    set({ slots: updatedSlots, tickets: updatedTickets })
  },

  updateSlotStatus: (slotId, newStatus, reason) => {
    const state = get()
    const now = new Date().toISOString()
    const updatedSlots = state.slots.map(s => {
      if (s.id === slotId) {
        return {
          ...s,
          status: newStatus,
          isEnabled: newStatus !== 'OUT_OF_SERVICE',
          outOfServiceReason: reason || s.outOfServiceReason,
          lastStatusChangeTime: now,
          ...(newStatus === 'FREE' ? { currentTicketId: null, currentSessionId: null, currentVehicleReg: null, currentVehicleCategory: null } : {})
        }
      }
      return s
    })

    saveToStorage(STORAGE_KEYS.SLOTS, updatedSlots)
    set({ slots: updatedSlots })
    eventBus.publish('SLOT_STATUS_CHANGED', { slotId, newStatus, reason }, 'ADMIN_OVERRIDE')
  },

  addOrUpdateSlot: (slotUpdates) => {
    const state = get()
    const exists = state.slots.some(s => s.id === slotUpdates.id)
    let updatedSlots: ParkingSlot[]

    if (exists) {
      updatedSlots = state.slots.map(s => (s.id === slotUpdates.id ? { ...s, ...slotUpdates } : s))
    } else {
      updatedSlots = [...state.slots, slotUpdates as ParkingSlot]
    }

    saveToStorage(STORAGE_KEYS.SLOTS, updatedSlots)
    set({ slots: updatedSlots })
  },

  deleteSlot: (slotId) => {
    const state = get()
    const updatedSlots = state.slots.filter(s => s.id !== slotId)
    saveToStorage(STORAGE_KEYS.SLOTS, updatedSlots)
    set({ slots: updatedSlots })
  },

  addNewSlot: (newSlot) => {
    const state = get()
    const updatedSlots = [...state.slots, newSlot]
    saveToStorage(STORAGE_KEYS.SLOTS, updatedSlots)
    set({ slots: updatedSlots })
  },

  resetToBlueprint: () => {
    const fresh = generateInitialSlots()
    saveToStorage(STORAGE_KEYS.SLOTS, fresh)
    set({ slots: fresh })
    eventBus.publish('BLUEPRINT_RESET', { totalSlots: fresh.length }, 'MAP_EDITOR')
  },

  publishBlueprintVersion: (versionName, notes = '') => {
    const state = get()
    const newVersion: BlueprintVersion = {
      id: `ver-${Date.now()}`,
      versionName,
      timestamp: new Date().toISOString(),
      notes,
      totalSlots: state.slots.length,
      slotsSnapshot: JSON.parse(JSON.stringify(state.slots)),
    }
    const updatedVersions = [newVersion, ...state.blueprintVersions]
    saveToStorage(STORAGE_KEYS.BLUEPRINT_HISTORY, updatedVersions)
    set({ blueprintVersions: updatedVersions })
  },

  // Simulated Camera Event Ingestion Engine
  ingestCameraEvent: ({ cameraId, cameraName, eventType, detectedPlate, detectedSlotId, confidence, imageUrl, details }) => {
    const state = get()
    const now = new Date().toISOString()
    const eventId = `cam-evt-${Date.now()}`
    const camName = cameraName || state.devices.find(d => d.id === cameraId)?.name || cameraId

    const newEvent: CameraEvent = {
      id: eventId,
      cameraId,
      cameraName: camName,
      eventType,
      detectedPlate,
      detectedSlotId,
      confidence,
      timestamp: now,
      processingStatus: 'PROCESSED',
      imageUrl,
      details,
    }

    let alertRaised = false

    // Business Logic: Vehicle-to-Slot Verification Workflow
    if (eventType === 'OCCUPANCY_CONFIRMED' || eventType === 'PARKING_DETECTED') {
      const targetSlot = state.slots.find(s => s.id === detectedSlotId)
      const activeSession = state.sessions.find(
        sess => sess.allocatedSlotId === detectedSlotId && sess.status !== 'SESSION_COMPLETED'
      )

      if (activeSession) {
        if (activeSession.registrationNumber.toUpperCase() === detectedPlate.toUpperCase()) {
          // Plate matches active allocated session!
          const updatedSessions = state.sessions.map(s => {
            if (s.id === activeSession.id) {
              return {
                ...s,
                status: 'OCCUPIED_CONFIRMED' as ParkingSessionStatus,
                confirmationTimestamp: now,
                verificationConfidence: confidence,
                timeline: [
                  ...s.timeline,
                  {
                    id: `evt-${Date.now()}`,
                    timestamp: now,
                    state: 'OCCUPIED_CONFIRMED' as ParkingSessionStatus,
                    description: `ANPR camera ${cameraId} confirmed plate ${detectedPlate}. Occupancy confirmed.`,
                    source: cameraId,
                    confidence,
                  }
                ]
              }
            }
            return s
          })

          const updatedSlots = state.slots.map(sl => {
            if (sl.id === detectedSlotId) {
              return {
                ...sl,
                status: 'OCCUPIED' as ParkingSlotStatus,
                lastStatusChangeTime: now,
              }
            }
            return sl
          })

          saveToStorage(STORAGE_KEYS.SESSIONS, updatedSessions)
          saveToStorage(STORAGE_KEYS.SLOTS, updatedSlots)
          set({ sessions: updatedSessions, slots: updatedSlots })
        } else {
          // Identity Mismatch Alert!
          alertRaised = true
          newEvent.processingStatus = 'FLAGGED'
          newEvent.details = `ALERT: Identity Mismatch! Expected ${activeSession.registrationNumber}, detected ${detectedPlate} at ${detectedSlotId}.`

          const updatedSessions = state.sessions.map(s => {
            if (s.id === activeSession.id) {
              return {
                ...s,
                status: 'IDENTITY_MISMATCH' as ParkingSessionStatus,
                identityMismatchReason: `Detected plate [${detectedPlate}] does not match ticket [${activeSession.registrationNumber}]`,
                timeline: [
                  ...s.timeline,
                  {
                    id: `evt-${Date.now()}`,
                    timestamp: now,
                    state: 'IDENTITY_MISMATCH' as ParkingSessionStatus,
                    description: `MISMATCH: Camera detected ${detectedPlate} instead of allocated ${activeSession.registrationNumber}`,
                    source: cameraId,
                    confidence,
                  }
                ]
              }
            }
            return s
          })

          const updatedSlots = state.slots.map(sl => {
            if (sl.id === detectedSlotId) {
              return {
                ...sl,
                status: 'PENDING_VERIFICATION' as ParkingSlotStatus,
                lastStatusChangeTime: now,
              }
            }
            return sl
          })

          saveToStorage(STORAGE_KEYS.SESSIONS, updatedSessions)
          saveToStorage(STORAGE_KEYS.SLOTS, updatedSlots)
          set({ sessions: updatedSessions, slots: updatedSlots })
          eventBus.publish('CAMERA_ALERT', { slotId: detectedSlotId, detectedPlate, expectedPlate: activeSession.registrationNumber }, cameraId)
        }
      } else {
        // Unexpected vehicle in slot without active allocation
        const updatedSlots = state.slots.map(sl => {
          if (sl.id === detectedSlotId) {
            return {
              ...sl,
              status: 'PENDING_VERIFICATION' as ParkingSlotStatus,
              currentVehicleReg: detectedPlate,
              lastStatusChangeTime: now,
            }
          }
          return sl
        })
        saveToStorage(STORAGE_KEYS.SLOTS, updatedSlots)
        set({ slots: updatedSlots })
      }
    } else if (eventType === 'APPROACHING_SLOT') {
      const activeSession = state.sessions.find(
        sess => sess.allocatedSlotId === detectedSlotId && sess.status === 'ALLOCATED'
      )
      if (activeSession) {
        const updatedSessions = state.sessions.map(s => {
          if (s.id === activeSession.id) {
            return {
              ...s,
              status: 'APPROACHING' as ParkingSessionStatus,
              approachingTimestamp: now,
              timeline: [
                ...s.timeline,
                {
                  id: `evt-${Date.now()}`,
                  timestamp: now,
                  state: 'APPROACHING' as ParkingSessionStatus,
                  description: `Vehicle tracked moving along driving lane towards slot ${detectedSlotId}.`,
                  source: cameraId,
                  confidence,
                }
              ]
            }
          }
          return s
        })
        saveToStorage(STORAGE_KEYS.SESSIONS, updatedSessions)
        set({ sessions: updatedSessions })
      }
    } else if (eventType === 'EXIT_DETECTED') {
      const activeSession = state.sessions.find(
        sess => sess.registrationNumber.toUpperCase() === detectedPlate.toUpperCase() && sess.status !== 'SESSION_COMPLETED'
      )
      if (activeSession) {
        get().processVehicleExit(activeSession.ticketId, 'FASTAG')
      }
    }

    const updatedEvents = [newEvent, ...state.cameraEvents.slice(0, 99)]
    saveToStorage(STORAGE_KEYS.CAMERA_EVENTS, updatedEvents)
    set({ cameraEvents: updatedEvents })

    return { success: true, event: newEvent, alertRaised }
  },

  verifySessionManually: (sessionId, verifiedSlotId, operatorName = 'Operator Override') => {
    const state = get()
    const now = new Date().toISOString()
    const session = state.sessions.find(s => s.id === sessionId)
    if (!session) return

    const targetSlotId = verifiedSlotId || session.allocatedSlotId

    const updatedSessions = state.sessions.map(s => {
      if (s.id === sessionId) {
        return {
          ...s,
          status: 'OCCUPIED_CONFIRMED' as ParkingSessionStatus,
          confirmationTimestamp: now,
          manualVerifiedBy: operatorName,
          timeline: [
            ...s.timeline,
            {
              id: `evt-${Date.now()}`,
              timestamp: now,
              state: 'OCCUPIED_CONFIRMED' as ParkingSessionStatus,
              description: `Manually verified and confirmed by ${operatorName}`,
              source: 'MANUAL_OPERATOR',
            }
          ]
        }
      }
      return s
    })

    const updatedSlots = state.slots.map(sl => {
      if (sl.id === targetSlotId) {
        return {
          ...sl,
          status: 'OCCUPIED' as ParkingSlotStatus,
          currentVehicleReg: session.registrationNumber,
          lastStatusChangeTime: now,
        }
      }
      return sl
    })

    saveToStorage(STORAGE_KEYS.SESSIONS, updatedSessions)
    saveToStorage(STORAGE_KEYS.SLOTS, updatedSlots)
    set({ sessions: updatedSessions, slots: updatedSlots })
  },

  reassignSessionSlot: (sessionId, newSlotId) => {
    const state = get()
    const now = new Date().toISOString()
    const session = state.sessions.find(s => s.id === sessionId)
    if (!session) return { success: false, error: 'Session not found' }

    const newSlot = state.slots.find(s => s.id === newSlotId)
    if (!newSlot || newSlot.status !== 'FREE') {
      return { success: false, error: 'Target slot is not free or available' }
    }

    const oldSlotId = session.allocatedSlotId

    const updatedSlots = state.slots.map(s => {
      if (s.id === oldSlotId) {
        return {
          ...s,
          status: 'FREE' as ParkingSlotStatus,
          currentTicketId: null,
          currentSessionId: null,
          currentVehicleReg: null,
          currentVehicleCategory: null,
        }
      }
      if (s.id === newSlotId) {
        return {
          ...s,
          status: 'RESERVED' as ParkingSlotStatus,
          currentTicketId: session.ticketId,
          currentSessionId: session.id,
          currentVehicleReg: session.registrationNumber,
          currentVehicleCategory: session.vehicleCategory,
          lastStatusChangeTime: now,
        }
      }
      return s
    })

    const updatedSessions = state.sessions.map(s => {
      if (s.id === sessionId) {
        return {
          ...s,
          allocatedSlotId: newSlotId,
          timeline: [
            ...s.timeline,
            {
              id: `evt-${Date.now()}`,
              timestamp: now,
              state: s.status,
              description: `Administrator reassigned slot from ${oldSlotId} to ${newSlotId}`,
              source: 'MANUAL_OPERATOR',
            }
          ]
        }
      }
      return s
    })

    saveToStorage(STORAGE_KEYS.SLOTS, updatedSlots)
    saveToStorage(STORAGE_KEYS.SESSIONS, updatedSessions)
    set({ slots: updatedSlots, sessions: updatedSessions })

    return { success: true }
  },

  completeSession: (sessionId) => {
    const state = get()
    const session = state.sessions.find(s => s.id === sessionId)
    if (!session) return
    get().processVehicleExit(session.ticketId, 'CARD')
  },

  updateDeviceStatus: (deviceId, status, errorDetails) => {
    const state = get()
    const updatedDevices = state.devices.map(d => {
      if (d.id === deviceId) {
        return {
          ...d,
          status,
          errorDetails: errorDetails || (status === 'ONLINE' ? undefined : d.errorDetails),
          lastHeartbeat: new Date().toISOString(),
        }
      }
      return d
    })
    saveToStorage(STORAGE_KEYS.DEVICES, updatedDevices)
    set({ devices: updatedDevices })
  },

  updateSettings: (newSettings) => {
    const state = get()
    const merged = { ...state.settings, ...newSettings }
    saveToStorage(STORAGE_KEYS.SETTINGS, merged)
    set({ settings: merged })
  },

  setActiveTicketId: (ticketId) => {
    saveToStorage(STORAGE_KEYS.RECENT_TICKET_ID, ticketId)
    set({ activeTicketId: ticketId })
  },

  resetEnvironment: () => {
    localStorage.removeItem(STORAGE_KEYS.SLOTS)
    localStorage.removeItem(STORAGE_KEYS.TICKETS)
    localStorage.removeItem(STORAGE_KEYS.SESSIONS)
    localStorage.removeItem(STORAGE_KEYS.DEVICES)
    localStorage.removeItem(STORAGE_KEYS.CAMERA_EVENTS)
    localStorage.removeItem(STORAGE_KEYS.SETTINGS)
    localStorage.removeItem(STORAGE_KEYS.RECENT_TICKET_ID)

    const freshSlots = generateInitialSlots()
    set({
      slots: freshSlots,
      tickets: INITIAL_MOCK_TICKETS,
      sessions: INITIAL_MOCK_SESSIONS,
      devices: INITIAL_MOCK_DEVICES,
      cameraEvents: INITIAL_CAMERA_EVENTS,
      settings: DEFAULT_SYSTEM_SETTINGS,
      activeTicketId: null,
      lastAllocationResult: null,
      todayEntriesCount: 38,
      todayExitsCount: 19,
    })
  },

  getSlotById: (slotId) => get().slots.find(s => s.id === slotId),
  getTicketByToken: (token) => get().tickets.find(t => t.token === token),
  getTicketById: (id) => get().tickets.find(t => t.id === id),
  getSessionById: (id) => get().sessions.find(s => s.id === id),
  getActiveSessionForSlot: (slotId) => get().sessions.find(s => s.allocatedSlotId === slotId && s.status !== 'SESSION_COMPLETED'),
  getActiveTicketForSlot: (slotId) => get().tickets.find(t => t.slotId === slotId && t.status !== 'COMPLETED_PAID' && t.status !== 'CANCELLED'),

  spawnSimulatedVehicle: async (category, dimensions, regNumber, color, simulateMismatch, overrideSlotId) => {
    const actualDims = dimensions || VEHICLE_CATEGORY_CONFIGS[category].defaultDimensions
    const actualReg = (regNumber && regNumber.trim()) ? regNumber.trim().toUpperCase() : `KA-04-SIM-${Math.floor(1000 + Math.random() * 9000)}`
    const colorsList = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#f97316']
    const actualColor = color || colorsList[Math.floor(Math.random() * colorsList.length)]

    let slot: ParkingSlot | undefined
    let ticketId: string
    let sessionId: string | undefined

    if (overrideSlotId) {
      slot = get().slots.find(s => s.id === overrideSlotId || s.slotNumber === overrideSlotId)
      if (!slot) {
        return { success: false, error: `Requested bay ${overrideSlotId} not found in state` }
      }
      ticketId = `tkt-sim-${Date.now()}-${Math.floor(Math.random() * 1000)}`
      sessionId = `PS-SIM-${Date.now()}`
      get().updateSlotStatus(slot.id, 'RESERVED')
    } else {
      // Request allocation using standard engine
      const allocRes = await get().requestAllocation(category, actualDims, actualReg)
      if (!allocRes.success || !allocRes.ticket) {
        return { success: false, error: allocRes.error || 'No compatible parking bay found' }
      }

      slot = get().slots.find(s => s.id === allocRes.ticket!.slotId)
      if (!slot) {
        return { success: false, error: 'Allocated slot not found in state' }
      }
      ticketId = allocRes.ticket.id
      sessionId = allocRes.session?.id
    }

    // Build floor graph and calculate route from INGRESO ENTRY to slot entry node
    const graph = buildFloorGraph(slot.floorId, get().slots)
    const route = findShortestRoute(graph, 'ENTRY', slot.id)

    const initialPos = route && route.nodes.length > 0
      ? { x: route.nodes[0].x, y: route.nodes[0].y, angle: -90 }
      : { x: 645, y: 395, angle: -90 }

    const newSimVehicle: SimulatedVehicle = {
      id: `SIM-V-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      registrationNumber: actualReg,
      category,
      dimensions: actualDims,
      color: actualColor,
      status: 'AT_ENTRY',
      allocatedSlotId: slot.id,
      assignedSlotNumber: slot.slotNumber,
      ticketId,
      sessionId,
      route,
      routeProgress: 0.0,
      currentPos: initialPos,
      speed: 1.0,
      isPaused: false,
      mismatchSimulated: !!simulateMismatch,
      createdAt: new Date().toISOString(),
    }

    set(st => ({
      simulatedVehicles: [...st.simulatedVehicles, newSimVehicle],
    }))

    eventBus.publish('SIM_VEHICLE_SPAWNED', { vehicle: newSimVehicle }, 'SIMULATION_ENGINE')
    return { success: true, vehicle: newSimVehicle }
  },

  startVehicleMovement: (vehicleId: string) => {
    set(st => ({
      simulatedVehicles: st.simulatedVehicles.map(veh =>
        veh.id === vehicleId
          ? { ...veh, isPaused: false, status: veh.status === 'AT_ENTRY' ? 'MOVING_TO_SLOT' : veh.status }
          : veh
      ),
    }))
  },

  pauseVehicleMovement: (vehicleId: string) => {
    set(st => ({
      simulatedVehicles: st.simulatedVehicles.map(veh =>
        veh.id === vehicleId ? { ...veh, isPaused: true } : veh
      ),
    }))
  },

  resumeVehicleMovement: (vehicleId: string) => {
    set(st => ({
      simulatedVehicles: st.simulatedVehicles.map(veh =>
        veh.id === vehicleId ? { ...veh, isPaused: false } : veh
      ),
    }))
  },

  resetVehicleMovement: (vehicleId: string) => {
    set(st => ({
      simulatedVehicles: st.simulatedVehicles.map(veh => {
        if (veh.id !== vehicleId) return veh
        const startNode = veh.route && veh.route.nodes.length > 0 ? veh.route.nodes[0] : { x: 645, y: 395 }
        return {
          ...veh,
          routeProgress: 0.0,
          currentPos: { x: startNode.x, y: startNode.y, angle: -90 },
          status: 'AT_ENTRY',
          isPaused: true,
        }
      }),
    }))
  },

  stepVehicleMovement: (vehicleId: string, deltaProgress: number) => {
    const state = get()
    const v = state.simulatedVehicles.find(item => item.id === vehicleId)
    if (!v || v.isPaused || !v.route || v.route.nodes.length === 0) return

    const nextProgress = Math.min(1.0, v.routeProgress + deltaProgress)
    const nextPos = interpolatePathPosition(v.route.nodes, nextProgress)

    if (nextProgress >= 1.0) {
      if (v.status === 'MOVING_TO_SLOT') {
        const targetSlot = state.slots.find(s => s.id === v.allocatedSlotId)
        const targetCam = targetSlot?.associatedCameraId || 'CAM-01'

        if (v.mismatchSimulated) {
          state.ingestCameraEvent({
            cameraId: targetCam,
            cameraName: `High-Res Bay Camera ${targetCam}`,
            eventType: 'MISMATCH_ALERT',
            detectedPlate: `MISMATCH-${Math.floor(1000 + Math.random() * 9000)}`,
            detectedSlotId: v.allocatedSlotId,
            confidence: 94.2,
            details: `Identity mismatch detected! Unregistered vehicle in Bay #${targetSlot?.slotNumber || v.allocatedSlotId}`
          })
        } else {
          state.ingestCameraEvent({
            cameraId: targetCam,
            cameraName: `High-Res Bay Camera ${targetCam}`,
            eventType: 'OCCUPANCY_CONFIRMED',
            detectedPlate: v.registrationNumber,
            detectedSlotId: v.allocatedSlotId,
            confidence: 98.7,
            details: `Vehicle ${v.registrationNumber} verified and parked in Bay #${targetSlot?.slotNumber || v.allocatedSlotId}`
          })
          state.confirmVehicleParked(v.allocatedSlotId, v.ticketId)
        }

        set(st => ({
          simulatedVehicles: st.simulatedVehicles.map(veh =>
            veh.id === vehicleId
              ? { ...veh, routeProgress: 1.0, currentPos: nextPos, status: 'PARKED', isPaused: true }
              : veh
          ),
        }))
        return
      } else if (v.status === 'MOVING_TO_EXIT') {
        if (v.ticketId) {
          state.processVehicleExit(v.ticketId, 'FASTAG')
        }

        // Immediately release the slot so it can be re-allocated
        if (v.allocatedSlotId) {
          state.updateSlotStatus(v.allocatedSlotId, 'FREE', 'Vehicle completed exit gate clearance')
        }

        set(st => ({
          simulatedVehicles: st.simulatedVehicles.filter(veh => veh.id !== vehicleId),
        }))
        return
      }
    }

    set(st => ({
      simulatedVehicles: st.simulatedVehicles.map(veh =>
        veh.id === vehicleId
          ? { ...veh, routeProgress: nextProgress, currentPos: nextPos }
          : veh
      ),
    }))
  },

  confirmVehicleArrivalManually: (vehicleId: string) => {
    const state = get()
    const v = state.simulatedVehicles.find(item => item.id === vehicleId)
    if (!v) return

    const lastNode = v.route && v.route.nodes.length > 0 ? v.route.nodes[v.route.nodes.length - 1] : { x: 0, y: 0 }
    const finalPos = { x: lastNode.x, y: lastNode.y, angle: 0 }
    const targetSlot = state.slots.find(s => s.id === v.allocatedSlotId)
    const targetCam = targetSlot?.associatedCameraId || 'CAM-01'

    state.ingestCameraEvent({
      cameraId: targetCam,
      eventType: 'OCCUPANCY_CONFIRMED',
      detectedPlate: v.registrationNumber,
      detectedSlotId: v.allocatedSlotId,
      confidence: 99.0,
      details: `Operator confirmed arrival for ${v.registrationNumber} in Bay #${targetSlot?.slotNumber || v.allocatedSlotId}`
    })
    state.confirmVehicleParked(v.allocatedSlotId, v.ticketId)

    set(st => ({
      simulatedVehicles: st.simulatedVehicles.map(veh =>
        veh.id === vehicleId
          ? { ...veh, routeProgress: 1.0, currentPos: finalPos, status: 'PARKED', isPaused: true }
          : veh
      ),
    }))
  },

  triggerVehicleExit: (vehicleId: string) => {
    const state = get()
    const v = state.simulatedVehicles.find(item => item.id === vehicleId)
    if (!v || v.status !== 'PARKED') return

    const slot = state.slots.find(s => s.id === v.allocatedSlotId)
    if (!slot) return

    const graph = buildFloorGraph(slot.floorId, state.slots)
    const exitRoute = findShortestRoute(graph, slot.id, 'EXIT')
    if (!exitRoute || exitRoute.nodes.length === 0) return

    const initialPos = { x: exitRoute.nodes[0].x, y: exitRoute.nodes[0].y, angle: 90 }

    set(st => ({
      simulatedVehicles: st.simulatedVehicles.map(veh =>
        veh.id === vehicleId
          ? {
            ...veh,
            route: exitRoute,
            routeProgress: 0.0,
            currentPos: initialPos,
            status: 'MOVING_TO_EXIT',
            isPaused: false,
          }
          : veh
      ),
    }))
  },

  departVehicleInstantly: (vehicleId: string) => {
    const state = get()
    const v = state.simulatedVehicles.find(item => item.id === vehicleId)
    if (!v) return

    // Immediately free the associated slot
    const freedSlots = state.slots.map(s => {
      if (s.id === v.allocatedSlotId) {
        return {
          ...s,
          status: 'FREE' as ParkingSlotStatus,
          currentTicketId: null,
          currentSessionId: null,
          currentVehicleReg: null,
          currentVehicleCategory: null,
          lastStatusChangeTime: new Date().toISOString(),
        }
      }
      return s
    })

    saveToStorage(STORAGE_KEYS.SLOTS, freedSlots)

    set(st => ({
      slots: freedSlots,
      simulatedVehicles: st.simulatedVehicles.filter(veh => veh.id !== vehicleId),
    }))

    eventBus.publish('SLOT_RELEASED', { slotId: v.allocatedSlotId, vehiclePlate: v.registrationNumber }, 'SIMULATION_CONTROLLER')
  },

  departAllVehicles: () => {
    const state = get()
    const allocatedSlotIds = new Set(state.simulatedVehicles.map(v => v.allocatedSlotId))

    const freedSlots = state.slots.map(s => {
      if (allocatedSlotIds.has(s.id) || s.status === 'RESERVED' || s.status === 'OCCUPIED' || s.status === 'RELEASING') {
        return {
          ...s,
          status: 'FREE' as ParkingSlotStatus,
          currentTicketId: null,
          currentSessionId: null,
          currentVehicleReg: null,
          currentVehicleCategory: null,
          lastStatusChangeTime: new Date().toISOString(),
        }
      }
      return s
    })

    saveToStorage(STORAGE_KEYS.SLOTS, freedSlots)

    set({
      slots: freedSlots,
      simulatedVehicles: [],
    })

    eventBus.publish('SLOT_STATUS_CHANGED', { count: state.simulatedVehicles.length }, 'SIMULATION_CONTROLLER')
  },

  clearSimulatedVehicles: () => {
    const state = get()
    const allocatedSlotIds = new Set(state.simulatedVehicles.map(v => v.allocatedSlotId))
    const freedSlots = state.slots.map(s => {
      if (allocatedSlotIds.has(s.id)) {
        return {
          ...s,
          status: 'FREE' as ParkingSlotStatus,
          currentTicketId: null,
          currentSessionId: null,
          currentVehicleReg: null,
          currentVehicleCategory: null,
          lastStatusChangeTime: new Date().toISOString(),
        }
      }
      return s
    })
    saveToStorage(STORAGE_KEYS.SLOTS, freedSlots)
    set({
      slots: freedSlots,
      simulatedVehicles: [],
    })
  },

  spawnMultiVehicleScenario: async (count = 5) => {
    const categories: VehicleCategory[] = ['SEDAN', 'FULLSIZE_SUV', 'COMPACT_CAR', 'HATCHBACK', 'TWO_WHEELER']
    const colors = ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6']
    const plates = ['KA-04-A-1101', 'MH-12-B-2202', 'DL-01-C-3303', 'TN-07-D-4404', 'AP-09-E-5505']

    const spawns = []
    const targetCount = Math.min(count, 5)

    for (let i = 0; i < targetCount; i++) {
      spawns.push(
        get().spawnSimulatedVehicle(
          categories[i % categories.length],
          undefined,
          plates[i],
          colors[i],
          i === 4
        )
      )
    }

    const results = await Promise.all(spawns)
    return results
  },

  syncWithSupabase: async () => {
    if (!isSupabaseConfigured()) return

    try {
      const { data: dbSlots, error: slotErr } = await supabaseParkingService.fetchSlots()
      if (slotErr || !dbSlots || dbSlots.length === 0) {
        console.warn('[Supabase Sync] Remote table empty or inaccessible, using active memory state:', slotErr?.message)
        return
      }

      // Fetch versioned map elements for geometry
      const { data: elements } = await supabaseParkingService.fetchMapElements()
      const elementGeomMap = new Map()
      if (elements && elements.length > 0) {
        elements.forEach(el => {
          if (el.parking_slot_id) {
            elementGeomMap.set(el.parking_slot_id, el.geometry)
          }
        })
      }

      const state = get()
      const mergedSlots = dbSlots.map(dbSlot => {
        const local = state.slots.find(s => s.id === dbSlot.slot_code || s.slotNumber === dbSlot.slot_number)
        const geom = elementGeomMap.get(dbSlot.id) || local?.coordinates || {
          x: 100, y: 100, width: 21, height: 41, orientation: 'V'
        }

        return {
          id: dbSlot.slot_code,
          uuid: dbSlot.id,
          floorId: 'B1' as const,
          zoneId: dbSlot.zone_id || 'ZONE_NORTH',
          rowId: (dbSlot.row_code || 'ROW_N') as any,
          slotNumber: dbSlot.slot_number,
          type: (dbSlot.slot_type || 'STANDARD') as any,
          supportedCategories: (dbSlot.supported_vehicle_categories || ['SEDAN']) as any,
          dimensions: {
            length: dbSlot.length_mm / 1000,
            width: dbSlot.width_mm / 1000,
            height: dbSlot.height_clearance_mm / 1000,
          },
          status: mapDbStatusToFrontend(dbSlot.current_status),
          isEnabled: dbSlot.is_enabled,
          isAccessible: dbSlot.is_accessible,
          hasEvCharging: dbSlot.has_ev_charging,
          currentTicketId: local?.currentTicketId,
          currentSessionId: dbSlot.active_session_id || local?.currentSessionId,
          currentVehicleReg: local?.currentVehicleReg,
          coordinates: geom,
          entryDistanceMeters: dbSlot.entry_distance_meters || 15.0,
          lastStatusChangeTime: dbSlot.updated_at || new Date().toISOString(),
        } as ParkingSlot
      })

      if (mergedSlots.length > 0) {
        saveToStorage(STORAGE_KEYS.SLOTS, mergedSlots)
        set({ slots: mergedSlots, isSupabaseConnected: true })
        console.log(`[Supabase Sync] Successfully synchronized ${mergedSlots.length} bays from Supabase!`)
      }
    } catch (err) {
      console.warn('[Supabase Sync Error]:', err)
    }
  },

  subscribeToRealtimeChannel: () => {
    const orgId = import.meta.env.VITE_DEFAULT_ORGANIZATION_ID || '00000000-0000-0000-0000-000000000001'
    const facilityId = import.meta.env.VITE_DEFAULT_FACILITY_ID || '00000000-0000-0000-0000-000000000002'
    const floorId = import.meta.env.VITE_DEFAULT_FLOOR_ID || '00000000-0000-0000-0000-000000000003'

    const unsubscribe = supabaseParkingService.subscribeToFloorBroadcast(
      orgId,
      facilityId,
      floorId,
      (event, payload) => {
        console.log(`[Realtime Broadcast Received] ${event}:`, payload)
        if (event === 'parking.slot.updated' && payload?.slotId && payload?.status) {
          get().updateSlotStatus(payload.slotId, payload.status, 'Realtime Broadcast')
        }
      }
    )

    return unsubscribe
  },
}))
