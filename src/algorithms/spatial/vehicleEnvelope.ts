/**
 * Vehicle Envelope Geometry
 * Computes 2D bounding polygon and dynamic door-opening clearance buffers.
 */

import { VehicleDimensionsMm } from '../compatibility/vehicleDimensionValidator'

export interface SpatialEnvelope {
  center: { x: number; y: number }
  widthMm: number
  lengthMm: number
  doorOpeningEnvelopeMm: {
    leftExtensionMm: number
    rightExtensionMm: number
  }
  turningRadiusMm?: number
}

export class VehicleEnvelopeCalculator {
  /**
   * Generates a spatial envelope including required door-swing clearance
   */
  static computeEnvelope(
    dimensions: VehicleDimensionsMm,
    doorSwingAngleDegrees: number = 45
  ): SpatialEnvelope {
    // Door opening typically extends 450mm - 750mm depending on vehicle width
    const doorExtensionMm = Math.min(
      850,
      Math.max(400, Math.round(dimensions.widthMm * 0.35 * Math.sin((doorSwingAngleDegrees * Math.PI) / 180)))
    )

    return {
      center: { x: 0, y: 0 },
      lengthMm: dimensions.lengthMm,
      widthMm: dimensions.widthMm,
      doorOpeningEnvelopeMm: {
        leftExtensionMm: doorExtensionMm,
        rightExtensionMm: doorExtensionMm,
      },
      turningRadiusMm: Math.round(dimensions.lengthMm * 2.2),
    }
  }
}

