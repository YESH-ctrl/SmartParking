/**
 * Vehicle Dimension Validator Algorithm
 * Validates vehicle length, width, height, and wheelbase against facility physical thresholds.
 */

export interface VehicleDimensionsMm {
  lengthMm: number
  widthMm: number
  heightMm: number
  wheelbaseMm?: number
}

export interface FacilityEnvelopeLimits {
  maxLengthMm: number
  maxWidthMm: number
  maxHeightMm: number
  minHeightMm?: number
}

export interface DimensionValidationResult {
  valid: boolean
  code: 'VALID' | 'LENGTH_EXCEEDS' | 'WIDTH_EXCEEDS' | 'HEIGHT_EXCEEDS' | 'ZERO_OR_NEGATIVE_DIMENSIONS'
  message: string
  normalizedDimensions: VehicleDimensionsMm
}

export const DEFAULT_FACILITY_LIMITS: FacilityEnvelopeLimits = {
  maxLengthMm: 7000,
  maxWidthMm: 2600,
  maxHeightMm: 2800,
  minHeightMm: 800,
}

export class VehicleDimensionValidator {
  /**
   * Validates vehicle dimensional envelope against facility physical thresholds
   */
  static validate(
    dimensions: VehicleDimensionsMm,
    limits: FacilityEnvelopeLimits = DEFAULT_FACILITY_LIMITS
  ): DimensionValidationResult {
    const { lengthMm, widthMm, heightMm } = dimensions

    if (lengthMm <= 0 || widthMm <= 0 || heightMm <= 0) {
      return {
        valid: false,
        code: 'ZERO_OR_NEGATIVE_DIMENSIONS',
        message: 'Vehicle dimensions must be positive non-zero values.',
        normalizedDimensions: dimensions,
      }
    }

    if (heightMm > limits.maxHeightMm) {
      return {
        valid: false,
        code: 'HEIGHT_EXCEEDS',
        message: `Vehicle height (${heightMm}mm) exceeds facility ceiling clearance (${limits.maxHeightMm}mm).`,
        normalizedDimensions: dimensions,
      }
    }

    if (widthMm > limits.maxWidthMm) {
      return {
        valid: false,
        code: 'WIDTH_EXCEEDS',
        message: `Vehicle width (${widthMm}mm) exceeds facility entrance barrier width (${limits.maxWidthMm}mm).`,
        normalizedDimensions: dimensions,
      }
    }

    if (lengthMm > limits.maxLengthMm) {
      return {
        valid: false,
        code: 'LENGTH_EXCEEDS',
        message: `Vehicle length (${lengthMm}mm) exceeds maximum facility bay envelope (${limits.maxLengthMm}mm).`,
        normalizedDimensions: dimensions,
      }
    }

    return {
      valid: true,
      code: 'VALID',
      message: 'Vehicle dimensional envelope is valid for facility entry.',
      normalizedDimensions: {
        lengthMm: Math.round(lengthMm),
        widthMm: Math.round(widthMm),
        heightMm: Math.round(heightMm),
        wheelbaseMm: dimensions.wheelbaseMm ? Math.round(dimensions.wheelbaseMm) : undefined,
      },
    }
  }
}

