export interface ANPRBoundingBox {
  x: number
  y: number
  width: number
  height: number
}

export interface ANPRResult {
  registrationNumber: string
  normalizedPlate: string
  confidence: number
  boundingBox?: ANPRBoundingBox
  detectedText: string
  imageReference?: string
  processingTimestamp: string
  provider: 'SIMULATED' | 'LOCAL_OCR' | 'EXTERNAL_API' | 'EDGE_DEVICE'
  isLowConfidence?: boolean
  metadata?: Record<string, any>
}

export interface ANPRProvider {
  name: string
  providerType: 'SIMULATED' | 'LOCAL_OCR' | 'EXTERNAL_API' | 'EDGE_DEVICE'
  recognize(image: string | Blob | File | ImageData): Promise<ANPRResult>
}

