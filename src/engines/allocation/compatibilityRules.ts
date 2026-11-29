import { VehicleCategory, VehicleDimensions, VEHICLE_CATEGORY_CONFIGS } from '@/types/vehicle'
import { ParkingSlot, ParkingSlotType, ParkingFloor } from '@/types/parking'
import { AllocationEngineSettings } from '@/types/settings'

export interface CompatibilityCheckResult {
  isCompatible: boolean
  failureReasons: string[]
  lengthFit: boolean
  widthFit: boolean
  heightFit: boolean
  clearanceFit: boolean
  typeAllowed: boolean
}

// Check physical and policy compatibility between a vehicle and a parking slot
export function checkSlotCompatibility(
  vehicleCategory: VehicleCategory,
  dimensions: VehicleDimensions,
  slot: ParkingSlot,
  floor: ParkingFloor,
  settings: AllocationEngineSettings
): CompatibilityCheckResult {
  const reasons: string[] = []
  const catConfig = VEHICLE_CATEGORY_CONFIGS[vehicleCategory]

  // 1. Slot status check
  if (slot.status !== 'FREE') {
    reasons.push(`Slot is currently ${slot.status}`)
  }

  // 2. Allowed slot type based on category policy
  const typeAllowed = catConfig.allowedSlotTypes.includes(slot.type)
  if (!typeAllowed) {
    reasons.push(`Vehicle category ${catConfig.shortLabel} is not permitted in ${slot.type} slot`)
  }

  // 3. Physical Length check: slot length must exceed vehicle length + safety margin
  const minRequiredLength = dimensions.length + settings.safetyMarginLength
  const lengthFit = slot.dimensions.length >= minRequiredLength
  if (!lengthFit) {
    reasons.push(`Length deficit: slot (${slot.dimensions.length.toFixed(2)}m) < required (${minRequiredLength.toFixed(2)}m)`)
  }

  // 4. Physical Width check: slot width must exceed vehicle width + safety margin
  const minRequiredWidth = dimensions.width + settings.safetyMarginWidth
  const widthFit = slot.dimensions.width >= minRequiredWidth
  if (!widthFit) {
    reasons.push(`Width deficit: slot (${slot.dimensions.width.toFixed(2)}m) < required (${minRequiredWidth.toFixed(2)}m)`)
  }

  // 5. Physical Height check: slot height clearance must exceed vehicle height + safety margin
  const minRequiredHeight = dimensions.height + settings.safetyMarginHeight
  const heightFit = slot.dimensions.height >= minRequiredHeight
  if (!heightFit) {
    reasons.push(`Height clearance deficit: slot clearance (${slot.dimensions.height.toFixed(2)}m) < required (${minRequiredHeight.toFixed(2)}m)`)
  }

  // 6. Floor ceiling clearance check
  const clearanceFit = floor.maxClearanceHeight >= minRequiredHeight
  if (!clearanceFit) {
    reasons.push(`Floor ${floor.id} ceiling clearance (${floor.maxClearanceHeight.toFixed(2)}m) too low for vehicle (${dimensions.height.toFixed(2)}m)`)
  }

  const isCompatible = reasons.length === 0

  return {
    isCompatible,
    failureReasons: reasons,
    lengthFit,
    widthFit,
    heightFit,
    clearanceFit,
    typeAllowed,
  }
}

// Scarcity weight factor for slot types: preserve Large and Oversized spaces for bigger vehicles
export const SLOT_SCARCITY_WEIGHTS: Record<ParkingSlotType, number> = {
  TWO_WHEELER: 1.0,
  COMPACT: 1.0,
  STANDARD: 2.0,
  LARGE: 4.5,
  OVERSIZED: 7.0,
}
