import { VehicleCategory } from './vehicle'

export type ParkingSlotType = 'COMPACT' | 'STANDARD' | 'LARGE' | 'TWO_WHEELER' | 'OVERSIZED'

export type ParkingSlotStatus =
  | 'FREE'
  | 'RESERVED'
  | 'OCCUPIED'
  | 'RELEASING'
  | 'OUT_OF_SERVICE'
  | 'PENDING_VERIFICATION'

export interface SlotDimensions {
  length: number // meters (e.g. 5.0)
  width: number  // meters (e.g. 2.5)
  height: number // max clearance height (e.g. 2.4)
}

export interface Coordinates {
  x: number
  y: number
  width: number
  height: number
  orientation: 'H' | 'V'
  polygonPoints?: string // Optional polygon points "x1,y1 x2,y2 x3,y3 x4,y4"
}

export interface ParkingSlot {
  id: string              // e.g. 'E01', 'N09', 'W38', 'S48', 'CS68', 'CN90' or 'B1-E01'
  uuid?: string           // Permanent Supabase UUID (e.g. 00000000-0000-0000-0002-000000000001)
  floorId: 'B1' | 'B2' | 'B3'
  zoneId: string
  rowId: 'ROW_E' | 'ROW_N' | 'ROW_W' | 'ROW_S' | 'ROW_CS' | 'ROW_CN'
  slotNumber: string      // e.g. '1', '2', ..., '111'
  type: ParkingSlotType
  supportedCategories: VehicleCategory[]
  dimensions: SlotDimensions
  status: ParkingSlotStatus
  isEnabled: boolean
  isAccessible: boolean   // Disability friendly / Handicap
  hasEvCharging: boolean  // Electric vehicle charging station
  currentTicketId?: string | null
  currentSessionId?: string | null
  currentVehicleId?: string | null
  currentVehicleCategory?: VehicleCategory | null
  currentVehicleReg?: string | null
  associatedCameraId?: string
  lastStatusChangeTime: string // ISO timestamp
  coordinates: Coordinates     // SVG canvas positioning (matching 736 x 434 blueprint)
  entryDistanceMeters: number  // Walking/driving distance from floor entry point
  outOfServiceReason?: string
}

export interface ParkingZone {
  id: string
  floorId: 'B1' | 'B2' | 'B3'
  name: string
  colorCode: string
  description: string
  entryDoorDistanceMeters: number
}

export interface ParkingFloor {
  id: 'B1' | 'B2' | 'B3'
  name: string
  levelNumber: number
  maxClearanceHeight: number // Ceiling clearance in meters (e.g. 2.40m)
  totalSlots: number
  zones: string[]
  entryPoint: { x: number; y: number; label: string }
  exitPoint: { x: number; y: number; label: string }
  elevatorPoints: Array<{ x: number; y: number; label: string }>
}

export interface SlotFilterCriteria {
  floorId?: 'B1' | 'B2' | 'B3' | 'ALL'
  zoneId?: string | 'ALL'
  rowId?: string | 'ALL'
  status?: ParkingSlotStatus | 'ALL'
  type?: ParkingSlotType | 'ALL'
  hasEvCharging?: boolean
  isAccessible?: boolean
  search?: string
}

export const DEFAULT_SLOT_TYPE_DIMENSIONS: Record<ParkingSlotType, SlotDimensions> = {
  TWO_WHEELER: { length: 2.30, width: 1.10, height: 2.20 },
  COMPACT: { length: 4.20, width: 2.20, height: 2.40 },
  STANDARD: { length: 5.00, width: 2.50, height: 2.40 },
  LARGE: { length: 5.60, width: 2.80, height: 2.40 },
  OVERSIZED: { length: 6.20, width: 3.00, height: 2.60 },
}
