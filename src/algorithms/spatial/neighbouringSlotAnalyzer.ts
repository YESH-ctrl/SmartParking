/**
 * Neighbouring Slot Analyzer Algorithm
 * Analyzes adjacent parking bays to prevent large vehicle crowding and ensure door-opening reachability.
 */

export interface NeighbourOccupancyStatus {
  adjacentSlotId: string
  adjacentSlotCode: string
  side: 'LEFT' | 'RIGHT'
  isOccupied: boolean
  occupyingVehicleCategory?: string
  occupyingVehicleWidthMm?: number
  lateralDistanceToBorderMm: number
}

export interface NeighbourInterferenceAssessment {
  interferenceLevel: 'NONE' | 'LOW' | 'WARNING' | 'CRITICAL'
  penaltyScore: number // 0 to 30 penalty points
  reasons: string[]
  neighbours: NeighbourOccupancyStatus[]
}

export class NeighbouringSlotAnalyzer {
  /**
   * Assesses interference penalty based on adjacent occupied vehicles
   */
  static assess(neighbours: NeighbourOccupancyStatus[], candidateVehicleWidthMm: number): NeighbourInterferenceAssessment {
    const reasons: string[] = []
    let penaltyScore = 0

    const occupiedNeighbours = neighbours.filter(n => n.isOccupied)

    if (occupiedNeighbours.length === 0) {
      return {
        interferenceLevel: 'NONE',
        penaltyScore: 0,
        reasons: ['Both adjacent bays are completely free. Full door opening arc available.'],
        neighbours,
      }
    }

    // Check if both sides are occupied by large vehicles (SUV/Van squeeze)
    const largeNeighbours = occupiedNeighbours.filter(
      n => (n.occupyingVehicleWidthMm || 1800) >= 1900 || n.occupyingVehicleCategory === 'FULLSIZE_SUV' || n.occupyingVehicleCategory === 'VAN'
    )

    if (occupiedNeighbours.length === 2) {
      penaltyScore += 10
      reasons.push('Flanked on both left and right by occupied vehicles.')

      if (largeNeighbours.length >= 1 && candidateVehicleWidthMm >= 1900) {
        penaltyScore += 15
        reasons.push('Double squeeze: Large SUV candidate flanked by wide neighbour vehicle.')
      }
    } else {
      penaltyScore += 4
      reasons.push(`Single adjacent neighbour occupied on ${occupiedNeighbours[0].side.toLowerCase()} side.`)
    }

    let interferenceLevel: 'NONE' | 'LOW' | 'WARNING' | 'CRITICAL' = 'LOW'
    if (penaltyScore >= 20) {
      interferenceLevel = 'CRITICAL'
    } else if (penaltyScore >= 10) {
      interferenceLevel = 'WARNING'
    }

    return {
      interferenceLevel,
      penaltyScore,
      reasons,
      neighbours,
    }
  }
}

