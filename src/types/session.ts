import { VehicleCategory } from './vehicle'

export type ParkingSessionStatus =
  | 'ALLOCATED'
  | 'APPROACHING'
  | 'PARKING_DETECTED'
  | 'OCCUPIED_CONFIRMED'
  | 'IDENTITY_MISMATCH'
  | 'VERIFICATION_REQUIRED'
  | 'EXIT_DETECTED'
  | 'SESSION_COMPLETED'

export interface SessionTimelineEvent {
  id: string
  timestamp: string
  state: ParkingSessionStatus
  description: string
  source: string // e.g. 'CAM-01', 'KIOSK-01', 'CAM-04', 'SYSTEM_ADMIN'
  confidence?: number
}

export interface ParkingSession {
  id: string                   // e.g. 'PS-10021'
  ticketId: string
  token: string
  vehicleId: string
  registrationNumber: string
  vehicleCategory: VehicleCategory
  allocatedSlotId: string
  detectedSlotId?: string
  entryTimestamp: string
  allocationTimestamp: string
  approachingTimestamp?: string
  parkingDetectedTimestamp?: string
  confirmationTimestamp?: string
  exitTimestamp?: string
  completedTimestamp?: string
  status: ParkingSessionStatus
  associatedCameraId?: string
  verificationConfidence?: number
  identityMismatchReason?: string
  manualVerifiedBy?: string
  timeline: SessionTimelineEvent[]
}

export type CameraEventType =
  | 'ENTRY_DETECTED'
  | 'PLATE_RECOGNIZED'
  | 'APPROACHING_SLOT'
  | 'PARKING_DETECTED'
  | 'OCCUPANCY_CONFIRMED'
  | 'DEPARTURE_DETECTED'
  | 'EXIT_DETECTED'
  | 'MISMATCH_ALERT'

export interface CameraEvent {
  id: string
  cameraId: string
  cameraName: string
  eventType: CameraEventType
  detectedPlate: string
  detectedSlotId?: string
  confidence: number // 0-100%
  timestamp: string
  processingStatus: 'PROCESSED' | 'FLAGGED' | 'RESOLVED'
  imageUrl?: string
  details?: string
  associatedSessionId?: string
}

