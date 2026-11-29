import { ExtractedSlotCandidate, ExtractedMapElement, ValidationReport, ValidationError } from '@/types/digitization'
import { coordinateService } from './coordinateCalibration'

export class MapValidationEngine {
  /**
   * Run complete validation against candidate slots and map elements
   */
  validateMap(params: {
    slots: ExtractedSlotCandidate[]
    elements: ExtractedMapElement[]
    mapVersionId: string
    floorId: string
    allowOverlaps?: boolean
  }): ValidationReport {
    const { slots, elements, mapVersionId, floorId } = params

    const blockingErrors: ValidationError[] = []
    const warnings: ValidationError[] = []

    // 1. Every slot has a permanent UUID
    slots.forEach(slot => {
      if (!slot.slotUuid || slot.slotUuid.trim() === '') {
        blockingErrors.push({
          code: 'ERR_MISSING_UUID',
          message: `Slot ${slot.slotCode} does not have a valid permanent UUID.`,
          slotCode: slot.slotCode,
          severity: 'BLOCKING',
        })
      }
    })

    // 2. Slot codes are unique within the floor
    const seenCodes = new Set<string>()
    slots.forEach(slot => {
      if (seenCodes.has(slot.slotCode)) {
        blockingErrors.push({
          code: 'ERR_DUPLICATE_SLOT_CODE',
          message: `Duplicate slot code "${slot.slotCode}" detected on floor ${floorId}.`,
          slotCode: slot.slotCode,
          severity: 'BLOCKING',
        })
      }
      seenCodes.add(slot.slotCode)
    })

    // 3. Valid Geometry & Non-Zero Area
    slots.forEach(slot => {
      const { width, height } = slot.coordinates
      if (width <= 0 || height <= 0) {
        blockingErrors.push({
          code: 'ERR_ZERO_AREA',
          message: `Slot ${slot.slotCode} has invalid zero or negative dimensions (${width} x ${height} px).`,
          slotCode: slot.slotCode,
          severity: 'BLOCKING',
        })
      }

      if (slot.coordinates.polygonPoints) {
        const area = coordinateService.calculatePolygonArea(slot.coordinates.polygonPoints)
        if (area <= 0) {
          blockingErrors.push({
            code: 'ERR_ZERO_POLYGON_AREA',
            message: `Polygon geometry for slot ${slot.slotCode} has zero computed area.`,
            slotCode: slot.slotCode,
            severity: 'BLOCKING',
          })
        }
      }
    })

    // 4. Overlapping Parking Space Detection (Pairwise AABB collision detection)
    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        const a = slots[i]
        const b = slots[j]
        const isOverlap = coordinateService.checkAabbOverlap(
          a.coordinates,
          b.coordinates,
          2.0 // 2px tolerance for adjacent bay borders
        )
        if (isOverlap) {
          warnings.push({
            code: 'WARN_SLOT_OVERLAP',
            message: `Potential geometric overlap detected between slot ${a.slotCode} and ${b.slotCode}.`,
            slotCode: a.slotCode,
            severity: 'WARNING',
          })
        }
      }
    }

    // 5. Valid Physical Dimensions Check
    slots.forEach(slot => {
      const { length, width, heightClearance } = slot.dimensionsMm
      if (length < 2000 || width < 1000) {
        blockingErrors.push({
          code: 'ERR_INVALID_PHYSICAL_DIMENSIONS',
          message: `Slot ${slot.slotCode} dimensions (${length} x ${width} mm) are below minimum physical parking requirements.`,
          slotCode: slot.slotCode,
          severity: 'BLOCKING',
        })
      }
      if (heightClearance < 2000) {
        warnings.push({
          code: 'WARN_LOW_CLEARANCE',
          message: `Slot ${slot.slotCode} has low clearance height (${heightClearance} mm).`,
          slotCode: slot.slotCode,
          severity: 'WARNING',
        })
      }
    })

    // 6. Entry and Exit Points Defined
    const entryPoints = elements.filter(e => e.elementType === 'entry_point')
    const exitPoints = elements.filter(e => e.elementType === 'exit_point')

    if (entryPoints.length === 0) {
      blockingErrors.push({
        code: 'ERR_MISSING_ENTRY_POINT',
        message: 'No designated entry point (e.g. INGRESO) found in map elements.',
        severity: 'BLOCKING',
      })
    }

    if (exitPoints.length === 0) {
      blockingErrors.push({
        code: 'ERR_MISSING_EXIT_POINT',
        message: 'No designated exit point (e.g. SALIDA) found in map elements.',
        severity: 'BLOCKING',
      })
    }

    // 7. Driving Lanes Present
    const drivingLanes = elements.filter(e => e.elementType === 'driving_lane')
    if (drivingLanes.length === 0) {
      blockingErrors.push({
        code: 'ERR_MISSING_DRIVING_LANES',
        message: 'No driving lanes defined. Navigation cannot be generated.',
        severity: 'BLOCKING',
      })
    }

    // 8. Reachability Check (Distance from entry point)
    slots.forEach(slot => {
      if (slot.entryDistanceMeters > 300) {
        warnings.push({
          code: 'WARN_EXCESSIVE_DISTANCE',
          message: `Slot ${slot.slotCode} has excessive driving distance from entry (${slot.entryDistanceMeters}m).`,
          slotCode: slot.slotCode,
          severity: 'WARNING',
        })
      }
    })

    // 9. Manual Review Status Check
    const unverifiedSlots = slots.filter(s => s.confidence === 'requires_review' || s.confidence === 'rejected').length
    const verifiedSlots = slots.filter(s => s.confidence === 'manually_verified' || s.confidence === 'automatically_detected').length

    if (unverifiedSlots > 0) {
      warnings.push({
        code: 'WARN_UNVERIFIED_SLOTS',
        message: `${unverifiedSlots} parking slot(s) require manual administrator verification prior to publication.`,
        severity: 'WARNING',
      })
    }

    // Calculate Map Stats
    const totalAreaPx = 736 * 434
    const slotsAreaPx = slots.reduce((acc, s) => acc + s.coordinates.width * s.coordinates.height, 0)
    const obstaclesCount = elements.filter(e => e.elementType === 'obstacle' || e.elementType === 'column').length

    const isValid = blockingErrors.length === 0

    return {
      isValid,
      totalSlots: slots.length,
      verifiedSlots,
      unverifiedSlots,
      blockingErrors,
      warnings,
      stats: {
        totalAreaPx,
        slotsAreaPx,
        lanesCount: drivingLanes.length,
        obstaclesCount,
        entryPointsCount: entryPoints.length,
        exitPointsCount: exitPoints.length,
      },
    }
  }
}

export const mapValidationEngine = new MapValidationEngine()

