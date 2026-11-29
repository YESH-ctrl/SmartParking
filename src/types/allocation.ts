import { VehicleCategory } from './vehicle'
import { ParkingSlotType, ParkingSlotStatus } from './parking'

export type SessionState =
  | 'CREATED'
  | 'VEHICLE_IDENTIFIED'
  | 'ALLOCATED'
  | 'APPROACHING'
  | 'PARKING_DETECTED'
  | 'OCCUPIED_CONFIRMED'
  | 'VERIFICATION_REQUIRED'
  | 'EXIT_DETECTED'
  | 'COMPLETED'
  | 'CANCELLED'

export type CompatibilityRejectionReason =
  | 'VEHICLE_TOO_LONG'
  | 'VEHICLE_TOO_WIDE'
  | 'VEHICLE_TOO_TALL'
  | 'CATEGORY_NOT_SUPPORTED'
  | 'SLOT_UNAVAILABLE'
  | 'SLOT_DISABLED'
  | 'ROUTE_UNAVAILABLE'
  | 'SLOT_RESTRICTED'

export interface VehicleRecord {
  id: string // Permanent UUID
  organizationId: string
  registrationNumber: string
  normalizedPlate: string
  categoryId: string
  lengthMm: number
  widthMm: number
  heightMm: number
  metadata?: Record<string, any>
  createdAt?: string
  updatedAt?: string
}

export interface CompatibilityEvaluation {
  isCompatible: boolean
  vehicleId?: string
  slotId: string
  slotCode: string
  rejectionReasons: CompatibilityRejectionReason[]
  vehicleDimensionsMm: {
    length: number
    width: number
    height: number
  }
  slotDimensionsMm: {
    length: number
    width: number
    heightClearance: number
  }
  usableClearanceMm: {
    lengthClearance: number
    widthClearance: number
    heightClearance: number
  }
}

export interface AllocationScoringWeights {
  distanceWeight: number      // e.g. 0.35 (35%)
  snugFitWeight: number       // e.g. 0.25 (25%)
  navigationWeight: number    // e.g. 0.20 (20%)
  zonePreferenceWeight: number// e.g. 0.10 (10%)
  convenienceWeight: number   // e.g. 0.10 (10%)
}

export const DEFAULT_ALLOCATION_WEIGHTS: AllocationScoringWeights = {
  distanceWeight: 0.35,
  snugFitWeight: 0.25,
  navigationWeight: 0.20,
  zonePreferenceWeight: 0.10,
  convenienceWeight: 0.10,
}

export interface IntelligentAllocationRequest {
  organizationId: string
  facilityId: string
  floorId: string
  registrationNumber: string
  vehicleCategory: VehicleCategory
  dimensionsMm: {
    length: number
    width: number
    height: number
  }
  preferredZoneId?: string
  isAccessible?: boolean
  hasEvCharging?: boolean
  idempotencyKey?: string
}

export interface IntelligentAllocationResponse {
  success: boolean
  allocationId?: string
  sessionId: string
  vehicleId: string
  slotUuid: string
  slotId?: string
  slotCode: string
  rowCode: string
  floorId: string
  allocationScore: number
  scoreExplanation: {
    distanceScore: number
    snugFitScore: number
    navigationScore: number
    zoneScore: number
    scarcityPenalty: number
    summary: string
  }
  assignedBayNumber: string
  entryDistanceMeters: number
  reservationExpiresAt: string
  routeNodes?: Array<{ x: number; y: number }>
  failureReason?: string
  diagnostics?: Record<string, any>
}

export interface SessionTransitionRequest {
  sessionId: string
  targetState: SessionState
  source: string // e.g. 'ANPR_CAMERA_CAM01', 'KIOSK_ENTRY', 'OPERATOR_OVERRIDE'
  actor?: string
  metadata?: Record<string, any>
}

export interface SessionTransitionResult {
  success: boolean
  previousState: SessionState
  newState: SessionState
  sessionId: string
  slotId?: string
  slotCode?: string
  error?: string
}

