import { VehicleRecord, CompatibilityEvaluation, CompatibilityRejectionReason } from '@/types/allocation'

export interface SlotPhysicalSpec {
  id: string
  slot_code: string
  slot_type?: string
  length_mm: number
  width_mm: number
  height_clearance_mm: number
  supported_vehicle_categories: string[]
  current_status: string
  is_enabled: boolean
  is_accessible?: boolean
  has_ev_charging?: boolean
  zone_id?: string | null
}

export interface CompatibilityOptions {
  isAccessible?: boolean
  hasEvCharging?: boolean
  preferredZoneId?: string
  lengthClearanceBufferMm?: number // default: 300mm
  widthClearanceBufferMm?: number  // default: 300mm
  heightClearanceBufferMm?: number // default: 150mm
}

export const DEFAULT_CLEARANCE_BUFFERS = {
  lengthBufferMm: 300,
  widthBufferMm: 300,
  heightBufferMm: 150,
}

class CompatibilityService {
  /**
   * Evaluate whether a vehicle physically and logically fits into a target parking bay.
   * Returns a complete evaluation object with structured rejection reasons if incompatible.
   */
  evaluateCompatibility(
    vehicle: VehicleRecord | { lengthMm: number; widthMm: number; heightMm: number; categoryId: string; id?: string },
    slot: SlotPhysicalSpec,
    options: CompatibilityOptions = {}
  ): CompatibilityEvaluation {
    const lengthBuffer = options.lengthClearanceBufferMm ?? DEFAULT_CLEARANCE_BUFFERS.lengthBufferMm
    const widthBuffer = options.widthClearanceBufferMm ?? DEFAULT_CLEARANCE_BUFFERS.widthBufferMm
    const heightBuffer = options.heightClearanceBufferMm ?? DEFAULT_CLEARANCE_BUFFERS.heightBufferMm

    const rejectionReasons: CompatibilityRejectionReason[] = []

    // 1. Operational status checks
    if (!slot.is_enabled) {
      rejectionReasons.push('SLOT_DISABLED')
    }

    const normalizedStatus = (slot.current_status || '').toLowerCase()
    if (normalizedStatus !== 'available' && normalizedStatus !== 'free') {
      rejectionReasons.push('SLOT_UNAVAILABLE')
    }

    // 2. Physical dimension checks (in millimetres)
    const lengthMargin = slot.length_mm - (vehicle.lengthMm + lengthBuffer)
    if (lengthMargin < 0) {
      rejectionReasons.push('VEHICLE_TOO_LONG')
    }

    const widthMargin = slot.width_mm - (vehicle.widthMm + widthBuffer)
    if (widthMargin < 0) {
      rejectionReasons.push('VEHICLE_TOO_WIDE')
    }

    const heightMargin = slot.height_clearance_mm - (vehicle.heightMm + heightBuffer)
    if (heightMargin < 0) {
      rejectionReasons.push('VEHICLE_TOO_TALL')
    }

    // 3. Vehicle category support check
    const vehicleCat = (vehicle.categoryId || 'SEDAN').toUpperCase()
    const supportedCats = (slot.supported_vehicle_categories || []).map((c) => c.toUpperCase())

    const isCategoryAllowed =
      supportedCats.length === 0 ||
      supportedCats.includes(vehicleCat) ||
      supportedCats.includes('STANDARD') ||
      (vehicleCat === 'COMPACT_CAR' && supportedCats.includes('HATCHBACK')) ||
      (vehicleCat === 'SEDAN' && supportedCats.includes('COMPACT_SUV'))

    if (!isCategoryAllowed) {
      rejectionReasons.push('CATEGORY_NOT_SUPPORTED')
    }

    // 4. Special amenity requirements
    if (options.isAccessible && !slot.is_accessible) {
      rejectionReasons.push('SLOT_RESTRICTED')
    }

    if (options.hasEvCharging && !slot.has_ev_charging) {
      rejectionReasons.push('SLOT_RESTRICTED')
    }

    const isCompatible = rejectionReasons.length === 0

    return {
      isCompatible,
      vehicleId: vehicle.id,
      slotId: slot.id,
      slotCode: slot.slot_code,
      rejectionReasons,
      vehicleDimensionsMm: {
        length: vehicle.lengthMm,
        width: vehicle.widthMm,
        height: vehicle.heightMm,
      },
      slotDimensionsMm: {
        length: slot.length_mm,
        width: slot.width_mm,
        heightClearance: slot.height_clearance_mm,
      },
      usableClearanceMm: {
        lengthClearance: slot.length_mm - vehicle.lengthMm,
        widthClearance: slot.width_mm - vehicle.widthMm,
        heightClearance: slot.height_clearance_mm - vehicle.heightMm,
      },
    }
  }

  /**
   * Filter and rank all candidate slots for a vehicle, returning only compatible slots.
   */
  filterCompatibleSlots(
    vehicle: VehicleRecord,
    slots: SlotPhysicalSpec[],
    options: CompatibilityOptions = {}
  ): Array<{ slot: SlotPhysicalSpec; evaluation: CompatibilityEvaluation }> {
    const results: Array<{ slot: SlotPhysicalSpec; evaluation: CompatibilityEvaluation }> = []

    for (const slot of slots) {
      const evaluation = this.evaluateCompatibility(vehicle, slot, options)
      if (evaluation.isCompatible) {
        results.push({ slot, evaluation })
      }
    }

    return results
  }
}

export const compatibilityService = new CompatibilityService()

