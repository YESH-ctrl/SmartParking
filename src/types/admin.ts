/**
 * Task 07: Admin Dashboard, Advanced Analytics & Parking Operations Types
 */

export type AdminRole =
  | 'SUPER_ADMIN'
  | 'ORGANIZATION_ADMIN'
  | 'FACILITY_ADMIN'
  | 'PARKING_OPERATOR'
  | 'FINANCE_USER'

export interface AdminUser {
  id: string
  email: string
  fullName: string
  role: AdminRole
  organizationId?: string | null
  facilityId?: string | null
  phone?: string
  isActive: boolean
  lastLoginAt?: string
  createdAt: string
  updatedAt: string
}

export type Permission =
  | 'PLATFORM_MANAGE'
  | 'ORGANIZATION_MANAGE'
  | 'FACILITY_MANAGE'
  | 'SLOT_MANAGE'
  | 'VEHICLE_REGISTER'
  | 'SESSION_MANAGE'
  | 'PAYMENT_COLLECT_CASH'
  | 'PAYMENT_VIEW'
  | 'REFUND_ISSUE'
  | 'REPORT_EXPORT'
  | 'ALERT_MANAGE'
  | 'DEVICE_MANAGE'
  | 'USER_MANAGE'
  | 'AUDIT_LOG_VIEW'

export const ROLE_PERMISSIONS: Record<AdminRole, Permission[]> = {
  SUPER_ADMIN: [
    'PLATFORM_MANAGE',
    'ORGANIZATION_MANAGE',
    'FACILITY_MANAGE',
    'SLOT_MANAGE',
    'VEHICLE_REGISTER',
    'SESSION_MANAGE',
    'PAYMENT_COLLECT_CASH',
    'PAYMENT_VIEW',
    'REFUND_ISSUE',
    'REPORT_EXPORT',
    'ALERT_MANAGE',
    'DEVICE_MANAGE',
    'USER_MANAGE',
    'AUDIT_LOG_VIEW',
  ],
  ORGANIZATION_ADMIN: [
    'ORGANIZATION_MANAGE',
    'FACILITY_MANAGE',
    'SLOT_MANAGE',
    'VEHICLE_REGISTER',
    'SESSION_MANAGE',
    'PAYMENT_VIEW',
    'REFUND_ISSUE',
    'REPORT_EXPORT',
    'ALERT_MANAGE',
    'DEVICE_MANAGE',
    'USER_MANAGE',
    'AUDIT_LOG_VIEW',
  ],
  FACILITY_ADMIN: [
    'FACILITY_MANAGE',
    'SLOT_MANAGE',
    'VEHICLE_REGISTER',
    'SESSION_MANAGE',
    'PAYMENT_VIEW',
    'REPORT_EXPORT',
    'ALERT_MANAGE',
    'DEVICE_MANAGE',
    'AUDIT_LOG_VIEW',
  ],
  PARKING_OPERATOR: [
    'SLOT_MANAGE',
    'VEHICLE_REGISTER',
    'SESSION_MANAGE',
    'PAYMENT_COLLECT_CASH',
    'ALERT_MANAGE',
  ],
  FINANCE_USER: [
    'PAYMENT_VIEW',
    'REFUND_ISSUE',
    'REPORT_EXPORT',
    'AUDIT_LOG_VIEW',
  ],
}

export type AlertType =
  | 'CAMERA_OFFLINE'
  | 'SLOT_UNAVAILABLE'
  | 'OCCUPANCY_MISMATCH'
  | 'WRONG_SLOT'
  | 'UNKNOWN_VEHICLE'
  | 'LOW_CONFIDENCE_ANPR'
  | 'ALLOCATION_FAILURE'
  | 'NAVIGATION_UNAVAILABLE'
  | 'PAYMENT_FAILURE'
  | 'PAYMENT_PENDING_EXCEEDED'
  | 'DUPLICATE_PAYMENT'
  | 'EXIT_VALIDATION_FAILURE'
  | 'SESSION_STUCK'

export type AlertSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'

export type AlertStatus =
  | 'OPEN'
  | 'ACKNOWLEDGED'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'DISMISSED'

export interface OperationalAlert {
  id: string
  organizationId: string
  facilityId: string
  floorId?: string
  alertType: AlertType
  severity: AlertSeverity
  title: string
  description: string
  relatedEntityType?: 'vehicle' | 'slot' | 'camera' | 'session' | 'invoice'
  relatedEntityId?: string
  status: AlertStatus
  assignedToUserId?: string
  assignedOperatorName?: string
  resolutionNotes?: string
  dedupKey?: string
  metadata?: Record<string, any>
  createdAt: string
  resolvedAt?: string
  updatedAt: string
}

export interface DashboardKPIs {
  totalCapacity: number
  availableSlots: number
  allocatedSlots: number
  occupiedSlots: number
  temporarilyUnavailableSlots: number
  disabledSlots: number
  verificationRequiredSlots: number
  occupancyPercentage: number
  activeSessionsCount: number
  vehiclesInsideFacility: number
  todayRevenue: number
  pendingPayments: number
  onlineCamerasCount: number
  totalCamerasCount: number
  openAlertsCount: number
}

export interface UtilisationAnalytics {
  averageOccupancyPercentage: number
  peakOccupancyPercentage: number
  averageParkingDurationMinutes: number
  vehicleArrivalCount: number
  vehicleDepartureCount: number
  parkingTurnoverRate: number
  averageAllocationTimeMs: number
  allocationSuccessRate: number
  allocationFailureCount: number
  vehicleCategoryDistribution: { category: string; count: number; percentage: number }[]
  floorUtilisation: { floorId: string; floorName: string; total: number; occupied: number; rate: number }[]
  zoneUtilisation: { zoneId: string; zoneName: string; total: number; occupied: number; rate: number }[]
  peakArrivalHours: { hour: string; count: number }[]
  peakDepartureHours: { hour: string; count: number }[]
  insights: string[]
}

export interface RevenueAnalytics {
  todayRevenue: number
  weeklyRevenue: number
  monthlyRevenue: number
  yearToDateRevenue: number
  totalCollectedRevenue: number
  pendingRevenue: number
  failedRevenue: number
  refundAmount: number
  cashRevenue: number
  digitalRevenue: number
  averageTransactionValue: number
  trendsDaily: { date: string; amount: number; count: number }[]
  revenueByCategory: { category: string; amount: number; percentage: number }[]
  revenueByMethod: { method: string; amount: number; percentage: number }[]
}

export interface AdminAuditRecord {
  id: string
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
  createdAt: string
}

export type ReportType =
  | 'OCCUPANCY'
  | 'SESSIONS'
  | 'VEHICLE_DISTRIBUTION'
  | 'REVENUE'
  | 'TRANSACTIONS'
  | 'REFUNDS'
  | 'UTILISATION'
  | 'DEVICE_HEALTH'
  | 'ALLOCATIONS'
  | 'ALERTS'

export interface ReportFilter {
  organizationId?: string
  facilityId?: string
  floorId?: string
  startDate?: string
  endDate?: string
  format?: 'CSV' | 'JSON'
}

