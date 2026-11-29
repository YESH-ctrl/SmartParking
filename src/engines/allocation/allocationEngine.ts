import { VehicleCategory, VehicleDimensions, VEHICLE_CATEGORY_CONFIGS } from '@/types/vehicle'
import { ParkingSlot, ParkingFloor } from '@/types/parking'
import { AllocationEngineSettings } from '@/types/settings'
import { checkSlotCompatibility, SLOT_SCARCITY_WEIGHTS } from './compatibilityRules'

export interface AllocationCandidate {
  slot: ParkingSlot
  floor: ParkingFloor
  wasteScore: number
  scarcityPenalty: number
  distancePenalty: number
  totalScore: number
  scoreBreakdown: {
    areaSlot: number
    areaVehicle: number
    areaDifference: number
  }
}

export interface AllocationResult {
  success: boolean
  assignedSlot?: ParkingSlot
  floor?: ParkingFloor
  totalScore?: number
  allocationReason?: string
  candidatesEvaluatedCount: number
  compatibleSlotsCount: number
  failureReason?: string
  suggestedAlternatives?: string[]
}

// Concurrency mutex lock to prevent duplicate slot allocation during concurrent kiosk requests
let isAllocationInProgress = false
const allocationQueue: Array<() => void> = []

export async function acquireAllocationLock(): Promise<() => void> {
  return new Promise(resolve => {
    const run = () => {
      isAllocationInProgress = true
      resolve(() => {
        isAllocationInProgress = false
        const next = allocationQueue.shift()
        if (next) next()
      })
    }

    if (!isAllocationInProgress) {
      run()
    } else {
      allocationQueue.push(run)
    }
  })
}

// Core intelligent allocation algorithm
export function allocateParkingSlot(
  vehicleCategory: VehicleCategory,
  dimensions: VehicleDimensions,
  slots: ParkingSlot[],
  floors: ParkingFloor[],
  settings: AllocationEngineSettings,
  requestedEvCharging = false,
  requestedAccessibility = false
): AllocationResult {
  const catConfig = VEHICLE_CATEGORY_CONFIGS[vehicleCategory]
  const floorMap = new Map<string, ParkingFloor>(floors.map(f => [f.id, f]))

  const freeSlots = slots.filter(s => s.status === 'FREE')

  if (freeSlots.length === 0) {
    return {
      success: false,
      candidatesEvaluatedCount: slots.length,
      compatibleSlotsCount: 0,
      failureReason: 'The parking facility has reached maximum occupancy across all floors.',
      suggestedAlternatives: [
        'Check back in 10-15 minutes as short-term shoppers exit',
        'Direct vehicle to overflow valet zone',
      ]
    }
  }

  const compatibleCandidates: AllocationCandidate[] = []
  const failureDiagnostics: Record<string, number> = {}

  for (const slot of freeSlots) {
    const floor = floorMap.get(slot.floorId)
    if (!floor) continue

    // Accessibility filter: if requested, prioritize accessible
    if (requestedAccessibility && !slot.isAccessible) continue

    // EV filter: if requested, must have EV charging
    if (requestedEvCharging && !slot.hasEvCharging) continue

    const check = checkSlotCompatibility(vehicleCategory, dimensions, slot, floor, settings)

    if (!check.isCompatible) {
      check.failureReasons.forEach(r => {
        failureDiagnostics[r] = (failureDiagnostics[r] || 0) + 1
      })
      continue
    }

    // Calculate scoring
    const slotArea = slot.dimensions.length * slot.dimensions.width
    const vehicleArea = dimensions.length * dimensions.width
    const areaDifference = Math.max(0, slotArea - vehicleArea)

    // 1. Dimensional waste penalty (prefer snug, appropriate fit)
    const wasteScore = areaDifference * settings.weightDimensionalWaste

    // 2. Scarcity penalty: if putting a small car in a Large/Oversized bay, heavily penalize
    const slotScarcity = SLOT_SCARCITY_WEIGHTS[slot.type] || 1
    const prefScarcity = SLOT_SCARCITY_WEIGHTS[catConfig.preferredSlotType] || 1
    const scarcityDelta = Math.max(0, slotScarcity - prefScarcity)
    const scarcityPenalty = scarcityDelta * settings.weightScarcity

    // 3. Route distance penalty
    const distancePenalty = (slot.entryDistanceMeters / 100) * settings.weightRouteDistance

    // 4. Floor preference: small bonus for B1 (closest to street level)
    const floorPenalty = slot.floorId === 'B1' ? 0 : slot.floorId === 'B2' ? 1.5 : 3.0

    const totalScore = wasteScore + scarcityPenalty + distancePenalty + floorPenalty

    compatibleCandidates.push({
      slot,
      floor,
      wasteScore,
      scarcityPenalty,
      distancePenalty,
      totalScore,
      scoreBreakdown: {
        areaSlot: Math.round(slotArea * 10) / 10,
        areaVehicle: Math.round(vehicleArea * 10) / 10,
        areaDifference: Math.round(areaDifference * 10) / 10,
      }
    })
  }

  if (compatibleCandidates.length === 0) {
    const topReasons = Object.entries(failureDiagnostics)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([reason, count]) => `${reason} (${count} slots tested)`)

    return {
      success: false,
      candidatesEvaluatedCount: freeSlots.length,
      compatibleSlotsCount: 0,
      failureReason: `No free spaces meet the physical dimensional constraints (${dimensions.length}m L × ${dimensions.width}m W × ${dimensions.height}m H) or vehicle policy for ${catConfig.label}.`,
      suggestedAlternatives: topReasons.length > 0 ? topReasons : ['Request manual staff override at Help Desk']
    }
  }

  // Rank candidate slots by total score (lowest score is best match!)
  compatibleCandidates.sort((a, b) => a.totalScore - b.totalScore)

  const bestMatch = compatibleCandidates[0]
  const slot = bestMatch.slot

  const reason = `Assigned ${slot.type} bay on Floor ${slot.floorId} (Zone ${slot.zoneId}). Fits vehicle length ${dimensions.length.toFixed(1)}m/width ${dimensions.width.toFixed(1)}m with ${Math.round(bestMatch.scoreBreakdown.areaDifference * 100) / 100}m² optimal clearance.`

  return {
    success: true,
    assignedSlot: slot,
    floor: bestMatch.floor,
    totalScore: Math.round(bestMatch.totalScore * 100) / 100,
    allocationReason: reason,
    candidatesEvaluatedCount: freeSlots.length,
    compatibleSlotsCount: compatibleCandidates.length,
  }
}
