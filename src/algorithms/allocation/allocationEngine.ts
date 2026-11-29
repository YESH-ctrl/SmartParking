/**
 * Pure Allocation Engine
 * Pure algorithm layer that receives candidates and parameters, executes multi-objective scoring,
 * and returns the optimal ranked parking slot with complete explainability.
 * Independent of React and directly testable.
 */

import { VehicleDimensionValidator, VehicleDimensionsMm } from '../compatibility/vehicleDimensionValidator'
import { CandidateGenerator, CandidateGenerationRequest } from './candidateGenerator'
import { AllocationScorer, DetailedScoreBreakdown, AllocationWeights } from './allocationScorer'
import { NeighbouringSlotAnalyzer, NeighbourOccupancyStatus } from '../spatial/neighbouringSlotAnalyzer'

export interface AllocationEngineInput extends CandidateGenerationRequest {
  slotDistancesMeters?: Record<string, number>
  slotNeighbours?: Record<string, NeighbourOccupancyStatus[]>
  weights?: AllocationWeights
}

export interface RankedAllocationChoice {
  slotId: string
  slotCode: string
  totalScore: number
  scoring: DetailedScoreBreakdown
  clearancesMm: {
    lateralMm: number
    longitudinalMm: number
    overheadMm: number
  }
}

export interface AllocationEngineResult {
  success: boolean
  bestSlot?: RankedAllocationChoice
  rankedCandidates: RankedAllocationChoice[]
  totalCandidatesEvaluated: number
  rejectionReason?: string
}

export class AllocationEngine {
  /**
   * Orchestrates compatibility filtering, spatial checking, and scoring
   */
  static evaluate(input: AllocationEngineInput): AllocationEngineResult {
    // 1. Validate vehicle dimensions
    const validation = VehicleDimensionValidator.validate(input.vehicleDimensions)
    if (!validation.valid) {
      return {
        success: false,
        rankedCandidates: [],
        totalCandidatesEvaluated: 0,
        rejectionReason: validation.message,
      }
    }

    // 2. Generate compatible candidate slots
    const compatibleCandidates = CandidateGenerator.generateCandidates(input)
    if (compatibleCandidates.length === 0) {
      return {
        success: false,
        rankedCandidates: [],
        totalCandidatesEvaluated: 0,
        rejectionReason: 'No physically compatible parking slots currently available on requested floor.',
      }
    }

    // 3. Score all compatible candidates
    const scoredList: RankedAllocationChoice[] = compatibleCandidates.map(c => {
      const distance = input.slotDistancesMeters?.[c.slot.id] || 25.0
      const scoreBreakdown = AllocationScorer.scoreCandidate(
        c,
        input.vehicleDimensions,
        distance,
        compatibleCandidates.length,
        input.weights
      )

      // Apply neighbour interference penalty if available
      const neighbours = input.slotNeighbours?.[c.slot.id] || []
      const neighbourAssessment = NeighbouringSlotAnalyzer.assess(neighbours, input.vehicleDimensions.widthMm)
      scoreBreakdown.totalScore = Math.max(1, Math.round((scoreBreakdown.totalScore - neighbourAssessment.penaltyScore) * 10) / 10)

      return {
        slotId: c.slot.id,
        slotCode: c.slot.slotCode,
        totalScore: scoreBreakdown.totalScore,
        scoring: scoreBreakdown,
        clearancesMm: {
          lateralMm: c.compatibility.lateralClearanceMm,
          longitudinalMm: c.compatibility.longitudinalClearanceMm,
          overheadMm: c.compatibility.overheadClearanceMm,
        },
      }
    })

    // 4. Rank by total score descending
    scoredList.sort((a, b) => b.totalScore - a.totalScore)

    return {
      success: true,
      bestSlot: scoredList[0],
      rankedCandidates: scoredList,
      totalCandidatesEvaluated: compatibleCandidates.length,
    }
  }
}

