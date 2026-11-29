import { supabase, isSupabaseConfigured } from '../supabase/supabaseClient'
import { VehicleCategory } from '@/types/vehicle'
import { VehicleRecord } from '@/types/allocation'

// Standard default dimensions for vehicle categories (in millimetres)
export const CATEGORY_DEFAULT_DIMENSIONS: Record<
  string,
  { lengthMm: number; widthMm: number; heightMm: number; description: string }
> = {
  TWO_WHEELER: { lengthMm: 2000, widthMm: 800, heightMm: 1200, description: 'Motorcycles & Scooters' },
  HATCHBACK: { lengthMm: 3850, widthMm: 1695, heightMm: 1515, description: 'Compact Hatchback' },
  COMPACT_CAR: { lengthMm: 4000, widthMm: 1720, heightMm: 1500, description: 'Compact City Car' },
  SEDAN: { lengthMm: 4600, widthMm: 1780, heightMm: 1450, description: 'Executive & Midsize Sedan' },
  COMPACT_SUV: { lengthMm: 4300, widthMm: 1790, heightMm: 1620, description: 'Compact Crossover SUV' },
  MIDSIZE_SUV: { lengthMm: 4800, widthMm: 1900, heightMm: 1750, description: 'Standard Family SUV' },
  SUV: { lengthMm: 4850, widthMm: 1920, heightMm: 1770, description: 'Full-size SUV' },
  LARGE: { lengthMm: 5200, widthMm: 2000, heightMm: 1850, description: 'Large SUV / Minivan' },
  OVERSIZED: { lengthMm: 5500, widthMm: 2100, heightMm: 1950, description: 'Oversized Van / Pickup' },
  EV_STANDARD: { lengthMm: 4650, widthMm: 1850, heightMm: 1450, description: 'Electric Sedan' },
  EV_SUV: { lengthMm: 4800, widthMm: 1930, heightMm: 1680, description: 'Electric SUV' },
}

/**
 * Normalizes license plate by removing all whitespace, dashes, dots,
 * special characters and converting to uppercase.
 * Example: "ts-09 ab 1234" -> "TS09AB1234"
 */
export function normalizePlate(plate: string | null | undefined): string {
  if (!plate || typeof plate !== 'string') {
    return ''
  }
  return plate.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
}

/**
 * Formats a normalized plate for human-readable display.
 * Example: "TS09AB1234" -> "TS-09-AB-1234"
 */
export function formatPlateForDisplay(normalizedPlate: string): string {
  if (!normalizedPlate) return 'N/A'
  if (normalizedPlate.startsWith('TEMP')) return normalizedPlate
  if (normalizedPlate.length >= 8) {
    const state = normalizedPlate.substring(0, 2)
    const district = normalizedPlate.substring(2, 4)
    const series = normalizedPlate.substring(4, normalizedPlate.length - 4)
    const num = normalizedPlate.substring(normalizedPlate.length - 4)
    return `${state} ${district} ${series} ${num}`.trim()
  }
  return normalizedPlate
}

// In-memory fallback vehicle store when Supabase is offline
const inMemoryVehicles = new Map<string, VehicleRecord>()

export interface RegisterVehicleInput {
  organizationId: string
  registrationNumber: string
  categoryId: string
  lengthMm?: number
  widthMm?: number
  heightMm?: number
  metadata?: Record<string, any>
}

class VehicleService {
  /**
   * Look up vehicle by registration number
   */
  async getVehicleByRegistration(
    organizationId: string,
    registrationNumber: string
  ): Promise<VehicleRecord | null> {
    const normalized = normalizePlate(registrationNumber)
    if (!normalized) return null

    // 1. Try Supabase
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('vehicles')
          .select('*')
          .eq('organization_id', organizationId)
          .eq('registration_number', normalized)
          .maybeSingle()

        if (!error && data) {
          const rec: VehicleRecord = {
            id: data.id,
            organizationId: data.organization_id,
            registrationNumber: data.registration_number,
            normalizedPlate: data.registration_number,
            categoryId: data.category_id,
            lengthMm: data.length_mm,
            widthMm: data.width_mm,
            heightMm: data.height_mm,
            metadata: data.metadata,
            createdAt: data.created_at,
            updatedAt: data.updated_at,
          }
          inMemoryVehicles.set(normalized, rec)
          return rec
        }
      } catch (err) {
        console.warn('Vehicle lookup Supabase fallback:', err)
      }
    }

    // 2. Fallback to memory
    return inMemoryVehicles.get(normalized) || null
  }

  /**
   * Register a new vehicle or get existing vehicle, populating missing dimensions
   * with architectural standards for the category.
   */
  async registerOrGetVehicle(input: RegisterVehicleInput): Promise<VehicleRecord> {
    const normalized = normalizePlate(input.registrationNumber) || `TEMP-${Date.now().toString(36).toUpperCase()}`
    const categoryKey = (input.categoryId || 'SEDAN').toUpperCase()
    const defaultDims = CATEGORY_DEFAULT_DIMENSIONS[categoryKey] || CATEGORY_DEFAULT_DIMENSIONS['SEDAN']

    const finalLength = input.lengthMm && input.lengthMm > 0 ? input.lengthMm : defaultDims.lengthMm
    const finalWidth = input.widthMm && input.widthMm > 0 ? input.widthMm : defaultDims.widthMm
    const finalHeight = input.heightMm && input.heightMm > 0 ? input.heightMm : defaultDims.heightMm

    // Check if already exists in DB
    if (isSupabaseConfigured()) {
      try {
        const existing = await this.getVehicleByRegistration(input.organizationId, normalized)
        if (existing) {
          return existing
        }

        const { data, error } = await supabase
          .from('vehicles')
          .insert({
            organization_id: input.organizationId,
            registration_number: normalized,
            category_id: categoryKey,
            length_mm: finalLength,
            width_mm: finalWidth,
            height_mm: finalHeight,
            metadata: input.metadata || {},
          })
          .select('*')
          .single()

        if (!error && data) {
          const rec: VehicleRecord = {
            id: data.id,
            organizationId: data.organization_id,
            registrationNumber: data.registration_number,
            normalizedPlate: data.registration_number,
            categoryId: data.category_id,
            lengthMm: data.length_mm,
            widthMm: data.width_mm,
            heightMm: data.height_mm,
            metadata: data.metadata,
            createdAt: data.created_at,
            updatedAt: data.updated_at,
          }
          inMemoryVehicles.set(normalized, rec)
          return rec
        }
      } catch (err) {
        console.warn('Vehicle registration Supabase fallback to memory:', err)
      }
    }

    // In-memory record creation
    const existing = inMemoryVehicles.get(normalized)
    if (existing) return existing

    const newRecord: VehicleRecord = {
      id: crypto.randomUUID ? crypto.randomUUID() : `veh-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      organizationId: input.organizationId,
      registrationNumber: normalized,
      normalizedPlate: normalized,
      categoryId: categoryKey,
      lengthMm: finalLength,
      widthMm: finalWidth,
      heightMm: finalHeight,
      metadata: input.metadata || {},
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }
    inMemoryVehicles.set(normalized, newRecord)
    return newRecord
  }

  /**
   * Helper alias for getOrCreateVehicle
   */
  async getOrCreateVehicle(
    organizationId: string,
    registrationNumber: string,
    categoryId: string = 'SEDAN'
  ): Promise<VehicleRecord> {
    return this.registerOrGetVehicle({
      organizationId,
      registrationNumber,
      categoryId,
    })
  }

  /**
   * Helper to clear in-memory cache (for testing)
   */
  clearCache(): void {
    inMemoryVehicles.clear()
  }
}

export const vehicleService = new VehicleService()

