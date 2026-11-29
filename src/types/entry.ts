import { VehicleCategory } from './vehicle'
import { SessionState } from './allocation'

export type EntryEventType =
  | 'vehicle.approaching'
  | 'vehicle.detected'
  | 'vehicle.identified'
  | 'vehicle.unidentified'
  | 'vehicle.entry.authorized'
  | 'vehicle.entry.denied'
  | 'vehicle.entered'

export interface VehicleEntryEvent {
  id?: string
  organizationId: string
  facilityId: string
  cameraId?: string
  eventType: EntryEventType
  registrationNumber?: string
  vehicleId?: string
  parkingSessionId?: string
  confidence: number
  source: string
  idempotencyKey?: string
  metadata?: Record<string, any>
  eventTimestamp: string
}

export interface ManualVehicleRegistrationInput {
  organizationId: string
  facilityId: string
  floorId: string
  registrationNumber: string
  vehicleCategory: VehicleCategory
  lengthMm?: number
  widthMm?: number
  heightMm?: number
  isAccessible?: boolean
  hasEvCharging?: boolean
  operatorName?: string
  imageUrl?: string
  notes?: string
}

export interface AutomaticVehicleEntryInput {
  organizationId: string
  facilityId: string
  floorId: string
  cameraId: string
  image: string | Blob | File
  manualCategoryOverride?: VehicleCategory
}

export interface EntryProcessResult {
  success: boolean
  sessionId: string
  vehicleId: string
  registrationNumber: string
  allocatedSlotId: string
  allocatedSlotCode: string
  assignedBayNumber: string
  floorId: string
  ticketReference: string
  token: string
  qrUrl: string
  entryTime: string
  confidence: number
  isManualVerificationRequired: boolean
  routeNodes?: Array<{ x: number; y: number }>
  error?: string
}

export type TicketStatus = 'active' | 'expired' | 'revoked' | 'completed'

export interface SecureTicketRecord {
  id: string
  organizationId: string
  facilityId: string
  parkingSessionId: string
  parkingSlotId?: string
  ticketReference: string
  tokenHash: string
  issuedAt: string
  expiresAt?: string
  revokedAt?: string
  ticketStatus: TicketStatus
  metadata?: Record<string, any>
}

export interface TicketValidationResult {
  isValid: boolean
  ticketReference: string
  ticketStatus: TicketStatus
  sessionId?: string
  slotCode?: string
  registrationNumber?: string
  issuedAt?: string
  expiresAt?: string
  rejectionReason?: string
}

export type VerificationOutcome =
  | 'verified_match'
  | 'wrong_vehicle'
  | 'wrong_slot'
  | 'unknown_vehicle'
  | 'low_confidence'
  | 'duplicate_detection'
  | 'manual_review_required'

export interface VehicleToSlotVerificationResult {
  outcome: VerificationOutcome
  isConfirmed: boolean
  sessionId?: string
  assignedSlotCode: string
  detectedSlotCode: string
  expectedRegistration: string
  detectedRegistration: string
  confidence: number
  timestamp: string
  requiresOperatorReview: boolean
  message: string
}

export type CameraType = 'ENTRY_ANPR' | 'EXIT_ANPR' | 'OVERHEAD_OCCUPANCY' | 'SURVEILLANCE'
export type CameraConnectionStatus = 'ONLINE' | 'OFFLINE' | 'DEGRADED' | 'MAINTENANCE'

export interface CameraDeviceRecord {
  id: string
  organizationId: string
  facilityId: string
  floorId: string
  cameraCode: string
  cameraName: string
  cameraType: CameraType
  locationDescription?: string
  connectionStatus: CameraConnectionStatus
  lastHeartbeatAt: string
  configuration?: Record<string, any>
  associatedSlots?: string[] // slot codes
}

