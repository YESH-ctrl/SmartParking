import { AdminUser, AdminRole } from '@/types/admin'
import { supabase, isSupabaseConfigured } from '../supabase/supabaseClient'
import { adminAuthService, SEED_ADMIN_USERS } from './adminAuthService'
import { adminAuditService } from './adminAuditService'

export interface InviteUserInput {
  email: string
  fullName: string
  role: AdminRole
  organizationId?: string | null
  facilityId?: string | null
  phone?: string
}

class UserManagementService {
  private inMemoryUsers: Map<string, AdminUser> = new Map()

  constructor() {
    // Seed initial users into memory
    Object.values(SEED_ADMIN_USERS).forEach((u) => {
      this.inMemoryUsers.set(u.id, { ...u })
    })
  }

  /**
   * Retrieves users scoped by actor's organization & facility permissions
   */
  async getUsers(actor: AdminUser = adminAuthService.getCurrentUser()): Promise<AdminUser[]> {
    if (isSupabaseConfigured()) {
      try {
        let query = supabase.from('admin_users').select('*').order('created_at', { ascending: false })

        // Apply tenant isolation
        if (actor.role === 'ORGANIZATION_ADMIN' && actor.organizationId) {
          query = query.eq('organization_id', actor.organizationId)
        } else if (actor.role === 'FACILITY_ADMIN' && actor.facilityId) {
          query = query.eq('facility_id', actor.facilityId)
        }

        const { data, error } = await query
        if (!error && data && data.length > 0) {
          const list: AdminUser[] = data.map((d: any) => ({
            id: d.id,
            email: d.email,
            fullName: d.full_name,
            role: d.role as AdminRole,
            organizationId: d.organization_id,
            facilityId: d.facility_id,
            phone: d.phone,
            isActive: d.is_active,
            lastLoginAt: d.last_login_at,
            createdAt: d.created_at,
            updatedAt: d.updated_at,
          }))

          list.forEach((u) => this.inMemoryUsers.set(u.id, u))
          return list
        }
      } catch (err) {
        console.warn('Error fetching users from Supabase:', err)
      }
    }

    // Filter in-memory users according to actor scope
    return Array.from(this.inMemoryUsers.values()).filter((u) => {
      if (actor.role === 'SUPER_ADMIN') return true
      if (actor.role === 'ORGANIZATION_ADMIN') return u.organizationId === actor.organizationId
      if (actor.role === 'FACILITY_ADMIN') return u.facilityId === actor.facilityId
      return u.id === actor.id
    })
  }

  /**
   * Invites / creates a new administrative user with strict privilege escalation prevention
   */
  async inviteUser(
    input: InviteUserInput,
    actor: AdminUser = adminAuthService.getCurrentUser()
  ): Promise<{ success: boolean; user?: AdminUser; error?: string }> {
    // 1. Permission check
    if (!adminAuthService.hasPermission('USER_MANAGE', actor)) {
      return { success: false, error: 'PERMISSION_DENIED_USER_MANAGE_REQUIRED' }
    }

    // 2. Privilege Escalation Prevention
    if (!adminAuthService.canAssignRole(actor.role, input.role)) {
      return {
        success: false,
        error: `PRIVILEGE_ESCALATION_BLOCKED: Role ${actor.role} cannot grant role ${input.role}`,
      }
    }

    // 3. Organization Isolation
    const targetOrgId =
      actor.role === 'SUPER_ADMIN' ? input.organizationId || null : actor.organizationId || null

    if (actor.role !== 'SUPER_ADMIN' && input.organizationId && input.organizationId !== actor.organizationId) {
      return {
        success: false,
        error: 'CROSS_ORGANIZATION_ACCESS_VIOLATION: Cannot invite user outside your organization',
      }
    }

    const newUser: AdminUser = {
      id: `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      email: input.email.toLowerCase().trim(),
      fullName: input.fullName,
      role: input.role,
      organizationId: targetOrgId,
      facilityId: input.facilityId || null,
      phone: input.phone,
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }

    this.inMemoryUsers.set(newUser.id, newUser)

    if (isSupabaseConfigured()) {
      try {
        await supabase.from('admin_users').insert({
          id: newUser.id,
          email: newUser.email,
          full_name: newUser.fullName,
          role: newUser.role,
          organization_id: newUser.organizationId,
          facility_id: newUser.facilityId,
          phone: newUser.phone,
          is_active: true,
          created_at: newUser.createdAt,
          updated_at: newUser.updatedAt,
        })
      } catch (err) {
        console.warn('Error inserting user into Supabase:', err)
      }
    }

    await adminAuditService.recordAudit({
      organizationId: targetOrgId || undefined,
      facilityId: input.facilityId || undefined,
      actorUserId: actor.id,
      actorName: actor.fullName,
      action: 'INVITE_ADMIN_USER',
      entityType: 'USER',
      entityId: newUser.id,
      newData: { email: newUser.email, role: newUser.role },
      reason: `User invited by ${actor.fullName} (${actor.role})`,
    })

    return { success: true, user: newUser }
  }

  /**
   * Updates an existing user's role with privilege escalation checks
   */
  async updateUserRole(
    userId: string,
    newRole: AdminRole,
    actor: AdminUser = adminAuthService.getCurrentUser()
  ): Promise<{ success: boolean; user?: AdminUser; error?: string }> {
    if (!adminAuthService.hasPermission('USER_MANAGE', actor)) {
      return { success: false, error: 'PERMISSION_DENIED_USER_MANAGE_REQUIRED' }
    }

    if (!adminAuthService.canAssignRole(actor.role, newRole)) {
      return {
        success: false,
        error: `PRIVILEGE_ESCALATION_BLOCKED: Cannot escalate role to ${newRole}`,
      }
    }

    const user = this.inMemoryUsers.get(userId)
    if (!user) {
      return { success: false, error: 'USER_NOT_FOUND' }
    }

    const previousRole = user.role
    user.role = newRole
    user.updatedAt = new Date().toISOString()
    this.inMemoryUsers.set(userId, user)

    if (isSupabaseConfigured()) {
      try {
        await supabase
          .from('admin_users')
          .update({ role: newRole, updated_at: user.updatedAt })
          .eq('id', userId)
      } catch (err) {
        console.warn('Error updating user role in Supabase:', err)
      }
    }

    await adminAuditService.recordAudit({
      organizationId: user.organizationId || undefined,
      facilityId: user.facilityId || undefined,
      actorUserId: actor.id,
      actorName: actor.fullName,
      action: 'UPDATE_USER_ROLE',
      entityType: 'USER',
      entityId: user.id,
      previousData: { role: previousRole },
      newData: { role: newRole },
      reason: `Role changed from ${previousRole} to ${newRole}`,
    })

    return { success: true, user }
  }

  /**
   * Toggles active state of a user
   */
  async setUserActiveStatus(
    userId: string,
    isActive: boolean,
    actor: AdminUser = adminAuthService.getCurrentUser()
  ): Promise<{ success: boolean; user?: AdminUser; error?: string }> {
    if (!adminAuthService.hasPermission('USER_MANAGE', actor)) {
      return { success: false, error: 'PERMISSION_DENIED' }
    }

    const user = this.inMemoryUsers.get(userId)
    if (!user) return { success: false, error: 'USER_NOT_FOUND' }

    user.isActive = isActive
    user.updatedAt = new Date().toISOString()
    this.inMemoryUsers.set(userId, user)

    if (isSupabaseConfigured()) {
      try {
        await supabase
          .from('admin_users')
          .update({ is_active: isActive, updated_at: user.updatedAt })
          .eq('id', userId)
      } catch (err) {
        console.warn('Error updating user active status in Supabase:', err)
      }
    }

    await adminAuditService.recordAudit({
      actorUserId: actor.id,
      actorName: actor.fullName,
      action: isActive ? 'ACTIVATE_USER' : 'DEACTIVATE_USER',
      entityType: 'USER',
      entityId: user.id,
      reason: `Account status updated to ${isActive ? 'Active' : 'Inactive'}`,
    })

    return { success: true, user }
  }
}

export const userManagementService = new UserManagementService()

