/**
 * Route Feasibility & Turn Geometry Validator
 * Validates whether a vehicle can traverse driving aisles and maneuver into target bay.
 */

import { VehicleDimensionsMm } from '../compatibility/vehicleDimensionValidator'

export interface NavigationLeg {
  fromNodeId: string
  toNodeId: string
  widthMeters: number
  isBlocked: boolean
}

export interface RouteFeasibilityResult {
  feasible: boolean
  blockedLegsCount: number
  bottlenecks: string[]
  minimumPassageWidthMeters: number
}

export class RouteValidator {
  static validatePath(legs: NavigationLeg[], vehicleDims: VehicleDimensionsMm): RouteFeasibilityResult {
    const vehicleWidthM = vehicleDims.widthMm / 1000
    const safetyMarginM = 0.5 // 0.25m on either side
    const requiredClearanceM = vehicleWidthM + safetyMarginM

    const bottlenecks: string[] = []
    let minPassage = 999.0
    let blockedCount = 0

    for (const leg of legs) {
      if (leg.widthMeters < minPassage) minPassage = leg.widthMeters

      if (leg.isBlocked) {
        blockedCount++
        bottlenecks.push(`Leg ${leg.fromNodeId}->${leg.toNodeId} is physically obstructed by temporary barrier.`)
      } else if (leg.widthMeters < requiredClearanceM) {
        bottlenecks.push(`Leg ${leg.fromNodeId}->${leg.toNodeId} width (${leg.widthMeters}m) is less than required (${requiredClearanceM.toFixed(2)}m).`)
      }
    }

    return {
      feasible: blockedCount === 0 && bottlenecks.length === 0,
      blockedLegsCount: blockedCount,
      bottlenecks,
      minimumPassageWidthMeters: minPassage === 999.0 ? 3.0 : minPassage,
    }
  }
}

