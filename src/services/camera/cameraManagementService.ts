import { supabase, isSupabaseConfigured } from '../supabase/supabaseClient'
import { CameraDeviceRecord, CameraType, CameraConnectionStatus } from '@/types/entry'

// Standard Initial Camera Roster based on CAD Parking Blueprint
export const INITIAL_BLUEPRINT_CAMERAS: CameraDeviceRecord[] = [
  {
    id: '00000000-0000-0000-0000-000000000010',
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000001',
    floorId: '00000000-0000-0000-0000-000000000002',
    cameraCode: 'CAM_ENTRY_01',
    cameraName: 'Ingreso Gate High-Speed ANPR',
    cameraType: 'ENTRY_ANPR',
    locationDescription: 'Main Ingress Gate lane 1 overhead gantry',
    connectionStatus: 'ONLINE',
    lastHeartbeatAt: new Date().toISOString(),
    associatedSlots: [],
  },
  {
    id: '00000000-0000-0000-0000-000000000011',
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000001',
    floorId: '00000000-0000-0000-0000-000000000002',
    cameraCode: 'CAM_EXIT_01',
    cameraName: 'Salida Gate Departure ANPR',
    cameraType: 'EXIT_ANPR',
    locationDescription: 'Main Exit Barrier check station',
    connectionStatus: 'ONLINE',
    lastHeartbeatAt: new Date().toISOString(),
    associatedSlots: [],
  },
  {
    id: '00000000-0000-0000-0000-000000000012',
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000001',
    floorId: '00000000-0000-0000-0000-000000000002',
    cameraCode: 'CAM_ROW_A',
    cameraName: 'Row A Ceiling Multicamera (North)',
    cameraType: 'OVERHEAD_OCCUPANCY',
    locationDescription: 'North perimeter bays A01 - A20',
    connectionStatus: 'ONLINE',
    lastHeartbeatAt: new Date().toISOString(),
    associatedSlots: Array.from({ length: 20 }, (_, i) => `A${(i + 1).toString().padStart(2, '0')}`),
  },
  {
    id: '00000000-0000-0000-0000-000000000013',
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000001',
    floorId: '00000000-0000-0000-0000-000000000002',
    cameraCode: 'CAM_ROW_B',
    cameraName: 'Row B Ceiling Multicamera',
    cameraType: 'OVERHEAD_OCCUPANCY',
    locationDescription: 'North-center horizontal bays B01 - B18',
    connectionStatus: 'ONLINE',
    lastHeartbeatAt: new Date().toISOString(),
    associatedSlots: Array.from({ length: 18 }, (_, i) => `B${(i + 1).toString().padStart(2, '0')}`),
  },
  {
    id: '00000000-0000-0000-0000-000000000014',
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000001',
    floorId: '00000000-0000-0000-0000-000000000002',
    cameraCode: 'CAM_ROW_C',
    cameraName: 'Row C Central Driving Aisle Camera',
    cameraType: 'OVERHEAD_OCCUPANCY',
    locationDescription: 'Central driving aisle bays C01 - C18',
    connectionStatus: 'ONLINE',
    lastHeartbeatAt: new Date().toISOString(),
    associatedSlots: Array.from({ length: 18 }, (_, i) => `C${(i + 1).toString().padStart(2, '0')}`),
  },
  {
    id: '00000000-0000-0000-0000-000000000015',
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000001',
    floorId: '00000000-0000-0000-0000-000000000002',
    cameraCode: 'CAM_ROW_D',
    cameraName: 'Row D South-Center Camera',
    cameraType: 'OVERHEAD_OCCUPANCY',
    locationDescription: 'South-center horizontal bays D01 - D18',
    connectionStatus: 'ONLINE',
    lastHeartbeatAt: new Date().toISOString(),
    associatedSlots: Array.from({ length: 18 }, (_, i) => `D${(i + 1).toString().padStart(2, '0')}`),
  },
  {
    id: '00000000-0000-0000-0000-000000000016',
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000001',
    floorId: '00000000-0000-0000-0000-000000000002',
    cameraCode: 'CAM_ROW_E',
    cameraName: 'Row E South Wall Camera',
    cameraType: 'OVERHEAD_OCCUPANCY',
    locationDescription: 'South perimeter bays E01 - E20',
    connectionStatus: 'ONLINE',
    lastHeartbeatAt: new Date().toISOString(),
    associatedSlots: Array.from({ length: 20 }, (_, i) => `E${(i + 1).toString().padStart(2, '0')}`),
  },
]

class CameraManagementService {
  private cameraMap: Map<string, CameraDeviceRecord> = new Map()

  constructor() {
    INITIAL_BLUEPRINT_CAMERAS.forEach((cam) => this.cameraMap.set(cam.cameraCode, { ...cam }))
  }

  /**
   * Get all registered cameras
   */
  async getCameras(): Promise<CameraDeviceRecord[]> {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase.from('cameras').select('*').order('camera_code')
        if (!error && data && data.length > 0) {
          return data.map((d: any) => ({
            id: d.id,
            organizationId: d.organization_id,
            facilityId: d.facility_id,
            floorId: d.floor_id,
            cameraCode: d.camera_code,
            cameraName: d.camera_name,
            cameraType: d.camera_type,
            locationDescription: d.location_description,
            connectionStatus: d.connection_status,
            lastHeartbeatAt: d.last_heartbeat_at,
            configuration: d.configuration,
            associatedSlots: this.cameraMap.get(d.camera_code)?.associatedSlots || [],
          }))
        }
      } catch (err) {
        console.warn('Error fetching cameras from Supabase:', err)
      }
    }

    return Array.from(this.cameraMap.values())
  }

  /**
   * Ingest heartbeat from physical IoT camera or edge daemon
   */
  async recordHeartbeat(cameraCode: string, latencyMs: number = 15): Promise<boolean> {
    const cam = this.cameraMap.get(cameraCode)
    const nowIso = new Date().toISOString()

    if (cam) {
      cam.lastHeartbeatAt = nowIso
      cam.connectionStatus = 'ONLINE'
    }

    if (isSupabaseConfigured() && cam) {
      try {
        await supabase
          .from('cameras')
          .update({ last_heartbeat_at: nowIso, connection_status: 'ONLINE', updated_at: nowIso })
          .eq('camera_code', cameraCode)

        await supabase.from('device_health_events').insert({
          camera_id: cam.id,
          status: 'ONLINE',
          latency_ms: latencyMs,
          details: { heartbeatTime: nowIso },
          recorded_at: nowIso,
        })
      } catch (err) {
        console.warn('Error recording heartbeat in DB:', err)
      }
    }

    return true
  }

  /**
   * Update camera connection status (e.g. simulated disconnection)
   */
  async updateCameraStatus(cameraCode: string, status: CameraConnectionStatus): Promise<boolean> {
    const cam = this.cameraMap.get(cameraCode)
    const nowIso = new Date().toISOString()

    if (cam) {
      cam.connectionStatus = status
    }

    if (isSupabaseConfigured()) {
      try {
        await supabase
          .from('cameras')
          .update({ connection_status: status, updated_at: nowIso })
          .eq('camera_code', cameraCode)

        if (cam) {
          await supabase.from('device_health_events').insert({
            camera_id: cam.id,
            status,
            details: { manualOperatorTrigger: true },
            recorded_at: nowIso,
          })
        }
      } catch (err) {
        console.warn('Error updating camera status in DB:', err)
      }
    }

    return true
  }

  /**
   * Check for cameras that have stopped reporting heartbeats
   */
  async sweepOfflineCameras(timeoutSeconds: number = 60): Promise<string[]> {
    const now = Date.now()
    const offlineCameras: string[] = []

    for (const [code, cam] of this.cameraMap.entries()) {
      const lastTime = new Date(cam.lastHeartbeatAt).getTime()
      if ((now - lastTime) / 1000 > timeoutSeconds) {
        cam.connectionStatus = 'OFFLINE'
        offlineCameras.push(code)
      }
    }

    return offlineCameras
  }
}

export const cameraManagementService = new CameraManagementService()

