import { VehicleCategory } from './vehicle'

export interface PricingSettings {
  currencySymbol: string
  gracePeriodMinutes: number // First N minutes free
  baseHourlyRate: number     // Standard car hourly fee
  hourlyRateMultipliers: Record<VehicleCategory, number>
  maxDailyCap: number
  weekendMultiplier: number
}

export interface AllocationEngineSettings {
  safetyMarginLength: number // e.g. 0.20 meters
  safetyMarginWidth: number  // e.g. 0.15 meters
  safetyMarginHeight: number // e.g. 0.10 meters
  weightDimensionalWaste: number // Weight for preferring snug fit
  weightScarcity: number         // Weight for preserving scarce large slots
  weightRouteDistance: number    // Weight for minimizing driving distance
  preferGroundOrUpperFloor: boolean
}

export interface SystemSettings {
  mallName: string
  contactPhone: string
  kioskId: string
  pricing: PricingSettings
  allocation: AllocationEngineSettings
  autoReleaseMinutes: number // If reserved but vehicle doesn't arrive within N mins
}

export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  mallName: (typeof import.meta !== 'undefined' && import.meta.env?.VITE_DEFAULT_MALL_NAME) || 'Apex Hospital & Healthcare Center',
  contactPhone: '+1 (800) 555-PARK',
  kioskId: 'KIOSK-ENTRY-NORTH-01',
  pricing: {
    currencySymbol: '$',
    gracePeriodMinutes: 15,
    baseHourlyRate: 3.50,
    hourlyRateMultipliers: {
      TWO_WHEELER: 0.5,
      HATCHBACK: 1.0,
      COMPACT_CAR: 1.0,
      SEDAN: 1.1,
      COMPACT_SUV: 1.2,
      MIDSIZE_SUV: 1.4,
      FULLSIZE_SUV: 1.6,
      LARGE_SUV: 1.6,
      MUV: 1.5,
      VAN: 1.8,
      OVERSIZED: 2.0,
      VAN_OVERSIZED: 2.0,
    },
    maxDailyCap: 35.0,
    weekendMultiplier: 1.25,
  },
  allocation: {
    safetyMarginLength: 0.20,
    safetyMarginWidth: 0.15,
    safetyMarginHeight: 0.10,
    weightDimensionalWaste: 10.0,
    weightScarcity: 15.0,
    weightRouteDistance: 0.5,
    preferGroundOrUpperFloor: true,
  },
  autoReleaseMinutes: 15,
}
