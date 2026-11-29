import { PricingSettings } from '@/types/settings'
import { VehicleCategory } from '@/types/vehicle'

export interface FeeCalculationResult {
  durationMinutes: number
  billableHours: number
  baseRatePerHour: number
  multiplier: number
  effectiveHourlyRate: number
  isGracePeriod: boolean
  isWeekend: boolean
  calculatedFee: number
  appliedCap: boolean
}

export function calculateParkingFee(
  entryTimeIso: string,
  exitTimeIso: string,
  category: VehicleCategory,
  settings: PricingSettings
): FeeCalculationResult {
  const entryDate = new Date(entryTimeIso)
  const exitDate = new Date(exitTimeIso)
  const diffMs = Math.max(0, exitDate.getTime() - entryDate.getTime())
  const durationMinutes = Math.round(diffMs / (1000 * 60))

  // Grace period check
  if (durationMinutes <= settings.gracePeriodMinutes) {
    return {
      durationMinutes,
      billableHours: 0,
      baseRatePerHour: settings.baseHourlyRate,
      multiplier: settings.hourlyRateMultipliers[category] || 1.0,
      effectiveHourlyRate: 0,
      isGracePeriod: true,
      isWeekend: false,
      calculatedFee: 0,
      appliedCap: false,
    }
  }

  // Billable hours: ceiling round (e.g. 1 hr 5 mins = 2 hours)
  const billableHours = Math.ceil(durationMinutes / 60)

  // Check if weekend (0 = Sunday, 6 = Saturday)
  const dayOfWeek = exitDate.getDay()
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6

  const categoryMultiplier = settings.hourlyRateMultipliers[category] || 1.0
  const weekendMultiplier = isWeekend ? settings.weekendMultiplier : 1.0

  const effectiveHourlyRate = settings.baseHourlyRate * categoryMultiplier * weekendMultiplier
  let calculatedFee = billableHours * effectiveHourlyRate
  let appliedCap = false

  if (calculatedFee > settings.maxDailyCap) {
    calculatedFee = settings.maxDailyCap
    appliedCap = true
  }

  return {
    durationMinutes,
    billableHours,
    baseRatePerHour: settings.baseHourlyRate,
    multiplier: categoryMultiplier,
    effectiveHourlyRate: Math.round(effectiveHourlyRate * 100) / 100,
    isGracePeriod: false,
    isWeekend,
    calculatedFee: Math.round(calculatedFee * 100) / 100,
    appliedCap,
  }
}
