/**
 * Database Inspector API Service
 * Queries Supabase PostgreSQL directly to verify connectivity, live table counts,
 * recent operations, and runs automated persistence verification tests.
 */

import { supabase, isSupabaseConfigured } from '@/services/supabase/supabaseClient'

export interface TableCountItem {
  table: string
  label: string
  count: number | null
  status: 'CONNECTED' | 'EMPTY' | 'NOT_CONFIGURED' | 'ERROR'
  description: string
}

export interface InspectorHealthStatus {
  connected: boolean
  databaseStatus: 'HEALTHY' | 'DEGRADED' | 'DISCONNECTED'
  latencyMs: number
  lastChecked: string
  projectUrl: string
  environment: 'DEVELOPMENT'
}

export interface DatabaseOperationLogItem {
  id: string
  operation: 'INSERT' | 'SELECT' | 'UPDATE' | 'DELETE'
  entity: string
  recordIdentifier: string
  status: 'SUCCESS' | 'FAILED'
  timestamp: string
  details?: string
}

export interface PersistenceTestResult {
  step: string
  status: 'PASSED' | 'FAILED' | 'PENDING'
  details: string
  timestamp: string
  record?: any
}

class InspectorApiService {
  private operationLogs: DatabaseOperationLogItem[] = []

  public logOperation(op: Omit<DatabaseOperationLogItem, 'id' | 'timestamp'>) {
    const item: DatabaseOperationLogItem = {
      ...op,
      id: `op-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString(),
    }
    this.operationLogs.unshift(item)
    if (this.operationLogs.length > 50) {
      this.operationLogs.pop()
    }
  }

  public getRecentOperations(): DatabaseOperationLogItem[] {
    return this.operationLogs
  }

  /**
   * Performs live health check against PostgreSQL
   */
  async getHealthStatus(): Promise<InspectorHealthStatus> {
    const startTime = performance.now()
    const configured = isSupabaseConfigured()

    if (!configured) {
      return {
        connected: false,
        databaseStatus: 'DISCONNECTED',
        latencyMs: 0,
        lastChecked: new Date().toISOString(),
        projectUrl: 'Not Configured',
        environment: 'DEVELOPMENT',
      }
    }

    try {
      // Query lightweight organizations table to verify connection
      const { data, error } = await supabase.from('organizations').select('id').limit(1)
      const latencyMs = Math.round(performance.now() - startTime)

      if (error) {
        this.logOperation({
          operation: 'SELECT',
          entity: 'organizations',
          recordIdentifier: 'healthcheck',
          status: 'FAILED',
          details: error.message,
        })
        return {
          connected: false,
          databaseStatus: 'DEGRADED',
          latencyMs,
          lastChecked: new Date().toISOString(),
          projectUrl: 'https://ilubuplvenvebygvpyep.supabase.co',
          environment: 'DEVELOPMENT',
        }
      }

      this.logOperation({
        operation: 'SELECT',
        entity: 'organizations',
        recordIdentifier: 'healthcheck',
        status: 'SUCCESS',
        details: `Ping succeeded in ${latencyMs}ms`,
      })

      return {
        connected: true,
        databaseStatus: 'HEALTHY',
        latencyMs,
        lastChecked: new Date().toISOString(),
        projectUrl: 'https://ilubuplvenvebygvpyep.supabase.co',
        environment: 'DEVELOPMENT',
      }
    } catch (err: any) {
      return {
        connected: false,
        databaseStatus: 'DISCONNECTED',
        latencyMs: Math.round(performance.now() - startTime),
        lastChecked: new Date().toISOString(),
        projectUrl: 'https://ilubuplvenvebygvpyep.supabase.co',
        environment: 'DEVELOPMENT',
      }
    }
  }

  /**
   * Retrieves actual live record counts from all essential Supabase tables
   */
  async getTableCounts(): Promise<TableCountItem[]> {
    const tablesToAudit = [
      { table: 'organizations', label: 'Organizations', desc: 'Root multi-tenant retail groups' },
      { table: 'facilities', label: 'Facilities / Malls', desc: 'Commercial physical malls' },
      { table: 'floors', label: 'Floors', desc: 'Building basement levels (B1, B2)' },
      { table: 'parking_slots', label: 'Parking Slots', desc: 'CAD digitised individual bays' },
      { table: 'vehicles', label: 'Registered Vehicles', desc: 'Vehicle profiles and dimensions' },
      { table: 'parking_sessions', label: 'Parking Sessions', desc: 'Active and completed visits' },
      { table: 'slot_allocations', label: 'Slot Allocations', desc: 'Atomic bay reservations & scores' },
      { table: 'cameras', label: 'IoT Cameras', desc: 'ANPR and overhead sensor devices' },
      { table: 'occupancy_events', label: 'Occupancy Events', desc: 'Physical sensor detection events' },
      { table: 'operational_alerts', label: 'Operational Alerts', desc: 'Active exceptions & mismatches' },
      { table: 'invoices', label: 'Invoices & Billing', desc: 'Tariffs and exit payment records' },
    ]

    const results: TableCountItem[] = []

    for (const t of tablesToAudit) {
      try {
        const { count, error } = await supabase
          .from(t.table)
          .select('*', { count: 'exact', head: true })

        if (error) {
          results.push({
            table: t.table,
            label: t.label,
            count: null,
            status: 'NOT_CONFIGURED',
            description: t.desc,
          })
        } else {
          results.push({
            table: t.table,
            label: t.label,
            count: count ?? 0,
            status: count && count > 0 ? 'CONNECTED' : 'EMPTY',
            description: t.desc,
          })
        }
      } catch {
        results.push({
          table: t.table,
          label: t.label,
          count: null,
          status: 'ERROR',
          description: t.desc,
        })
      }
    }

    return results
  }

  /**
   * Verifies a specific record across vehicles, sessions, or slots
   */
  async verifyRecord(query: string): Promise<{ found: boolean; entity?: string; record?: any; error?: string }> {
    const trimmed = query.trim()
    if (!trimmed) return { found: false, error: 'Empty query' }

    // 1. Try vehicle by plate or UUID
    try {
      const { data: vData } = await supabase
        .from('vehicles')
        .select('*')
        .or(`registration_number.ilike.%${trimmed}%,id.eq.${trimmed}`)
        .limit(1)
        .maybeSingle()

      if (vData) {
        this.logOperation({
          operation: 'SELECT',
          entity: 'vehicles',
          recordIdentifier: vData.id,
          status: 'SUCCESS',
          details: `Found vehicle ${vData.registration_number}`,
        })
        return { found: true, entity: 'vehicles', record: vData }
      }
    } catch { }

    // 2. Try parking_slot by code or UUID
    try {
      const { data: sData } = await supabase
        .from('parking_slots')
        .select('*')
        .or(`slot_code.ilike.%${trimmed}%,id.eq.${trimmed}`)
        .limit(1)
        .maybeSingle()

      if (sData) {
        this.logOperation({
          operation: 'SELECT',
          entity: 'parking_slots',
          recordIdentifier: sData.id,
          status: 'SUCCESS',
          details: `Found slot ${sData.slot_code}`,
        })
        return { found: true, entity: 'parking_slots', record: sData }
      }
    } catch { }

    // 3. Try parking_session by UUID
    try {
      const { data: sessData } = await supabase
        .from('parking_sessions')
        .select('*, vehicles(*), parking_slots(*)')
        .eq('id', trimmed)
        .limit(1)
        .maybeSingle()

      if (sessData) {
        this.logOperation({
          operation: 'SELECT',
          entity: 'parking_sessions',
          recordIdentifier: sessData.id,
          status: 'SUCCESS',
          details: `Found session ${sessData.id}`,
        })
        return { found: true, entity: 'parking_sessions', record: sessData }
      }
    } catch { }

    return { found: false, error: `No records found in PostgreSQL matching '${query}'.` }
  }

  /**
   * Runs an end-to-end Automated Persistence Verification Test:
   * 1. Register test vehicle in Supabase
   * 2. Re-query vehicle to verify stored UUID & timestamp
   * 3. Insert linked parking session
   * 4. Verify foreign key relationship
   * 5. Clean up test records
   */
  async runPersistenceVerificationTest(): Promise<PersistenceTestResult[]> {
    const results: PersistenceTestResult[] = []
    const testPlate = `TEST-VERIFY-${Date.now().toString(36).toUpperCase()}`
    const orgId = '00000000-0000-0000-0000-000000000001'
    const facilityId = '00000000-0000-0000-0000-000000000002'

    // Step 1: Insert test vehicle
    let createdVehicleId: string | null = null
    try {
      const { data: vData, error: vErr } = await supabase
        .from('vehicles')
        .insert({
          organization_id: orgId,
          registration_number: testPlate,
          category_id: 'sedan',
          length_mm: 4600,
          width_mm: 1780,
          height_mm: 1450,
          metadata: { detection_method: 'MANUAL', is_persistence_test: true },
        })
        .select()
        .single()

      if (vErr || !vData) {
        results.push({
          step: '1. Insert Vehicle into PostgreSQL',
          status: 'FAILED',
          details: `Failed to insert test vehicle: ${vErr?.message}`,
          timestamp: new Date().toISOString(),
        })
        return results
      }

      createdVehicleId = vData.id
      this.logOperation({
        operation: 'INSERT',
        entity: 'vehicles',
        recordIdentifier: vData.id,
        status: 'SUCCESS',
        details: `Inserted test vehicle ${testPlate}`,
      })

      results.push({
        step: '1. Insert Vehicle into PostgreSQL',
        status: 'PASSED',
        details: `Vehicle successfully inserted with PostgreSQL UUID: ${vData.id}`,
        timestamp: vData.created_at || new Date().toISOString(),
        record: vData,
      })
    } catch (e: any) {
      results.push({
        step: '1. Insert Vehicle into PostgreSQL',
        status: 'FAILED',
        details: e.message,
        timestamp: new Date().toISOString(),
      })
      return results
    }

    // Step 2: Re-fetch vehicle from database
    try {
      const { data: recheckData, error: recheckErr } = await supabase
        .from('vehicles')
        .select('*')
        .eq('id', createdVehicleId)
        .single()

      if (recheckErr || !recheckData) {
        results.push({
          step: '2. Re-fetch Vehicle from PostgreSQL',
          status: 'FAILED',
          details: `Failed to retrieve persisted vehicle: ${recheckErr?.message}`,
          timestamp: new Date().toISOString(),
        })
        return results
      }

      results.push({
        step: '2. Re-fetch Vehicle from PostgreSQL',
        status: 'PASSED',
        details: `Verified persistence. Plate: ${recheckData.registration_number}, Length: ${recheckData.length_mm}mm, Category: ${recheckData.category_id}`,
        timestamp: new Date().toISOString(),
        record: recheckData,
      })
    } catch (e: any) {
      results.push({
        step: '2. Re-fetch Vehicle from PostgreSQL',
        status: 'FAILED',
        details: e.message,
        timestamp: new Date().toISOString(),
      })
      return results
    }

    // Step 3: Insert linked parking session
    let createdSessionId: string | null = null
    try {
      const { data: sData, error: sErr } = await supabase
        .from('parking_sessions')
        .insert({
          organization_id: orgId,
          facility_id: facilityId,
          vehicle_id: createdVehicleId,
          session_status: 'created',
          entry_source: 'DATABASE_INSPECTOR_TEST',
        })
        .select()
        .single()

      if (sErr || !sData) {
        results.push({
          step: '3. Insert Relational Parking Session',
          status: 'FAILED',
          details: `Failed to insert parking session: ${sErr?.message}`,
          timestamp: new Date().toISOString(),
        })
        return results
      }

      createdSessionId = sData.id
      this.logOperation({
        operation: 'INSERT',
        entity: 'parking_sessions',
        recordIdentifier: sData.id,
        status: 'SUCCESS',
        details: `Created linked session ${sData.id} for vehicle ${createdVehicleId}`,
      })

      results.push({
        step: '3. Insert Relational Parking Session',
        status: 'PASSED',
        details: `Parking session created with foreign key vehicle_id: ${sData.vehicle_id}`,
        timestamp: sData.entry_time || new Date().toISOString(),
        record: sData,
      })
    } catch (e: any) {
      results.push({
        step: '3. Insert Relational Parking Session',
        status: 'FAILED',
        details: e.message,
        timestamp: new Date().toISOString(),
      })
      return results
    }

    // Step 4: Verify Relational Foreign Key Join
    try {
      const { data: joinData, error: joinErr } = await supabase
        .from('parking_sessions')
        .select('id, session_status, vehicles(id, registration_number, category_id)')
        .eq('id', createdSessionId)
        .single()

      if (joinErr || !joinData) {
        results.push({
          step: '4. Relational Join Integrity Verification',
          status: 'FAILED',
          details: `Join query failed: ${joinErr?.message}`,
          timestamp: new Date().toISOString(),
        })
        return results
      }

      results.push({
        step: '4. Relational Join Integrity Verification',
        status: 'PASSED',
        details: `Foreign key integrity verified. Session linked to vehicle ${(joinData as any).vehicles?.registration_number}`,
        timestamp: new Date().toISOString(),
        record: joinData,
      })
    } catch (e: any) {
      results.push({
        step: '4. Relational Join Integrity Verification',
        status: 'FAILED',
        details: e.message,
        timestamp: new Date().toISOString(),
      })
      return results
    }

    // Cleanup: Remove test session and test vehicle
    try {
      if (createdSessionId) {
        await supabase.from('parking_sessions').delete().eq('id', createdSessionId)
      }
      if (createdVehicleId) {
        await supabase.from('vehicles').delete().eq('id', createdVehicleId)
      }
      this.logOperation({
        operation: 'DELETE',
        entity: 'test_records',
        recordIdentifier: testPlate,
        status: 'SUCCESS',
        details: 'Cleaned up temporary verification test records.',
      })
    } catch { }

    return results
  }
}

export const inspectorApi = new InspectorApiService()
