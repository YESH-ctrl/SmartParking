import axios, { AxiosInstance } from 'axios'
import { VehicleCategory, VehicleDimensions } from '@/types/vehicle'
import { ParkingSlot, ParkingFloor, SlotFilterCriteria } from '@/types/parking'
import { ParkingTicket } from '@/types/ticket'
import { ParkingDevice } from '@/types/device'
import { NavRouteResult } from '@/types/navigation'
import { ParkingSession, CameraEvent } from '@/types/session'

export interface AllocationRequest {
  vehicleCategory: VehicleCategory
  dimensions: VehicleDimensions
  registrationNumber?: string
  hasEvCharging?: boolean
  isAccessible?: boolean
  preferredFloorId?: 'B1' | 'B2' | 'B3'
}

export interface AllocationResponse {
  success: boolean
  ticket: ParkingTicket
  session?: ParkingSession
  assignedSlot: ParkingSlot
  floor: ParkingFloor
  route?: NavRouteResult
  allocationReason: string
}

export interface GateEntryRequest {
  vehicleCategory: VehicleCategory
  registrationNumber: string
  detectionMethod: 'MANUAL' | 'ANPR' | 'AI_CLASSIFICATION'
}

export interface GateExitRequest {
  ticketTokenOrId: string
  paymentMethod?: 'FASTAG' | 'UPI' | 'CARD' | 'CASH'
}

export interface GateExitResponse {
  success: boolean
  ticket: ParkingTicket
  feeAmount: number
  durationMinutes: number
  message: string
}

export interface AnalyticsOverviewResponse {
  totalCapacity: number
  availableCount: number
  occupiedCount: number
  reservedCount: number
  outOfServiceCount: number
  utilizationRate: number
  todayEntries: number
  todayExits: number
}

// Configuration flag: toggle between FastAPI backend or local mock service
export const API_CONFIG = {
  USE_BACKEND_API: false, // Set to true when FastAPI backend is running on http://localhost:8000
  BASE_URL: 'http://localhost:8000/api/v1',
}

class ParkingApiService {
  private client: AxiosInstance

  constructor() {
    this.client = axios.create({
      baseURL: API_CONFIG.BASE_URL,
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json',
      },
    })
  }

  // 1. Blueprint Management APIs
  public async uploadBlueprint(file: File, floorId: string): Promise<{ success: boolean; blueprintId: string }> {
    if (API_CONFIG.USE_BACKEND_API) {
      const formData = new FormData()
      formData.append('file', file)
      formData.append('floorId', floorId)
      const res = await this.client.post('/blueprints/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })
      return res.data
    }
    return { success: true, blueprintId: 'bp-cad-auto-extracted' }
  }

  public async getBlueprints(): Promise<any[]> {
    if (API_CONFIG.USE_BACKEND_API) {
      const res = await this.client.get('/blueprints')
      return res.data
    }
    return [{ id: 'bp-1', name: 'Floor B1 AutoCAD Extraction', totalSlots: 111 }]
  }

  public async validateBlueprint(id: string): Promise<{ valid: boolean; errors: string[] }> {
    if (API_CONFIG.USE_BACKEND_API) {
      const res = await this.client.post(`/blueprints/${id}/validate`)
      return res.data
    }
    return { valid: true, errors: [] }
  }

  public async publishBlueprint(id: string, notes: string): Promise<{ success: boolean; version: string }> {
    if (API_CONFIG.USE_BACKEND_API) {
      const res = await this.client.post(`/blueprints/${id}/publish`, { notes })
      return res.data
    }
    return { success: true, version: 'V2.0' }
  }

  // 2. Parking Slot APIs
  public async getSlots(filters?: SlotFilterCriteria): Promise<ParkingSlot[]> {
    if (API_CONFIG.USE_BACKEND_API) {
      const response = await this.client.get<ParkingSlot[]>('/parking/slots', { params: filters })
      return response.data
    }
    throw new Error('Local mock slots dispatched directly through store')
  }

  public async getSlotById(id: string): Promise<ParkingSlot> {
    if (API_CONFIG.USE_BACKEND_API) {
      const response = await this.client.get<ParkingSlot>(`/parking/slots/${id}`)
      return response.data
    }
    throw new Error('Local mock slot dispatched directly through store')
  }

  public async updateSlot(id: string, updates: Partial<ParkingSlot>): Promise<ParkingSlot> {
    if (API_CONFIG.USE_BACKEND_API) {
      const response = await this.client.patch<ParkingSlot>(`/parking/slots/${id}`, updates)
      return response.data
    }
    throw new Error('Local mock slot dispatched directly through store')
  }

  // 3. Allocation APIs
  public async allocate(request: AllocationRequest): Promise<AllocationResponse> {
    if (API_CONFIG.USE_BACKEND_API) {
      const response = await this.client.post<AllocationResponse>('/parking/allocate', request)
      return response.data
    }
    throw new Error('Local mock allocation dispatched directly through store')
  }

  public async getAvailability(): Promise<AnalyticsOverviewResponse> {
    if (API_CONFIG.USE_BACKEND_API) {
      const response = await this.client.get<AnalyticsOverviewResponse>('/parking/availability')
      return response.data
    }
    throw new Error('Local mock availability dispatched directly through store')
  }

  // 4. Session APIs
  public async getSessions(): Promise<ParkingSession[]> {
    if (API_CONFIG.USE_BACKEND_API) {
      const res = await this.client.get<ParkingSession[]>('/parking/sessions')
      return res.data
    }
    throw new Error('Dispatched via store')
  }

  public async verifySession(sessionId: string, verifiedSlotId?: string): Promise<{ success: boolean }> {
    if (API_CONFIG.USE_BACKEND_API) {
      const res = await this.client.post(`/parking/sessions/${sessionId}/verify`, { verifiedSlotId })
      return res.data
    }
    return { success: true }
  }

  public async completeSession(sessionId: string): Promise<{ success: boolean }> {
    if (API_CONFIG.USE_BACKEND_API) {
      const res = await this.client.post(`/parking/sessions/${sessionId}/complete`)
      return res.data
    }
    return { success: true }
  }

  // 5. Cameras & IoT APIs
  public async getCameras(): Promise<ParkingDevice[]> {
    if (API_CONFIG.USE_BACKEND_API) {
      const res = await this.client.get('/cameras')
      return res.data
    }
    throw new Error('Dispatched via store')
  }

  public async postCameraEvent(event: Partial<CameraEvent>): Promise<{ success: boolean; eventId: string }> {
    if (API_CONFIG.USE_BACKEND_API) {
      const res = await this.client.post('/cameras/events', event)
      return res.data
    }
    return { success: true, eventId: `evt-${Date.now()}` }
  }

  // 6. Navigation APIs
  public async getRoute(startNodeId: string, targetSlotId: string): Promise<NavRouteResult> {
    if (API_CONFIG.USE_BACKEND_API) {
      const res = await this.client.post('/navigation/route', { startNodeId, targetSlotId })
      return res.data
    }
    throw new Error('Calculated locally via Dijkstra')
  }

  // 7. Gate Entry & Exit
  public async gateEntry(request: GateEntryRequest): Promise<AllocationResponse> {
    if (API_CONFIG.USE_BACKEND_API) {
      const response = await this.client.post<AllocationResponse>('/gates/entry', request)
      return response.data
    }
    throw new Error('Local mock gate entry dispatched directly through store')
  }

  public async gateExit(request: GateExitRequest): Promise<GateExitResponse> {
    if (API_CONFIG.USE_BACKEND_API) {
      const response = await this.client.post<GateExitResponse>('/gates/exit', request)
      return response.data
    }
    throw new Error('Local mock gate exit dispatched directly through store')
  }
}

export const parkingApi = new ParkingApiService()
