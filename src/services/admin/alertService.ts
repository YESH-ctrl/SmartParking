import { OperationalAlert, AlertType, AlertSeverity, AlertStatus } from '@/types/admin'
import { supabase, isSupabaseConfigured } from '../supabase/supabaseClient'
import { adminAuditService } from './adminAuditService'
import { eventBus } from '../events/eventBus'

export interface CreateAlertInput {
  organizationId: string
  facilityId: string
  floorId?: string
  alertType: AlertType
  severity: AlertSeverity
  title: string
  description: string
  relatedEntityType?: 'vehicle' | 'slot' | 'camera' | 'session' | 'invoice'
  relatedEntityId?: string
  dedupKey?: string
  metadata?: Record<string, any>
}

class AlertService {
  private inMemoryAlerts: Map<string, OperationalAlert> = new Map()

  /**
   * Creates a new operational alert or suppresses duplicate if active alert with same dedupKey exists
   */
  async createAlert(input: CreateAlertInput): Promise<{ alert: OperationalAlert; isDuplicate: boolean }> {
    const dedupKey = input.dedupKey || `dedup_${input.facilityId}_${input.alertType}_${input.relatedEntityId || 'none'}`

    // 1. Check for existing active duplicate in memory
    for (const existing of this.inMemoryAlerts.values()) {
      if (
        existing.dedupKey === dedupKey &&
        (existing.status === 'OPEN' || existing.status === 'ACKNOWLEDGED' || existing.status === 'IN_PROGRESS')
      ) {
        return { alert: existing, isDuplicate: true }
      }
    }

    // 2. Check in Supabase if configured
    if (isSupabaseConfigured()) {
      try {
        const { data: existingDb } = await supabase
          .from('operational_alerts')
          .select('*')
          .eq('dedup_key', dedupKey)
          .in('status', ['OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS'])
          .maybeSingle()

        if (existingDb) {
          const mapped = this.mapDbRowToAlert(existingDb)
          this.inMemoryAlerts.set(mapped.id, mapped)
          return { alert: mapped, isDuplicate: true }
        }
      } catch (err) {
        console.warn('Error checking alert duplicate in Supabase:', err)
      }
    }

    // 3. Construct new alert
    const newAlert: OperationalAlert = {
      id: `alt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      organizationId: input.organizationId,
      facilityId: input.facilityId,
      floorId: input.floorId,
      alertType: input.alertType,
      severity: input.severity,
      title: input.title,
      description: input.description,
      relatedEntityType: input.relatedEntityType,
      relatedEntityId: input.relatedEntityId,
      status: 'OPEN',
      dedupKey,
      metadata: input.metadata || {},
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }

    this.inMemoryAlerts.set(newAlert.id, newAlert)

    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('operational_alerts')
          .insert({
            id: newAlert.id,
            organization_id: newAlert.organizationId,
            facility_id: newAlert.facilityId,
            floor_id: newAlert.floorId || null,
            alert_type: newAlert.alertType,
            severity: newAlert.severity,
            title: newAlert.title,
            description: newAlert.description,
            related_entity_type: newAlert.relatedEntityType,
            related_entity_id: newAlert.relatedEntityId,
            status: newAlert.status,
            dedup_key: newAlert.dedupKey,
            metadata: newAlert.metadata,
            created_at: newAlert.createdAt,
            updated_at: newAlert.updatedAt,
          })
          .select()
          .maybeSingle()

        if (!error && data) {
          const mapped = this.mapDbRowToAlert(data)
          this.inMemoryAlerts.set(mapped.id, mapped)
          return { alert: mapped, isDuplicate: false }
        }
      } catch (err) {
        console.warn('Error inserting alert into Supabase:', err)
      }
    }

    eventBus.publish('CAMERA_ALERT', { alertId: newAlert.id, title: newAlert.title }, 'ALERT_SERVICE')

    return { alert: newAlert, isDuplicate: false }
  }

  /**
   * Retrieves alerts with filtering and pagination
   */
  async getAlerts(filters?: {
    organizationId?: string
    facilityId?: string
    status?: AlertStatus
    severity?: AlertSeverity
    limit?: number
  }): Promise<OperationalAlert[]> {
    const limit = filters?.limit || 50

    if (isSupabaseConfigured()) {
      try {
        let query = supabase
          .from('operational_alerts')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(limit)

        if (filters?.organizationId) query = query.eq('organization_id', filters.organizationId)
        if (filters?.facilityId) query = query.eq('facility_id', filters.facilityId)
        if (filters?.status) query = query.eq('status', filters.status)
        if (filters?.severity) query = query.eq('severity', filters.severity)

        const { data, error } = await query
        if (!error && data && data.length > 0) {
          const list = data.map((d: any) => this.mapDbRowToAlert(d))
          for (const a of list) {
            this.inMemoryAlerts.set(a.id, a)
          }
          return list
        }
      } catch (err) {
        console.warn('Error fetching alerts from Supabase:', err)
      }
    }

    return Array.from(this.inMemoryAlerts.values())
      .filter((a) => {
        if (filters?.organizationId && a.organizationId !== filters.organizationId) return false
        if (filters?.facilityId && a.facilityId !== filters.facilityId) return false
        if (filters?.status && a.status !== filters.status) return false
        if (filters?.severity && a.severity !== filters.severity) return false
        return true
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, limit)
  }

  /**
   * Acknowledge an alert
   */
  async acknowledgeAlert(alertId: string, operatorName: string = 'Operator'): Promise<OperationalAlert | null> {
    return this.updateAlertStatus(alertId, 'ACKNOWLEDGED', {
      assignedOperatorName: operatorName,
      resolutionNotes: `Acknowledged by ${operatorName}`,
    })
  }

  /**
   * Assign an alert to a user
   */
  async assignAlert(
    alertId: string,
    userId: string,
    operatorName: string
  ): Promise<OperationalAlert | null> {
    return this.updateAlertStatus(alertId, 'IN_PROGRESS', {
      assignedToUserId: userId,
      assignedOperatorName: operatorName,
      resolutionNotes: `Assigned to ${operatorName}`,
    })
  }

  /**
   * Resolve an alert
   */
  async resolveAlert(alertId: string, resolutionNotes: string, operatorName: string): Promise<OperationalAlert | null> {
    const alert = await this.updateAlertStatus(alertId, 'RESOLVED', {
      resolutionNotes,
      assignedOperatorName: operatorName,
      resolvedAt: new Date().toISOString(),
    })

    if (alert) {
      await adminAuditService.recordAudit({
        organizationId: alert.organizationId,
        facilityId: alert.facilityId,
        actorName: operatorName,
        action: 'RESOLVE_OPERATIONAL_ALERT',
        entityType: 'ALERT',
        entityId: alert.id,
        newData: { status: 'RESOLVED', notes: resolutionNotes },
        reason: resolutionNotes,
      })
    }

    return alert
  }

  /**
   * Dismiss an alert
   */
  async dismissAlert(alertId: string, reason: string, operatorName: string): Promise<OperationalAlert | null> {
    return this.updateAlertStatus(alertId, 'DISMISSED', {
      resolutionNotes: `Dismissed: ${reason}`,
      assignedOperatorName: operatorName,
      resolvedAt: new Date().toISOString(),
    })
  }

  private async updateAlertStatus(
    alertId: string,
    status: AlertStatus,
    updates: Partial<OperationalAlert>
  ): Promise<OperationalAlert | null> {
    const alert = this.inMemoryAlerts.get(alertId)
    const now = new Date().toISOString()

    const updated: OperationalAlert = {
      ...(alert || ({} as OperationalAlert)),
      id: alertId,
      status,
      ...updates,
      updatedAt: now,
    }
    this.inMemoryAlerts.set(alertId, updated)

    if (isSupabaseConfigured()) {
      try {
        await supabase
          .from('operational_alerts')
          .update({
            status,
            assigned_to_user_id: updates.assignedToUserId || null,
            assigned_operator_name: updates.assignedOperatorName,
            resolution_notes: updates.resolutionNotes,
            resolved_at: updates.resolvedAt || null,
            updated_at: now,
          })
          .eq('id', alertId)
      } catch (err) {
        console.warn('Error updating alert in Supabase:', err)
      }
    }

    return updated
  }

  private mapDbRowToAlert(data: any): OperationalAlert {
    return {
      id: data.id,
      organizationId: data.organization_id,
      facilityId: data.facility_id,
      floorId: data.floor_id,
      alertType: data.alert_type,
      severity: data.severity,
      title: data.title,
      description: data.description,
      relatedEntityType: data.related_entity_type,
      relatedEntityId: data.related_entity_id,
      status: data.status,
      assignedToUserId: data.assigned_to_user_id,
      assignedOperatorName: data.assigned_operator_name,
      resolutionNotes: data.resolution_notes,
      dedupKey: data.dedup_key,
      metadata: data.metadata || {},
      createdAt: data.created_at,
      resolvedAt: data.resolved_at,
      updatedAt: data.updated_at,
    }
  }
}

export const alertService = new AlertService()

