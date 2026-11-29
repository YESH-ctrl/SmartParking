import { supabase, isSupabaseConfigured } from './supabaseClient'
import { ParkingSlot, ParkingSlotStatus } from '@/types/parking'
import { VehicleCategory } from '@/types/vehicle'
import { ExtractedMapElement, ExtractedSlotCandidate, MapVersionMetadata } from '@/types/digitization'

export interface SupabaseSlotRow {
  id: string
  organization_id: string
  facility_id: string
  floor_id: string
  slot_code: string
  row_code: string
  slot_number: string
  zone_id: string | null
  slot_type: string
  length_mm: number
  width_mm: number
  height_clearance_mm: number
  supported_vehicle_categories: string[]
  current_status: string
  active_session_id: string | null
  is_enabled: boolean
  is_accessible: boolean
  has_ev_charging: boolean
  entry_distance_meters: number
  state_version: number
  created_at: string
  updated_at: string
}

export interface SupabaseMapElementRow {
  id: string
  map_version_id: string
  parking_slot_id: string | null
  element_type: string
  geometry: {
    x?: number
    y?: number
    width?: number
    height?: number
    orientation?: 'H' | 'V'
    polygonPoints?: string
    points?: string
    d?: string
    radius?: number
  }
  properties: Record<string, any>
  display_order: number
}

export interface SupabaseFloorRow {
  id: string
  facility_id: string
  floor_name: string
  floor_number: number
  display_order: number
  is_active: boolean
  max_clearance_height_mm: number
}

export interface SupabaseFacilityRow {
  id: string
  organization_id: string
  name: string
  facility_code: string
  address: string
  timezone: string
  is_active: boolean
}

export interface SupabaseParkingMapRow {
  id: string
  facility_id: string
  floor_id: string
  map_name: string
  map_code: string
  description: string
  active_version_id: string | null
  is_active: boolean
}

export interface SlotDetailedInfo {
  slot: SupabaseSlotRow
  history: Array<{
    id: string
    previous_status: string | null
    new_status: string
    event_timestamp: string
    change_source: string
    changed_by: string
  }>
  associatedCamera?: {
    id: string
    camera_code: string
    camera_name: string
    connection_status: string
  }
  activeSession?: {
    id: string
    session_status: string
    entry_time: string
    vehicle?: {
      registration_number: string
      category_id: string
    }
  }
}

// Map Database Status to Frontend Slot Status
export function mapDbStatusToFrontend(dbStatus: string): ParkingSlotStatus {
  switch (dbStatus) {
    case 'available':
      return 'FREE'
    case 'allocated':
      return 'RESERVED'
    case 'occupied':
      return 'OCCUPIED'
    case 'temporarily_unavailable':
      return 'RELEASING'
    case 'disabled':
      return 'OUT_OF_SERVICE'
    case 'verification_required':
      return 'PENDING_VERIFICATION'
    default:
      return 'FREE'
  }
}

export function mapFrontendStatusToDb(feStatus: ParkingSlotStatus): string {
  switch (feStatus) {
    case 'FREE':
      return 'available'
    case 'RESERVED':
      return 'allocated'
    case 'OCCUPIED':
      return 'occupied'
    case 'RELEASING':
      return 'temporarily_unavailable'
    case 'OUT_OF_SERVICE':
      return 'disabled'
    case 'PENDING_VERIFICATION':
      return 'verification_required'
    default:
      return 'available'
  }
}

class SupabaseParkingService {
  /**
   * Fetch all organizations
   */
  async getOrganizations(): Promise<{ data: any[] | null; error: any }> {
    if (!isSupabaseConfigured()) return { data: null, error: 'Not configured' }
    try {
      const { data, error } = await supabase.from('organizations').select('*')
      return { data, error }
    } catch (err) {
      return { data: null, error: err }
    }
  }

  /**
   * Fetch facilities for an organization
   */
  async getFacilities(organizationId?: string): Promise<{ data: SupabaseFacilityRow[] | null; error: any }> {
    if (!isSupabaseConfigured()) return { data: null, error: 'Not configured' }
    try {
      let query = supabase.from('facilities').select('*')
      if (organizationId) {
        query = query.eq('organization_id', organizationId)
      }
      const { data, error } = await query
      return { data: data as SupabaseFacilityRow[], error }
    } catch (err) {
      return { data: null, error: err }
    }
  }

  /**
   * Fetch floors for a facility
   */
  async getFloors(facilityId?: string): Promise<{ data: SupabaseFloorRow[] | null; error: any }> {
    if (!isSupabaseConfigured()) return { data: null, error: 'Not configured' }
    try {
      let query = supabase.from('floors').select('*')
      if (facilityId) {
        query = query.eq('facility_id', facilityId)
      }
      query = query.order('display_order', { ascending: true })
      const { data, error } = await query
      return { data: data as SupabaseFloorRow[], error }
    } catch (err) {
      return { data: null, error: err }
    }
  }

  /**
   * Fetch parking maps for a floor
   */
  async getParkingMaps(floorId?: string): Promise<{ data: SupabaseParkingMapRow[] | null; error: any }> {
    if (!isSupabaseConfigured()) return { data: null, error: 'Not configured' }
    try {
      let query = supabase.from('parking_maps').select('*')
      if (floorId) {
        query = query.eq('floor_id', floorId)
      }
      const { data, error } = await query
      return { data: data as SupabaseParkingMapRow[], error }
    } catch (err) {
      return { data: null, error: err }
    }
  }

  /**
   * Fetch map versions for a parking map
   */
  async getMapVersions(parkingMapId?: string): Promise<{ data: MapVersionMetadata[] | null; error: any }> {
    if (!isSupabaseConfigured()) return { data: null, error: 'Not configured' }
    try {
      let query = supabase.from('map_versions').select('*')
      if (parkingMapId) {
        query = query.eq('parking_map_id', parkingMapId)
      }
      query = query.order('version_number', { ascending: false })
      const { data, error } = await query
      return { data: data as MapVersionMetadata[], error }
    } catch (err) {
      return { data: null, error: err }
    }
  }

  /**
   * Fetch active published map version for a map
   */
  async getActiveMapVersion(parkingMapId: string): Promise<{ data: MapVersionMetadata | null; error: any }> {
    if (!isSupabaseConfigured()) return { data: null, error: 'Not configured' }
    try {
      // 1. Get map to find active_version_id
      const { data: mapData, error: mapError } = await supabase
        .from('parking_maps')
        .select('active_version_id')
        .eq('id', parkingMapId)
        .single()

      if (mapError || !mapData?.active_version_id) {
        // Fallback: pick the latest published version
        const { data: verData, error: verError } = await supabase
          .from('map_versions')
          .select('*')
          .eq('parking_map_id', parkingMapId)
          .eq('status', 'published')
          .order('version_number', { ascending: false })
          .limit(1)
          .single()

        return { data: verData as MapVersionMetadata, error: verError }
      }

      const { data: verData, error: verError } = await supabase
        .from('map_versions')
        .select('*')
        .eq('id', mapData.active_version_id)
        .single()

      return { data: verData as MapVersionMetadata, error: verError }
    } catch (err) {
      return { data: null, error: err }
    }
  }

  /**
   * Fetch versioned CAD blueprint geometry from map_elements table
   */
  async getMapElements(mapVersionId?: string): Promise<{ data: SupabaseMapElementRow[] | null; error: any }> {
    if (!isSupabaseConfigured()) return { data: null, error: 'Not configured' }
    try {
      let query = supabase.from('map_elements').select('*')
      if (mapVersionId) {
        query = query.eq('map_version_id', mapVersionId)
      }
      query = query.order('display_order', { ascending: true })

      const { data, error } = await query
      return { data: data as SupabaseMapElementRow[], error }
    } catch (err) {
      return { data: null, error: err }
    }
  }

  /**
   * Fetch live slot inventory from Supabase parking_slots table
   */
  async getParkingSlots(floorId?: string): Promise<{ data: SupabaseSlotRow[] | null; error: any }> {
    if (!isSupabaseConfigured()) return { data: null, error: 'Not configured' }
    try {
      let query = supabase.from('parking_slots').select('*')
      if (floorId) {
        query = query.eq('floor_id', floorId)
      }
      query = query.order('slot_number', { ascending: true })

      const { data, error } = await query
      return { data: data as SupabaseSlotRow[], error }
    } catch (err) {
      return { data: null, error: err }
    }
  }

  /**
   * Alias for backward compatibility
   */
  async fetchSlots(floorId?: string) {
    return this.getParkingSlots(floorId)
  }

  /**
   * Alias for backward compatibility
   */
  async fetchMapElements(mapVersionId?: string) {
    return this.getMapElements(mapVersionId)
  }

  /**
   * Fetch detailed information for a single slot by its permanent UUID (Phase 9)
   */
  async getSlotDetails(slotId: string): Promise<{ data: SlotDetailedInfo | null; error: any }> {
    if (!isSupabaseConfigured()) return { data: null, error: 'Not configured' }
    try {
      // 1. Slot Record
      const { data: slot, error: slotErr } = await supabase
        .from('parking_slots')
        .select('*')
        .eq('id', slotId)
        .single()

      if (slotErr || !slot) return { data: null, error: slotErr }

      // 2. Recent Status History (paginated top 10)
      const { data: history } = await supabase
        .from('slot_status_history')
        .select('id, previous_status, new_status, event_timestamp, change_source, changed_by')
        .eq('parking_slot_id', slotId)
        .order('event_timestamp', { ascending: false })
        .limit(10)

      // 3. Associated Camera
      let associatedCamera: any = undefined
      const { data: camAssoc } = await supabase
        .from('camera_slot_associations')
        .select('camera_id')
        .eq('parking_slot_id', slotId)
        .eq('is_active', true)
        .limit(1)

      if (camAssoc && camAssoc.length > 0) {
        const { data: cam } = await supabase
          .from('cameras')
          .select('id, camera_code, camera_name, connection_status')
          .eq('id', camAssoc[0].camera_id)
          .single()
        if (cam) associatedCamera = cam
      }

      // 4. Active Session
      let activeSession: any = undefined
      if (slot.active_session_id) {
        const { data: sess } = await supabase
          .from('parking_sessions')
          .select('id, session_status, entry_time, vehicle_id')
          .eq('id', slot.active_session_id)
          .single()

        if (sess) {
          activeSession = sess
          if (sess.vehicle_id) {
            const { data: veh } = await supabase
              .from('vehicles')
              .select('registration_number, category_id')
              .eq('id', sess.vehicle_id)
              .single()
            if (veh) activeSession.vehicle = veh
          }
        }
      }

      return {
        data: {
          slot: slot as SupabaseSlotRow,
          history: (history || []) as any,
          associatedCamera,
          activeSession,
        },
        error: null,
      }
    } catch (err) {
      return { data: null, error: err }
    }
  }

  /**
   * Save modified map geometry and slot configurations to Supabase
   */
  async saveMapGeometry(params: {
    mapVersionId: string
    elements: ExtractedMapElement[]
    slots: ExtractedSlotCandidate[]
  }): Promise<{ success: boolean; error: any }> {
    if (!isSupabaseConfigured()) return { success: false, error: 'Not configured' }
    const { mapVersionId, elements, slots } = params

    try {
      // 1. Update parking slots properties (dimensions, coordinates, supported categories)
      for (const s of slots) {
        await supabase
          .from('parking_slots')
          .update({
            slot_code: s.slotCode,
            row_code: s.rowCode,
            slot_type: s.slotType,
            length_mm: s.dimensionsMm.length,
            width_mm: s.dimensionsMm.width,
            height_clearance_mm: s.dimensionsMm.heightClearance,
            supported_vehicle_categories: s.supportedCategories,
            is_accessible: s.isAccessible,
            has_ev_charging: s.hasEvCharging,
            entry_distance_meters: s.entryDistanceMeters,
            updated_at: new Date().toISOString(),
          })
          .eq('id', s.slotUuid)
      }

      // 2. Upsert map elements for this version
      const elementRows = elements.map((e, index) => ({
        map_version_id: mapVersionId,
        element_type: e.elementType,
        geometry: e.geometry,
        properties: e.properties,
        display_order: e.displayOrder || index + 1,
        updated_at: new Date().toISOString(),
      }))

      // Clear existing non-slot elements and re-insert for this version
      await supabase.from('map_elements').delete().eq('map_version_id', mapVersionId)
      const { error: insertErr } = await supabase.from('map_elements').insert(elementRows)
      if (insertErr) return { success: false, error: insertErr }

      return { success: true, error: null }
    } catch (err) {
      return { success: false, error: err }
    }
  }

  /**
   * Create a new draft map version (Phase 10)
   */
  async createDraftMapVersion(params: {
    parkingMapId: string
    blueprintPath: string
    notes?: string
  }): Promise<{ data: MapVersionMetadata | null; error: any }> {
    if (!isSupabaseConfigured()) return { data: null, error: 'Not configured' }
    const { parkingMapId, blueprintPath, notes } = params

    try {
      // Get highest version number
      const { data: versions } = await supabase
        .from('map_versions')
        .select('version_number')
        .eq('parking_map_id', parkingMapId)
        .order('version_number', { ascending: false })
        .limit(1)

      const nextVersion = (versions?.[0]?.version_number || 1) + 1

      const { data, error } = await supabase
        .from('map_versions')
        .insert({
          parking_map_id: parkingMapId,
          version_number: nextVersion,
          original_blueprint_path: blueprintPath,
          coordinate_system: 'LOCAL_PIXEL_CAD',
          coordinate_unit: 'PX',
          calibration_metadata: {
            viewBox: '0 0 736 434',
            width: 736,
            height: 434,
            scaleRatioMmPerPx: 34.78,
            notes,
          },
          status: 'draft',
        })
        .select()
        .single()

      return { data: data as MapVersionMetadata, error }
    } catch (err) {
      return { data: null, error: err }
    }
  }

  /**
   * Publish a map version and set it as the active version for the parking map
   */
  async publishMapVersion(params: {
    parkingMapId: string
    mapVersionId: string
  }): Promise<{ success: boolean; error: any }> {
    if (!isSupabaseConfigured()) return { success: false, error: 'Not configured' }
    const { parkingMapId, mapVersionId } = params

    try {
      // 1. Mark version as published
      const { error: verErr } = await supabase
        .from('map_versions')
        .update({
          status: 'published',
          published_at: new Date().toISOString(),
        })
        .eq('id', mapVersionId)

      if (verErr) return { success: false, error: verErr }

      // 2. Set as active_version_id on parking_map
      const { error: mapErr } = await supabase
        .from('parking_maps')
        .update({
          active_version_id: mapVersionId,
          updated_at: new Date().toISOString(),
        })
        .eq('id', parkingMapId)

      if (mapErr) return { success: false, error: mapErr }

      return { success: true, error: null }
    } catch (err) {
      return { success: false, error: err }
    }
  }

  /**
   * Fetch aggregated floor slot availability metrics from view_floor_slot_availability
   */
  async fetchFloorAvailability(floorId?: string): Promise<{ data: any; error: any }> {
    if (!isSupabaseConfigured()) {
      return { data: null, error: 'Supabase not configured' }
    }

    try {
      let query = supabase.from('view_floor_slot_availability').select('*')
      if (floorId) {
        query = query.eq('floor_id', floorId)
      }
      const { data, error } = await query
      return { data, error }
    } catch (err) {
      return { data: null, error: err }
    }
  }

  /**
   * Perform atomic slot allocation using transactional PostgreSQL stored procedure
   */
  async allocateSlotAtomic(params: {
    sessionId: string
    vehicleId: string
    categoryId: string
    lengthMm: number
    widthMm: number
    heightMm: number
    facilityId: string
    floorId: string
  }): Promise<{ data: any; error: any }> {
    if (!isSupabaseConfigured()) {
      return { data: null, error: 'Supabase not configured' }
    }

    try {
      const { data, error } = await supabase.rpc('allocate_slot_atomic', {
        p_session_id: params.sessionId,
        p_vehicle_id: params.vehicleId,
        p_category_id: params.categoryId,
        p_length_mm: params.lengthMm,
        p_width_mm: params.widthMm,
        p_height_mm: params.heightMm,
        p_facility_id: params.facilityId,
        p_floor_id: params.floorId,
      })

      return { data, error }
    } catch (err) {
      return { data: null, error: err }
    }
  }

  /**
   * Update slot status in Supabase and increment state_version
   */
  async updateSlotStatus(slotId: string, status: ParkingSlotStatus, reason?: string): Promise<{ error: any }> {
    if (!isSupabaseConfigured()) {
      return { error: 'Supabase not configured' }
    }

    const dbStatus = mapFrontendStatusToDb(status)
    try {
      const { error } = await supabase
        .from('parking_slots')
        .update({
          current_status: dbStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('id', slotId)

      return { error }
    } catch (err) {
      return { error: err }
    }
  }

  /**
   * Subscribe to Scoped Realtime Broadcast Channel: org:{orgId}:facility:{facId}:floor:{floorId}
   */
  subscribeToFloorBroadcast(
    orgId: string,
    facilityId: string,
    floorId: string,
    onMessage: (event: string, payload: any) => void
  ) {
    if (!isSupabaseConfigured()) {
      return () => { }
    }

    const channelName = `org:${orgId}:facility:${facilityId}:floor:${floorId}`
    const channel = supabase.channel(channelName, {
      config: {
        broadcast: { ack: false, self: false },
      },
    })

    channel
      .on('broadcast', { event: '*' }, ({ event, payload }) => {
        onMessage(event, payload)
      })
      .subscribe(status => {
        if (status === 'SUBSCRIBED') {
          console.log(`[Supabase Realtime] Subscribed to broadcast channel: ${channelName}`)
        }
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }

  /**
   * Broadcast compact event payload to authorized floor channel
   */
  async broadcastEvent(
    orgId: string,
    facilityId: string,
    floorId: string,
    event: string,
    payload: Record<string, any>
  ) {
    if (!isSupabaseConfigured()) return

    const channelName = `org:${orgId}:facility:${facilityId}:floor:${floorId}`
    const channel = supabase.channel(channelName)
    await channel.send({
      type: 'broadcast',
      event,
      payload,
    })
  }
}

export const supabaseParkingService = new SupabaseParkingService()
