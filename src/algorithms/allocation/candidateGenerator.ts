/**
 * Candidate Generator Algorithm
 * Filters the raw parking inventory down to physically compatible candidate slots.
 */

import { ParkingSlotCandidate, SlotCompatibilityAlgorithm } from '../compatibility/slotCompatibility'
import { VehicleDimensionsMm } from '../compatibility/vehicleDimensionValidator'

export interface CandidateGenerationRequest {
  slots: ParkingSlotCandidate[]
  vehicleDimensions: VehicleDimensionsMm
  vehicleCategory: string
  requiresEv?: boolean
  requiresAccessible?: boolean
  preferredFloorId?: string
  preferredZoneId?: string
}

export interface CandidateWithCompatibility {
  slot: ParkingSlotCandidate
  compatibility: ReturnType<typeof SlotCompatibilityAlgorithm.checkCompatibility>
}

export class CandidateGenerator {
  /**
   * Filters and returns strictly compatible candidates
   */
  static generateCandidates(request: CandidateGenerationRequest): CandidateWithCompatibility[] {
    const { slots, vehicleDimensions, requiresEv, requiresAccessible, preferredFloorId } = request

    const results: CandidateWithCompatibility[] = []

    for (const slot of slots) {
      // Optional floor preference filter
      if (preferredFloorId && slot.floorId !== preferredFloorId) {
        continue
      }

      const compatibility = SlotCompatibilityAlgorithm.checkCompatibility(slot, vehicleDimensions, {
        requiresEv,
        requiresAccessible,
      })

      if (compatibility.isCompatible) {
        results.push({ slot, compatibility })
      }
    }

    return results
  }
}

