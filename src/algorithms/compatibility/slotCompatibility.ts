/**
 * Slot Compatibility Algorithm
 * Evaluates whether a specific parking slot physically and categorically supports a vehicle.
 */

import { VehicleDimensionsMm } from './vehicleDimensionValidator'

export type SlotType = 'COMPACT' | 'STANDARD' | 'LARGE' | 'TWO_WHEELER' | 'OVERSIZED' | 'ACCESSIBLE' | 'EV'

export interface ParkingSlotCandidate {
  id: string
  slotCode: string
  floorId: string
  zoneId?: string
  slotType: SlotType
  lengthMm: number
  widthMm: number
  heightClearanceMm: number
  isAccessible: boolean
  hasEvCharger: boolean
  isEnabled: boolean
  currentStatus: 'available' | 'allocated' | 'occupied' | 'releasing' | 'disabled'
}

export interface SlotCompatibilityCheckResult {
  isCompatible: boolean
  rejectionCode?: 'SLOT_NOT_AVAILABLE' | 'SLOT_DISABLED' | 'LENGTH_INSUFFICIENT' | 'WIDTH_INSUFFICIENT' | 'HEIGHT_INSUFFICIENT' | 'EV_REQUIRED_UNAVAILABLE' | 'ACCESSIBLE_REQUIRED_UNAVAILABLE' | 'CATEGORY_MISMATCH'
  rejectionReason?: string
  lateralClearanceMm: number
  longitudinalClearanceMm: number
  overheadClearanceMm: number
}

export class SlotCompatibilityAlgorithm {
  /**
   * Minimum physical buffers required for safe vehicle ingress/egress
   */
  static readonly MIN_LATERAL_BUFFER_MM = 200 // 200mm each side (400mm total)
  static readonly MIN_LONGITUDINAL_BUFFER_MM = 300 // 300mm total front/rear
  static readonly MIN_OVERHEAD_BUFFER_MM = 150 // 150mm vertical safety margin

  static checkCompatibility(
    slot: ParkingSlotCandidate,
    vehicleDims: VehicleDimensionsMm,
    requirements: { requiresEv?: boolean; requiresAccessible?: boolean } = {}
  ): SlotCompatibilityCheckResult {
    // 1. Availability check
    if (!slot.isEnabled || slot.currentStatus === 'disabled') {
      return {
        isCompatible: false,
        rejectionCode: 'SLOT_DISABLED',
        rejectionReason: `Slot ${slot.slotCode} is currently disabled for maintenance.`,
        lateralClearanceMm: 0,
        longitudinalClearanceMm: 0,
        overheadClearanceMm: 0,
      }
    }

    if (slot.currentStatus !== 'available') {
      return {
        isCompatible: false,
        rejectionCode: 'SLOT_NOT_AVAILABLE',
        rejectionReason: `Slot ${slot.slotCode} is currently in '${slot.currentStatus}' state.`,
        lateralClearanceMm: 0,
        longitudinalClearanceMm: 0,
        overheadClearanceMm: 0,
      }
    }

    // 2. Special requirement checks
    if (requirements.requiresEv && !slot.hasEvCharger) {
      return {
        isCompatible: false,
        rejectionCode: 'EV_REQUIRED_UNAVAILABLE',
        rejectionReason: `Slot ${slot.slotCode} does not feature an active EV charging point.`,
        lateralClearanceMm: 0,
        longitudinalClearanceMm: 0,
        overheadClearanceMm: 0,
      }
    }

    if (requirements.requiresAccessible && !slot.isAccessible) {
      return {
        isCompatible: false,
        rejectionCode: 'ACCESSIBLE_REQUIRED_UNAVAILABLE',
        rejectionReason: `Slot ${slot.slotCode} is not designated for accessible parking.`,
        lateralClearanceMm: 0,
        longitudinalClearanceMm: 0,
        overheadClearanceMm: 0,
      }
    }

    // 3. Physical dimension clearance checks
    const lateralClearanceMm = slot.widthMm - vehicleDims.widthMm
    const longitudinalClearanceMm = slot.lengthMm - vehicleDims.lengthMm
    const overheadClearanceMm = slot.heightClearanceMm - vehicleDims.heightMm

    if (longitudinalClearanceMm < this.MIN_LONGITUDINAL_BUFFER_MM) {
      return {
        isCompatible: false,
        rejectionCode: 'LENGTH_INSUFFICIENT',
        rejectionReason: `Slot length (${slot.lengthMm}mm) insufficient for vehicle length (${vehicleDims.lengthMm}mm). Required clearance: ${this.MIN_LONGITUDINAL_BUFFER_MM}mm.`,
        lateralClearanceMm,
        longitudinalClearanceMm,
        overheadClearanceMm,
      }
    }

    if (lateralClearanceMm < this.MIN_LATERAL_BUFFER_MM) {
      return {
        isCompatible: false,
        rejectionCode: 'WIDTH_INSUFFICIENT',
        rejectionReason: `Slot width (${slot.widthMm}mm) insufficient for vehicle width (${vehicleDims.widthMm}mm). Required door opening clearance: ${this.MIN_LATERAL_BUFFER_MM}mm.`,
        lateralClearanceMm,
        longitudinalClearanceMm,
        overheadClearanceMm,
      }
    }

    if (overheadClearanceMm < this.MIN_OVERHEAD_BUFFER_MM) {
      return {
        isCompatible: false,
        rejectionCode: 'HEIGHT_INSUFFICIENT',
        rejectionReason: `Slot height ceiling (${slot.heightClearanceMm}mm) insufficient for vehicle height (${vehicleDims.heightMm}mm). Required ceiling buffer: ${this.MIN_OVERHEAD_BUFFER_MM}mm.`,
        lateralClearanceMm,
        longitudinalClearanceMm,
        overheadClearanceMm,
      }
    }

    return {
      isCompatible: true,
      lateralClearanceMm,
      longitudinalClearanceMm,
      overheadClearanceMm,
    }
  }
}

