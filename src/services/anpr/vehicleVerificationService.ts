import { vehicleToSlotVerificationEngine } from '../camera/vehicleToSlotVerificationEngine'
import { normalizePlate } from '../allocation/vehicleService'

export interface VerifyVehicleAtSlotInput {
  facilityId?: string
  slotCode: string
  detectedPlate: string
  expectedPlate: string
  detectionConfidence?: number
  cameraCode?: string
}

export interface VerifyVehicleAtSlotResult {
  isMatch: boolean
  alertRequired: boolean
  outcome: string
  slotCode: string
  detectedPlate: string
  expectedPlate: string
  confidence: number
}

class VehicleVerificationService {
  /**
   * Performs real-time ANPR verification of vehicle identity at parking slot
   */
  async verifyVehicleAtSlot(input: VerifyVehicleAtSlotInput): Promise<VerifyVehicleAtSlotResult> {
    const normDetected = normalizePlate(input.detectedPlate)
    const normExpected = normalizePlate(input.expectedPlate)
    const confidence = input.detectionConfidence ?? 95.0
    const isMatch = normDetected === normExpected && confidence >= 80.0

    // Feed event to camera occupancy verification engine
    if (input.cameraCode) {
      try {
        await vehicleToSlotVerificationEngine.verifyOccupancyDetection({
          cameraCode: input.cameraCode,
          slotCode: input.slotCode,
          detectedPlate: input.detectedPlate,
          confidence,
          isStationary: true,
        })
      } catch (err) {
        console.warn('Occupancy engine logging notice:', err)
      }
    }

    return {
      isMatch,
      alertRequired: !isMatch,
      outcome: isMatch ? 'verified_match' : 'wrong_vehicle',
      slotCode: input.slotCode,
      detectedPlate: normDetected,
      expectedPlate: normExpected,
      confidence,
    }
  }
}

export const vehicleVerificationService = new VehicleVerificationService()

