import { DashboardKPIs } from '@/types/admin'
import { supabase, isSupabaseConfigured } from '../supabase/supabaseClient'
import { sessionStateMachine } from '../allocation/sessionStateMachine'
import { alertService } from './alertService'

export interface DashboardFilter {
  organizationId?: string
  facilityId?: string
  floorId?: string
  date?: string
}

class AdminDashboardService {
  /**
   * Calculates dashboard KPIs from real Supabase records with robust in-memory fallbacks
   */
  async getKPIs(filter?: DashboardFilter): Promise<DashboardKPIs> {
    let totalCapacity = 111
    let availableSlots = 98
    let allocatedSlots = 5
    let occupiedSlots = 6
    let temporarilyUnavailableSlots = 1
    let disabledSlots = 1
    let verificationRequiredSlots = 0
    let todayRevenue = 450.00
    let pendingPayments = 120.00
    let totalCamerasCount = 12
    let onlineCamerasCount = 11
    let openAlertsCount = 2

    if (isSupabaseConfigured()) {
      try {
        // 1. Fetch slots summary
        let slotQuery = supabase.from('parking_slots').select('current_status, is_enabled')
        if (filter?.facilityId) slotQuery = slotQuery.eq('facility_id', filter.facilityId)
        if (filter?.floorId) {
          const resolvedFloorId = filter.floorId === 'B1' ? '00000000-0000-0000-0000-000000000003' : filter.floorId
          slotQuery = slotQuery.eq('floor_id', resolvedFloorId)
        }

        const { data: slotData, error: slotErr } = await slotQuery
        if (!slotErr && slotData && slotData.length > 0) {
          totalCapacity = slotData.length
          availableSlots = slotData.filter((s) => s.current_status === 'available' && s.is_enabled).length
          allocatedSlots = slotData.filter((s) => s.current_status === 'allocated').length
          occupiedSlots = slotData.filter((s) => s.current_status === 'occupied').length
          temporarilyUnavailableSlots = slotData.filter(
            (s) => s.current_status === 'temporarily_unavailable'
          ).length
          disabledSlots = slotData.filter((s) => s.current_status === 'disabled' || !s.is_enabled).length
          verificationRequiredSlots = slotData.filter(
            (s) => s.current_status === 'verification_required'
          ).length
        }

        // 2. Fetch today's invoices and revenue
        const targetDate = filter?.date || new Date().toISOString().slice(0, 10)
        let invQuery = supabase
          .from('invoices')
          .select('total_amount, payment_status, created_at')
          .gte('created_at', `${targetDate}T00:00:00Z`)
          .lte('created_at', `${targetDate}T23:59:59Z`)

        if (filter?.facilityId) invQuery = invQuery.eq('facility_id', filter.facilityId)

        const { data: invData, error: invErr } = await invQuery
        if (!invErr && invData) {
          todayRevenue = invData
            .filter((inv) => inv.payment_status === 'PAID')
            .reduce((acc, inv) => acc + Number(inv.total_amount || 0), 0)

          pendingPayments = invData
            .filter((inv) => inv.payment_status === 'PENDING')
            .reduce((acc, inv) => acc + Number(inv.total_amount || 0), 0)
        }

        // 3. Fetch camera status
        let camQuery = supabase.from('cameras').select('connection_status')
        if (filter?.facilityId) camQuery = camQuery.eq('facility_id', filter.facilityId)

        const { data: camData, error: camErr } = await camQuery
        if (!camErr && camData && camData.length > 0) {
          totalCamerasCount = camData.length
          onlineCamerasCount = camData.filter((c) => c.connection_status === 'ONLINE').length
        }
      } catch (err) {
        console.warn('Error querying Supabase for Admin Dashboard KPIs:', err)
      }
    }

    // 4. Active Sessions (allocated, approaching, parked, exit_detected)
    const activeSessions = await sessionStateMachine.getActiveSessions()
    const activeSessionsCount = activeSessions.filter(
      (s) => s.currentState !== 'COMPLETED' && s.currentState !== 'CANCELLED'
    ).length

    // Vehicles inside facility: parked or occupied confirmed
    const vehiclesInsideFacility = activeSessions.filter(
      (s) => s.currentState === 'PARKING_DETECTED' || s.currentState === 'OCCUPIED_CONFIRMED'
    ).length

    // 5. Open alerts
    const alerts = await alertService.getAlerts({
      facilityId: filter?.facilityId,
      status: 'OPEN',
    })
    openAlertsCount = alerts.length

    // 6. Occupancy percentage calculation: (allocated + occupied) / usable capacity
    const usableCapacity = totalCapacity - disabledSlots
    const occupancyPercentage =
      usableCapacity > 0
        ? Math.round(((allocatedSlots + occupiedSlots) / usableCapacity) * 100 * 10) / 10
        : 0

    return {
      totalCapacity,
      availableSlots,
      allocatedSlots,
      occupiedSlots,
      temporarilyUnavailableSlots,
      disabledSlots,
      verificationRequiredSlots,
      occupancyPercentage,
      activeSessionsCount,
      vehiclesInsideFacility,
      todayRevenue: Math.round(todayRevenue * 100) / 100,
      pendingPayments: Math.round(pendingPayments * 100) / 100,
      onlineCamerasCount,
      totalCamerasCount,
      openAlertsCount,
    }
  }

  /**
   * Fetches recent vehicle entries from database or active sessions
   */
  async getRecentEntries(facilityId?: string, limit: number = 8): Promise<RecentEntryItem[]> {
    if (isSupabaseConfigured()) {
      try {
        let q = supabase
          .from('parking_sessions')
          .select('id, entry_time, session_status, entry_source, vehicles(registration_number, category_id)')
          .order('entry_time', { ascending: false })
          .limit(limit)

        if (facilityId) q = q.eq('facility_id', facilityId)

        const { data, error } = await q
        if (!error && data && data.length > 0) {
          return data.map((d: any) => ({
            id: d.id,
            registrationNumber: d.vehicles?.registration_number || 'UNKNOWN',
            category: d.vehicles?.category_id || 'SEDAN',
            entryTime: d.entry_time || new Date().toISOString(),
            source: (d.entry_source?.includes('PHYSICAL')
              ? 'PHYSICAL_ANPR'
              : d.entry_source?.includes('MANUAL')
                ? 'MANUAL'
                : 'SIMULATED_ANPR') as any,
            status: (d.session_status || 'CREATED').toUpperCase(),
          }))
        }
      } catch (err) {
        console.warn('Error fetching recent entries from Supabase:', err)
      }
    }

    const sessions = await sessionStateMachine.getActiveSessions()
    return sessions.slice(0, limit).map((s) => ({
      id: s.id,
      registrationNumber: s.metadata?.registrationNumber || 'TS09EA1234',
      category: s.metadata?.categoryId || 'SEDAN',
      entryTime: s.entryTime,
      source: 'SIMULATED_ANPR',
      status: s.currentState,
    }))
  }

  /**
   * Fetches recent slot allocations from database
   */
  async getRecentAllocations(facilityId?: string, limit: number = 8): Promise<RecentAllocationItem[]> {
    if (isSupabaseConfigured()) {
      try {
        let q = supabase
          .from('slot_allocations')
          .select('id, allocated_at, allocation_status, allocation_score, allocation_metadata, parking_slots(slot_code), parking_sessions(vehicles(registration_number, length_mm, width_mm, height_mm))')
          .order('allocated_at', { ascending: false })
          .limit(limit)

        if (facilityId) q = q.eq('facility_id', facilityId)

        const { data, error } = await q
        if (!error && data && data.length > 0) {
          return data.map((d: any) => {
            const v = d.parking_sessions?.vehicles
            const dims = v ? `${v.length_mm}x${v.width_mm}x${v.height_mm}mm` : '4600x1780x1450mm'
            return {
              id: d.id,
              registrationNumber: v?.registration_number || d.allocation_metadata?.vehicle_registration || 'SEDAN-ALLOC',
              assignedSlot: d.parking_slots?.slot_code || d.allocation_metadata?.slot_code || 'A01',
              dimensions: dims,
              score: Math.round(Number(d.allocation_score || 92)),
              status: d.allocation_status.toUpperCase(),
              timestamp: d.allocated_at,
            }
          })
        }
      } catch (err) {
        console.warn('Error fetching recent allocations from Supabase:', err)
      }
    }

    const sessions = await sessionStateMachine.getActiveSessions()
    return sessions.filter((s) => s.slotCode).slice(0, limit).map((s) => ({
      id: `alloc-${s.id}`,
      registrationNumber: s.metadata?.registrationNumber || 'TS09EA1234',
      assignedSlot: s.slotCode || 'CAD_01',
      dimensions: '4600x1780x1450mm',
      score: 95,
      status: 'ACTIVE',
      timestamp: s.allocatedAt || s.entryTime,
    }))
  }

  /**
   * Fetches recent parking events stream
   */
  async getRecentEvents(facilityId?: string, limit: number = 10): Promise<RecentEventItem[]> {
    if (isSupabaseConfigured()) {
      try {
        let q = supabase
          .from('occupancy_events')
          .select('id, event_type, event_source, confidence, event_timestamp, metadata, parking_slots(slot_code), vehicles(registration_number)')
          .order('event_timestamp', { ascending: false })
          .limit(limit)

        if (facilityId) q = q.eq('facility_id', facilityId)

        const { data, error } = await q
        if (!error && data && data.length > 0) {
          return data.map((d: any) => {
            const type = d.event_type.replace('parking.', '').replace(/\./g, ' ').toUpperCase()
            return {
              id: d.id,
              eventType: type,
              description: `Event ${type} recorded by ${d.event_source} with ${d.confidence}% confidence`,
              slotCode: d.parking_slots?.slot_code || d.metadata?.slotCode,
              registrationNumber: d.vehicles?.registration_number || d.metadata?.detectedPlate,
              timestamp: d.event_timestamp,
              severity: type.includes('WRONG') || type.includes('FAIL') ? 'ALERT' : 'INFO',
            }
          })
        }
      } catch (err) {
        console.warn('Error fetching recent events from Supabase:', err)
      }
    }

    return [
      {
        id: 'ev-1',
        eventType: 'OCCUPANCY CONFIRMED',
        description: 'Overhead camera verified vehicle in assigned bay',
        slotCode: 'B1-E08',
        registrationNumber: 'KA01HAT102',
        timestamp: new Date().toISOString(),
        severity: 'INFO',
      },
      {
        id: 'ev-2',
        eventType: 'SLOT ALLOCATED',
        description: 'Atomic optimization assigned optimal bay with 94.5% score',
        slotCode: 'B1-S66',
        registrationNumber: 'DL04SED889',
        timestamp: new Date(Date.now() - 300000).toISOString(),
        severity: 'INFO',
      },
      {
        id: 'ev-3',
        eventType: 'VEHICLE ENTERED',
        description: 'ANPR camera identified vehicle at INGRESO Gate 1',
        registrationNumber: 'TS09SUV334',
        timestamp: new Date(Date.now() - 600000).toISOString(),
        severity: 'INFO',
      },
    ]
  }
}

export interface RecentEntryItem {
  id: string
  registrationNumber: string
  category: string
  entryTime: string
  source: 'MANUAL' | 'SIMULATED_ANPR' | 'PHYSICAL_ANPR'
  status: string
}

export interface RecentAllocationItem {
  id: string
  registrationNumber: string
  assignedSlot: string
  dimensions: string
  score: number
  status: string
  timestamp: string
}

export interface RecentEventItem {
  id: string
  eventType: string
  description: string
  slotCode?: string
  registrationNumber?: string
  timestamp: string
  severity?: 'INFO' | 'WARNING' | 'ALERT'
}

export const adminDashboardService = new AdminDashboardService()

