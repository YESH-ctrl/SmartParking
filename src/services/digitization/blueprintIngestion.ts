import { supabase, isSupabaseConfigured } from '@/services/supabase/supabaseClient'
import { BlueprintFormat } from '@/types/digitization'

export interface BlueprintIngestionResult {
  success: boolean
  fileId: string
  fileName: string
  fileFormat: BlueprintFormat
  fileSizeBytes: number
  storageBucket: string
  storagePath: string
  publicUrl: string
  previewPath?: string
  dimensions?: { width: number; height: number; aspectRatio: number }
  error?: string
}

export const SUPPORTED_BLUEPRINT_FORMATS: Record<string, BlueprintFormat> = {
  'image/png': 'PNG',
  'image/jpeg': 'JPEG',
  'image/jpg': 'JPG',
  'image/svg+xml': 'SVG',
  'application/pdf': 'PDF',
  'application/dxf': 'DXF',
  'image/vnd.dxf': 'DXF',
  'application/acad': 'DWG',
  'application/x-dwg': 'DWG',
}

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024 // 50MB

export class BlueprintIngestionService {
  /**
   * Validate uploaded blueprint file metadata and format
   */
  validateFile(file: File | { name: string; size: number; type: string }): {
    isValid: boolean
    format?: BlueprintFormat
    error?: string
  } {
    if (file.size > MAX_FILE_SIZE_BYTES) {
      return {
        isValid: false,
        error: `File size exceeds maximum allowable limit of 50MB (${(file.size / (1024 * 1024)).toFixed(1)}MB).`,
      }
    }

    // Check MIME type
    let format = SUPPORTED_BLUEPRINT_FORMATS[file.type.toLowerCase()]
    if (!format) {
      // Fallback: check file extension
      const ext = file.name.split('.').pop()?.toUpperCase()
      if (ext === 'PNG') format = 'PNG'
      else if (ext === 'JPG' || ext === 'JPEG') format = 'JPEG'
      else if (ext === 'SVG') format = 'SVG'
      else if (ext === 'PDF') format = 'PDF'
      else if (ext === 'DXF') format = 'DXF'
      else if (ext === 'DWG') format = 'DWG'
    }

    if (!format) {
      return {
        isValid: false,
        error: `Unsupported file format. Supported formats: PNG, JPG, JPEG, SVG, PDF, DXF, DWG.`,
      }
    }

    return { isValid: true, format }
  }

  /**
   * Ingest and upload blueprint file to Supabase Storage
   */
  async ingestBlueprint(params: {
    file: File | Blob
    fileName: string
    organizationId: string
    facilityId: string
    floorId: string
    parkingMapId: string
  }): Promise<BlueprintIngestionResult> {
    const { file, fileName, organizationId, facilityId, floorId, parkingMapId } = params

    const validation = this.validateFile({
      name: fileName,
      size: file.size,
      type: file.type,
    })

    if (!validation.isValid || !validation.format) {
      return {
        success: false,
        fileId: '',
        fileName,
        fileFormat: 'PNG',
        fileSizeBytes: file.size,
        storageBucket: 'parking-blueprints',
        storagePath: '',
        publicUrl: '',
        error: validation.error || 'Validation failed',
      }
    }

    const ext = fileName.split('.').pop()?.toLowerCase() || 'jpeg'
    const storageBucket = 'parking-blueprints'
    const storagePath = `${organizationId}/${facilityId}/${floorId}/${parkingMapId}/original/blueprint.${ext}`
    const previewPath = `${organizationId}/${facilityId}/${floorId}/${parkingMapId}/previews/blueprint-preview.${ext}`

    if (!isSupabaseConfigured()) {
      // Offline fallback: Use local static blueprint
      return {
        success: true,
        fileId: `local-${Date.now()}`,
        fileName,
        fileFormat: validation.format,
        fileSizeBytes: file.size,
        storageBucket,
        storagePath,
        publicUrl: '/Parking_slot.jpeg',
        previewPath: '/Parking_slot.jpeg',
        dimensions: { width: 736, height: 434, aspectRatio: 736 / 434 },
      }
    }

    try {
      const { data, error } = await supabase.storage
        .from(storageBucket)
        .upload(storagePath, file, {
          contentType: file.type || 'image/jpeg',
          upsert: true,
        })

      if (error) {
        return {
          success: false,
          fileId: '',
          fileName,
          fileFormat: validation.format,
          fileSizeBytes: file.size,
          storageBucket,
          storagePath,
          publicUrl: '',
          error: error.message,
        }
      }

      // Upload preview copy
      await supabase.storage
        .from(storageBucket)
        .upload(previewPath, file, {
          contentType: file.type || 'image/jpeg',
          upsert: true,
        })

      const { data: urlData } = supabase.storage
        .from(storageBucket)
        .getPublicUrl(storagePath)

      return {
        success: true,
        fileId: data.path,
        fileName,
        fileFormat: validation.format,
        fileSizeBytes: file.size,
        storageBucket,
        storagePath: data.path,
        publicUrl: urlData.publicUrl,
        previewPath,
        dimensions: { width: 736, height: 434, aspectRatio: 736 / 434 },
      }
    } catch (err: any) {
      return {
        success: false,
        fileId: '',
        fileName,
        fileFormat: validation.format,
        fileSizeBytes: file.size,
        storageBucket,
        storagePath,
        publicUrl: '',
        error: err.message || 'Unknown ingestion error',
      }
    }
  }
}

export const blueprintIngestionService = new BlueprintIngestionService()

