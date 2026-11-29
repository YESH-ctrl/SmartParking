/**
 * Multi-Objective Allocation Scorer Algorithm
 * Calculates normalized scores (0-100) across snug fit, walking proximity,
 * navigation reachability, and bay scarcity penalties.
 */

import { CandidateWithCompatibility } from './candidateGenerator'
import { VehicleDimensionsMm } from '../compatibility/vehicleDimensionValidator'

export interface AllocationWeights {
  distanceWeight: number
  snugFitWeight: number
  navigationWeight: number
  scarcityWeight: number
}

export const DEFAULT_WEIGHTS: AllocationWeights = {
  distanceWeight: 0.35,
  snugFitWeight: 0.30,
  navigationWeight: 0.20,
  scarcityWeight: 0.15,
}

export interface DetailedScoreBreakdown {
  totalScore: number
  distanceScore: number
  snugFitScore: number
  navigationScore: number
  scarcityPenalty: number
  summary: string
}

export class AllocationScorer {
  /**
   * Scores a compatible candidate slot using multi-objective optimization
   */
  static scoreCandidate(
    candidate: CandidateWithCompatibility,
    vehicleDims: VehicleDimensionsMm,
    distanceMeters: number,
    totalCompatibleSlotsCount: number,
    weights: AllocationWeights = DEFAULT_WEIGHTS
  ): DetailedScoreBreakdown {
    const { slot, compatibility } = candidate

    // 1. Proximity / Distance Score (Higher score = shorter walking distance to entrance)
    // Distance typically 5m - 90m in mall basement
    const maxWalkingDistanceMeters = 80
    const distanceScore = Math.max(0, Math.min(100, Math.round(100 - (distanceMeters / maxWalkingDistanceMeters) * 100)))

    // 2. Snug Fit Score (Higher score = slot matches vehicle footprint without wasting a large slot)
    // Vehicle area / Slot area
    const vehicleAreaMm2 = vehicleDims.lengthMm * vehicleDims.widthMm
    const slotAreaMm2 = slot.lengthMm * slot.widthMm
    const areaRatio = Math.min(1.0, vehicleAreaMm2 / slotAreaMm2)
    // Ideal ratio is 0.70 - 0.85. Too low = wasteful; too high = tight
    let snugFitScore = Math.round(areaRatio * 100)
    if (areaRatio > 0.88) snugFitScore -= 10 // penalty for excessive tightness

    // 3. Navigation Score (Ease of reachability from current gate, turns required)
    const navigationScore = 95 - Math.min(30, Math.round(distanceMeters * 0.2))

    // 4. Scarcity Penalty (If vehicle is a small sedan taking up a rare EV/Large bay, apply penalty)
    let scarcityPenalty = 0
    if ((slot.slotType === 'LARGE' || slot.slotType === 'OVERSIZED') && vehicleDims.lengthMm < 4400) {
      scarcityPenalty = 20
    }
    if (slot.hasEvCharger && !candidate.slot.hasEvCharger) {
      scarcityPenalty += 25
    }

    // Weighted composite score (0-100)
    const rawScore =
      distanceScore * weights.distanceWeight +
      snugFitScore * weights.snugFitWeight +
      navigationScore * weights.navigationWeight -
      scarcityPenalty * weights.scarcityWeight

    const totalScore = Math.max(1, Math.min(100, Math.round(rawScore * 10) / 10))

    const summary = `Slot ${slot.slotCode} scored ${totalScore}/100 (Proximity: ${distanceScore}, SnugFit: ${snugFitScore}, Nav: ${navigationScore}, Scarcity: -${scarcityPenalty}).`

    return {
      totalScore,
      distanceScore,
      snugFitScore,
      navigationScore,
      scarcityPenalty,
      summary,
    }
  }
}

