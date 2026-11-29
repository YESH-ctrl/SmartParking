import { AdminAuditRecord } from '@/types/admin'
import { supabase, isSupabaseConfigured } from '../supabase/supabaseClient'

class AdminAuditService {
  private inMemoryLogs: AdminAuditRecord[] = []

  /**
   * Records an administrative action to Supabase audit_logs with in-memory fallback
   */
  async recordAudit(params: {
    organizationId?: string
    facilityId?: string
    actorUserId?: string
    actorName?: string
    action: string
    entityType: string
    entityId: string
    previousData?: any
    newData?: any
    reason?: string
    ipAddress?: string
  }): Promise<AdminAuditRecord> {
    const record: AdminAuditRecord = {
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      organizationId: params.organizationId,
      facilityId: params.facilityId,
      actorUserId: params.actorUserId,
      actorName: params.actorName,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      previousData: params.previousData,
      newData: params.newData,
      reason: params.reason,
      ipAddress: params.ipAddress || '127.0.0.1',
      createdAt: new Date().toISOString(),
    }

    this.inMemoryLogs.unshift(record)
    if (this.inMemoryLogs.length > 500) this.inMemoryLogs.pop()

    if (isSupabaseConfigured()) {
      try {
        await supabase.from('audit_logs').insert({
          organization_id: params.organizationId || null,
          facility_id: params.facilityId || null,
          actor_user_id: params.actorUserId || null,
          actor_name: params.actorName,
          action: params.action,
          entity_type: params.entityType,
          entity_id: params.entityId,
          previous_data: params.previousData || null,
          new_data: params.newData || null,
          reason: params.reason,
          ip_address: record.ipAddress,
          created_at: record.createdAt,
        })
      } catch (err) {
        console.warn('Error persisting audit log to Supabase:', err)
      }
    }

    return record
  }

  /**
   * Retrieves audit logs with optional filters
   */
  async getAuditLogs(filters?: {
    organizationId?: string
    facilityId?: string
    action?: string
    entityType?: string
    limit?: number
  }): Promise<AdminAuditRecord[]> {
    const limit = filters?.limit || 50

    if (isSupabaseConfigured()) {
      try {
        let query = supabase
          .from('audit_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(limit)

        if (filters?.organizationId) query = query.eq('organization_id', filters.organizationId)
        if (filters?.facilityId) query = query.eq('facility_id', filters.facilityId)
        if (filters?.action) query = query.eq('action', filters.action)
        if (filters?.entityType) query = query.eq('entity_type', filters.entityType)

        const { data, error } = await query
        if (!error && data && data.length > 0) {
          return data.map((d: any) => ({
            id: d.id,
            organizationId: d.organization_id,
            facilityId: d.facility_id,
            actorUserId: d.actor_user_id,
            actorName: d.actor_name,
            action: d.action,
            entityType: d.entity_type,
            entityId: d.entity_id,
            previousData: d.previous_data,
            newData: d.new_data,
            reason: d.reason,
            ipAddress: d.ip_address,
            createdAt: d.created_at,
          }))
        }
      } catch (err) {
        console.warn('Error fetching audit logs from Supabase:', err)
      }
    }

    // Fallback in-memory filter
    return this.inMemoryLogs.filter((l) => {
      if (filters?.organizationId && l.organizationId !== filters.organizationId) return false
      if (filters?.facilityId && l.facilityId !== filters.facilityId) return false
      if (filters?.action && l.action !== filters.action) return false
      if (filters?.entityType && l.entityType !== filters.entityType) return false
      return true
    }).slice(0, limit)
  }
}

export const adminAuditService = new AdminAuditService()

