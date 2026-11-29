import { ExtractedSlotCandidate, ExtractedMapElement, ExtractionConfidence } from '@/types/digitization'
import { coordinateService } from './coordinateCalibration'
import { VehicleCategory } from '@/types/vehicle'
import { ParkingSlotType } from '@/types/parking'

export interface ExtractionResult {
  mapVersionId: string
  floorId: string
  totalDetectedSlots: number
  slotsByRow: Record<string, ExtractedSlotCandidate[]>
  allSlots: ExtractedSlotCandidate[]
  mapElements: ExtractedMapElement[]
  extractionStats: {
    manuallyVerifiedCount: number
    requiresReviewCount: number
    automaticallyDetectedCount: number
    rejectedCount: number
    averageConfidence: number
  }
}

// 111 Master Verified Blueprint Bay Coordinates (AutoCAD reference from Parking_slot.jpeg)
export const VERIFIED_BLUEPRINT_DEFS = [
  // ROW EAST (Slots 1-8)
  { id: 'E08', slotNumber: '8', rowCode: 'ROW_E', rowName: 'East Wall', x: 657, y: 77, width: 41, height: 21, type: 'COMPACT' as ParkingSlotType, isAccessible: false, orientation: 'H' as const, confidence: 0.98 },
  { id: 'E07', slotNumber: '7', rowCode: 'ROW_E', rowName: 'East Wall', x: 657, y: 98, width: 41, height: 20, type: 'COMPACT' as ParkingSlotType, isAccessible: false, orientation: 'H' as const, confidence: 0.98 },
  { id: 'E06', slotNumber: '6', rowCode: 'ROW_E', rowName: 'East Wall', x: 657, y: 118, width: 41, height: 21, type: 'STANDARD' as ParkingSlotType, isAccessible: false, orientation: 'H' as const, confidence: 0.99 },
  { id: 'E05', slotNumber: '5', rowCode: 'ROW_E', rowName: 'East Wall', x: 657, y: 139, width: 41, height: 21, type: 'STANDARD' as ParkingSlotType, isAccessible: false, orientation: 'H' as const, confidence: 0.99 },
  { id: 'E04', slotNumber: '4', rowCode: 'ROW_E', rowName: 'East Wall', x: 657, y: 162, width: 41, height: 27, type: 'LARGE' as ParkingSlotType, isAccessible: true, orientation: 'H' as const, confidence: 1.0 },
  { id: 'E03', slotNumber: '3', rowCode: 'ROW_E', rowName: 'East Wall', x: 657, y: 189, width: 41, height: 27, type: 'LARGE' as ParkingSlotType, isAccessible: true, orientation: 'H' as const, confidence: 1.0 },
  { id: 'E02', slotNumber: '2', rowCode: 'ROW_E', rowName: 'East Wall', x: 657, y: 216, width: 41, height: 21, type: 'STANDARD' as ParkingSlotType, isAccessible: false, orientation: 'H' as const, confidence: 0.99 },
  { id: 'E01', slotNumber: '1', rowCode: 'ROW_E', rowName: 'East Wall', x: 657, y: 237, width: 41, height: 27, type: 'LARGE' as ParkingSlotType, isAccessible: true, orientation: 'H' as const, confidence: 1.0 },

  // ROW NORTH (Slots 9-37)
  ...Array.from({ length: 29 }, (_, i) => {
    const slotNum = 9 + i
    const x = 637 - i * 20
    const code = `N${slotNum < 10 ? '0' + slotNum : slotNum}`
    return {
      id: code,
      slotNumber: String(slotNum),
      rowCode: 'ROW_N',
      rowName: 'North Wall',
      x,
      y: 35,
      width: 20,
      height: 41,
      type: 'STANDARD' as ParkingSlotType,
      isAccessible: false,
      orientation: 'V' as const,
      confidence: 0.99,
    }
  }),

  // ROW WEST (Slots 38-47)
  ...[
    { slotNum: 38, y: 77, h: 21 },
    { slotNum: 39, y: 98, h: 20 },
    { slotNum: 40, y: 118, h: 21 },
    { slotNum: 41, y: 139, h: 21 },
    { slotNum: 42, y: 175, h: 21 },
    { slotNum: 43, y: 196, h: 21 },
    { slotNum: 44, y: 217, h: 21 },
    { slotNum: 45, y: 238, h: 21 },
    { slotNum: 46, y: 259, h: 21 },
    { slotNum: 47, y: 280, h: 21 },
  ].map(item => ({
    id: `W${item.slotNum}`,
    slotNumber: String(item.slotNum),
    rowCode: 'ROW_W',
    rowName: 'West Wall',
    x: 35,
    y: item.y,
    width: 41,
    height: item.h,
    type: 'STANDARD' as ParkingSlotType,
    isAccessible: false,
    orientation: 'H' as const,
    confidence: 0.98,
  })),

  // ROW SOUTH (Slots 48-67)
  ...Array.from({ length: 20 }, (_, i) => {
    const slotNum = 48 + i
    const x = 160 + i * 20.7
    return {
      id: `S${slotNum}`,
      slotNumber: String(slotNum),
      rowCode: 'ROW_S',
      rowName: 'South Wall',
      x: Math.round(x),
      y: 296,
      width: 20,
      height: 41,
      type: 'STANDARD' as ParkingSlotType,
      isAccessible: false,
      orientation: 'V' as const,
      confidence: 0.99,
    }
  }),

  // ROW CENTER SOUTH (Slots 68-89)
  ...Array.from({ length: 22 }, (_, i) => {
    const slotNum = 68 + i
    const x = 575 - i * 20.7
    return {
      id: `CS${slotNum}`,
      slotNumber: String(slotNum),
      rowCode: 'ROW_CS',
      rowName: 'Center South',
      x: Math.round(x),
      y: 197,
      width: 20,
      height: 41,
      type: 'STANDARD' as ParkingSlotType,
      isAccessible: false,
      orientation: 'V' as const,
      confidence: 0.99,
    }
  }),

  // ROW CENTER NORTH (Slots 90-111)
  ...Array.from({ length: 22 }, (_, i) => {
    const slotNum = 90 + i
    const x = 140 + i * 20.7
    return {
      id: `CN${slotNum}`,
      slotNumber: String(slotNum),
      rowCode: 'ROW_CN',
      rowName: 'Center North',
      x: Math.round(x),
      y: 120,
      width: 20,
      height: 41,
      type: 'STANDARD' as ParkingSlotType,
      isAccessible: false,
      orientation: 'V' as const,
      confidence: 0.99,
    }
  }),
]

export class BlueprintExtractorService {
  /**
   * Run deterministic extraction and digitisation pipeline
   */
  extractBlueprint(params: {
    mapVersionId: string
    floorId: string
    confidenceThreshold?: number
  }): ExtractionResult {
    const { mapVersionId, floorId, confidenceThreshold = 0.85 } = params

    const slotsByRow: Record<string, ExtractedSlotCandidate[]> = {
      ROW_E: [],
      ROW_N: [],
      ROW_W: [],
      ROW_S: [],
      ROW_CS: [],
      ROW_CN: [],
    }

    const allSlots: ExtractedSlotCandidate[] = []

    VERIFIED_BLUEPRINT_DEFS.forEach((def, index) => {
      const slotUuid = `00000000-0000-0000-0002-${String(index + 1).padStart(12, '0')}`
      
      // Standard architectural physical dimensions matching slot classification
      let lengthMm = 5000
      let widthMm = 2500
      if (def.type === 'COMPACT') {
        lengthMm = 4200
        widthMm = 2200
      } else if (def.type === 'LARGE') {
        lengthMm = 5600
        widthMm = 2800
      } else if (def.type === 'OVERSIZED') {
        lengthMm = 6200
        widthMm = 3000
      } else if (def.type === 'TWO_WHEELER') {
        lengthMm = 2300
        widthMm = 1100
      }
      const heightClearanceMm = 2400

      let supportedCategories: VehicleCategory[] = ['SEDAN', 'HATCHBACK', 'COMPACT_CAR', 'COMPACT_SUV', 'MIDSIZE_SUV']
      if (def.type === 'LARGE') {
        supportedCategories = ['SEDAN', 'HATCHBACK', 'COMPACT_CAR', 'COMPACT_SUV', 'MIDSIZE_SUV', 'FULLSIZE_SUV', 'MUV', 'VAN']
      } else if (def.type === 'COMPACT') {
        supportedCategories = ['HATCHBACK', 'COMPACT_CAR', 'SEDAN']
      }

      let confidence: ExtractionConfidence = 'manually_verified'
      if (def.confidence < confidenceThreshold) {
        confidence = 'requires_review'
      }

      const candidate: ExtractedSlotCandidate = {
        slotUuid,
        slotCode: `B1-${def.id}`,
        rowCode: def.rowCode,
        slotNumber: def.slotNumber,
        slotType: def.type,
        supportedCategories,
        coordinates: {
          x: def.x,
          y: def.y,
          width: def.width,
          height: def.height,
          orientation: def.orientation,
          polygonPoints: `${def.x},${def.y} ${def.x + def.width},${def.y} ${def.x + def.width},${def.y + def.height} ${def.x},${def.y + def.height}`,
        },
        dimensionsMm: {
          length: lengthMm,
          width: widthMm,
          heightClearance: heightClearanceMm,
        },
        confidence,
        confidenceScore: def.confidence,
        isAccessible: def.isAccessible,
        hasEvCharging: ['E01', 'E02', 'S48', 'S49'].includes(def.id),
        entryDistanceMeters: Math.round(10 + Math.hypot(def.x - 645, def.y - 395) * 0.15),
      }

      if (slotsByRow[def.rowCode]) {
        slotsByRow[def.rowCode].push(candidate)
      }
      allSlots.push(candidate)
    })

    // Extract driving lanes, obstacles, columns, and markers
    const mapElements: ExtractedMapElement[] = [
      // Driving Lanes
      {
        id: `lane-perimeter-${mapVersionId}`,
        elementType: 'driving_lane',
        geometry: { points: '645,395 645,85 85,85 85,385 645,385' },
        properties: { label: 'Perimeter Circulation Ring', isOneWay: false, color: '#3b82f6', confidence: 'manually_verified' },
        displayOrder: 2,
      },
      {
        id: `lane-aisle-north-${mapVersionId}`,
        elementType: 'driving_lane',
        geometry: { points: '85,160 645,160' },
        properties: { label: 'Central North Aisle', isOneWay: true, direction: 'WEST', color: '#10b981', confidence: 'manually_verified' },
        displayOrder: 2,
      },
      {
        id: `lane-aisle-south-${mapVersionId}`,
        elementType: 'driving_lane',
        geometry: { points: '85,250 645,250' },
        properties: { label: 'Central South Aisle', isOneWay: true, direction: 'EAST', color: '#10b981', confidence: 'manually_verified' },
        displayOrder: 2,
      },

      // Entry & Exit Points
      {
        id: `entry-gate-${mapVersionId}`,
        elementType: 'entry_point',
        geometry: { x: 645, y: 395, width: 36, height: 24 },
        properties: { label: 'INGRESO Entrance Gate', code: 'GATE-ENTRY-01', confidence: 'manually_verified' },
        displayOrder: 5,
      },
      {
        id: `exit-gate-${mapVersionId}`,
        elementType: 'exit_point',
        geometry: { x: 95, y: 395, width: 36, height: 24 },
        properties: { label: 'SALIDA Exit Gate', code: 'GATE-EXIT-01', confidence: 'manually_verified' },
        displayOrder: 5,
      },

      // Structural Obstacles / Columns
      {
        id: `obs-column-c1-${mapVersionId}`,
        elementType: 'column',
        geometry: { x: 130, y: 178, width: 8, height: 8 },
        properties: { label: 'Structural Column C1', isObstacle: true, color: '#e2e8f0', confidence: 'manually_verified' },
        displayOrder: 3,
      },
      {
        id: `obs-column-c2-${mapVersionId}`,
        elementType: 'column',
        geometry: { x: 368, y: 178, width: 10, height: 10 },
        properties: { label: 'Structural Column C2 (Central Core)', isObstacle: true, color: '#e2e8f0', confidence: 'manually_verified' },
        displayOrder: 3,
      },
      {
        id: `obs-column-c3-${mapVersionId}`,
        elementType: 'column',
        geometry: { x: 585, y: 178, width: 8, height: 8 },
        properties: { label: 'Structural Column C3', isObstacle: true, color: '#e2e8f0', confidence: 'manually_verified' },
        displayOrder: 3,
      },

      // Restricted / Pedestrian Areas
      {
        id: `restricted-security-island-${mapVersionId}`,
        elementType: 'restricted_area',
        geometry: { x: 575, y: 296, width: 75, height: 41 },
        properties: { label: 'Entry Security & Validator Island', color: '#ef4444', confidence: 'manually_verified' },
        displayOrder: 1,
      },
    ]

    const manuallyVerifiedCount = allSlots.filter(s => s.confidence === 'manually_verified').length
    const requiresReviewCount = allSlots.filter(s => s.confidence === 'requires_review').length
    const automaticallyDetectedCount = allSlots.filter(s => s.confidence === 'automatically_detected').length
    const rejectedCount = allSlots.filter(s => s.confidence === 'rejected').length
    const averageConfidence = Number((allSlots.reduce((acc, s) => acc + s.confidenceScore, 0) / allSlots.length).toFixed(3))

    return {
      mapVersionId,
      floorId,
      totalDetectedSlots: allSlots.length,
      slotsByRow,
      allSlots,
      mapElements,
      extractionStats: {
        manuallyVerifiedCount,
        requiresReviewCount,
        automaticallyDetectedCount,
        rejectedCount,
        averageConfidence,
      },
    }
  }
}

export const blueprintExtractorService = new BlueprintExtractorService()

