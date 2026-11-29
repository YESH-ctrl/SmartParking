import { ParkingSlotType } from './parking'
import { VehicleCategory } from './vehicle'

export type BlueprintFormat = 'PNG' | 'JPG' | 'JPEG' | 'SVG' | 'PDF' | 'DXF' | 'DWG'

export type ExtractionConfidence = 
  | 'automatically_detected' 
  | 'requires_review' 
  | 'manually_verified' 
  | 'rejected'

export type MapVersionStatus = 
  | 'draft' 
  | 'processing' 
  | 'review_required' 
  | 'validated' 
  | 'published' 
  | 'archived'

export type MapElementType = 
  | 'parking_slot' 
  | 'driving_lane' 
  | 'obstacle' 
  | 'column' 
  | 'wall' 
  | 'entry_point' 
  | 'exit_point' 
  | 'pedestrian_path' 
  | 'directional_marker' 
  | 'restricted_area'

export interface CoordinateCalibration {
  viewBox: string
  width: number
  height: number
  aspectRatio: number
  coordinateSystem: string
  coordinateUnit: 'PX' | 'MM' | 'M'
  scaleRatioMmPerPx: number
  origin: { x: number; y: number }
  storageUrl?: string
}

export interface ExtractedSlotCandidate {
  slotUuid: string
  slotCode: string
  rowCode: string
  slotNumber: string
  slotType: ParkingSlotType
  supportedCategories: VehicleCategory[]
  coordinates: {
    x: number
    y: number
    width: number
    height: number
    orientation: 'H' | 'V'
    polygonPoints?: string
  }
  dimensionsMm: {
    length: number
    width: number
    heightClearance: number
  }
  confidence: ExtractionConfidence
  confidenceScore: number // 0.0 to 1.0
  isAccessible: boolean
  hasEvCharging: boolean
  entryDistanceMeters: number
  reviewNotes?: string
}

export interface ExtractedMapElement {
  id: string
  elementType: MapElementType
  geometry: {
    x?: number
    y?: number
    width?: number
    height?: number
    points?: string
    d?: string
    radius?: number
    orientation?: 'H' | 'V'
  }
  properties: {
    label?: string
    color?: string
    isObstacle?: boolean
    isOneWay?: boolean
    direction?: string
    flowSpeed?: number
    confidence?: ExtractionConfidence
    [key: string]: any
  }
  displayOrder: number
}

export interface ValidationError {
  code: string
  message: string
  elementId?: string
  slotCode?: string
  severity: 'BLOCKING' | 'WARNING' | 'INFO'
}

export interface ValidationReport {
  isValid: boolean
  totalSlots: number
  verifiedSlots: number
  unverifiedSlots: number
  blockingErrors: ValidationError[]
  warnings: ValidationError[]
  stats: {
    totalAreaPx: number
    slotsAreaPx: number
    lanesCount: number
    obstaclesCount: number
    entryPointsCount: number
    exitPointsCount: number
  }
}

export interface MapVersionMetadata {
  id: string
  parkingMapId: string
  versionNumber: number
  originalBlueprintPath: string
  coordinateSystem: string
  coordinateUnit: string
  calibrationMetadata: CoordinateCalibration
  status: MapVersionStatus
  publishedAt?: string | null
  createdAt: string
  notes?: string
}

