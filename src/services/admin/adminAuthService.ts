import { AdminUser, AdminRole, Permission, ROLE_PERMISSIONS } from '@/types/admin'
import { supabase, isSupabaseConfigured } from '../supabase/supabaseClient'

// Pre-seeded persona users for role-switching and tests
export const SEED_ADMIN_USERS: Record<AdminRole, AdminUser> = {
  SUPER_ADMIN: {
    id: '00000000-0000-0000-0000-0000000000a1',
    email: 'super.admin@parkiq.com',
    fullName: 'Elena Rostova',
    role: 'SUPER_ADMIN',
    organizationId: null,
    facilityId: null,
    phone: '+91 98765 00001',
    isActive: true,
    createdAt: '2026-11-14T00:00:00Z',
    updatedAt: '2026-11-14T00:00:00Z',
  },
  ORGANIZATION_ADMIN: {
    id: '00000000-0000-0000-0000-0000000000a2',
    email: 'org.admin@parkiq.com',
    fullName: 'Vikram Malhotra',
    role: 'ORGANIZATION_ADMIN',
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: null,
    phone: '+91 98765 00002',
    isActive: true,
    createdAt: '2026-11-14T00:00:00Z',
    updatedAt: '2026-11-14T00:00:00Z',
  },
  FACILITY_ADMIN: {
    id: '00000000-0000-0000-0000-0000000000a3',
    email: 'facility.admin@parkiq.com',
    fullName: 'Aditi Sharma',
    role: 'FACILITY_ADMIN',
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000002',
    phone: '+91 98765 00003',
    isActive: true,
    createdAt: '2026-11-14T00:00:00Z',
    updatedAt: '2026-11-14T00:00:00Z',
  },
  PARKING_OPERATOR: {
    id: '00000000-0000-0000-0000-0000000000a4',
    email: 'operator.ramesh@parkiq.com',
    fullName: 'Ramesh Patel',
    role: 'PARKING_OPERATOR',
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000002',
    phone: '+91 98765 00004',
    isActive: true,
    createdAt: '2026-11-14T00:00:00Z',
    updatedAt: '2026-11-14T00:00:00Z',
  },
  FINANCE_USER: {
    id: '00000000-0000-0000-0000-0000000000a5',
    email: 'finance.accounts@parkiq.com',
    fullName: 'Sneha Roy',
    role: 'FINANCE_USER',
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000002',
    phone: '+91 98765 00005',
    isActive: true,
    createdAt: '2026-11-14T00:00:00Z',
    updatedAt: '2026-11-14T00:00:00Z',
  },
}

class AdminAuthService {
  private currentUser: AdminUser = SEED_ADMIN_USERS.SUPER_ADMIN

  /**
   * Returns current authenticated administrative user
   */
  getCurrentUser(): AdminUser {
    return this.currentUser
  }

  /**
   * Switch persona (used in UI dropdown to test different roles and scoping)
   */
  switchRolePersona(role: AdminRole): AdminUser {
    this.currentUser = SEED_ADMIN_USERS[role]
    return this.currentUser
  }

  /**
   * Set custom active user
   */
  setCurrentUser(user: AdminUser): void {
    this.currentUser = user
  }

  /**
   * Check if current user has a specific permission
   */
  hasPermission(permission: Permission, user: AdminUser = this.currentUser): boolean {
    const permissions = ROLE_PERMISSIONS[user.role] || []
    return permissions.includes(permission)
  }

  /**
   * Verify organization access scope
   */
  canAccessOrganization(targetOrgId?: string, user: AdminUser = this.currentUser): boolean {
    if (!targetOrgId) return true
    if (user.role === 'SUPER_ADMIN') return true
    return user.organizationId === targetOrgId
  }

  /**
   * Verify facility access scope
   */
  canAccessFacility(targetFacilityId?: string, user: AdminUser = this.currentUser): boolean {
    if (!targetFacilityId) return true
    if (user.role === 'SUPER_ADMIN') return true
    if (user.role === 'ORGANIZATION_ADMIN') return true // Org admin can access any facility within their org
    return user.facilityId === targetFacilityId
  }

  /**
   * Verify if actor is permitted to manage target role (prevents privilege escalation)
   */
  canAssignRole(actorRole: AdminRole, targetRole: AdminRole): boolean {
    const ROLE_HIERARCHY: Record<AdminRole, number> = {
      SUPER_ADMIN: 5,
      ORGANIZATION_ADMIN: 4,
      FACILITY_ADMIN: 3,
      FINANCE_USER: 2,
      PARKING_OPERATOR: 1,
    }

    // Nobody can assign a role higher or equal to themselves unless SUPER_ADMIN
    if (actorRole === 'SUPER_ADMIN') return true
    return ROLE_HIERARCHY[actorRole] > ROLE_HIERARCHY[targetRole]
  }
}

export const adminAuthService = new AdminAuthService()

