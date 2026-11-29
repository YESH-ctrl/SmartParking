import { VehicleCategory } from './vehicle'

export type PaymentMethod =
  | 'UPI'
  | 'CARD'
  | 'NET_BANKING'
  | 'WALLET'
  | 'CASH'
  | 'FASTAG'
  | 'EXEMPTION'

export type PaymentProviderType =
  | 'SIMULATED'
  | 'RAZORPAY'
  | 'STRIPE'
  | 'CASH_REGISTER'

export type PaymentStatus =
  | 'INITIATED'
  | 'PENDING'
  | 'SUCCESS'
  | 'FAILED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'REFUNDED'
  | 'PARTIALLY_REFUNDED'

export type InvoiceStatus =
  | 'PENDING'
  | 'PAID'
  | 'EXEMPT'
  | 'CANCELLED'
  | 'REFUNDED'
  | 'PARTIALLY_REFUNDED'

export interface PricingPlan {
  id: string
  organizationId: string
  facilityId?: string
  planName: string
  planCode: string
  description?: string
  currency: string
  gracePeriodMinutes: number
  maxDailyCap: number
  lostTicketFee: number
  isActive: boolean
  isDefault: boolean
  effectiveFrom: string
  effectiveTo?: string
  metadata?: Record<string, any>
  rules?: PricingRule[]
  createdAt?: string
  updatedAt?: string
}

export interface PricingRule {
  id?: string
  planId?: string
  vehicleCategory: VehicleCategory
  pricingType: 'HOURLY' | 'PER_MINUTE' | 'FLAT' | 'SLAB'
  firstHourRate: number
  additionalHourRate: number
  perMinuteRate: number
  flatRate: number
  overnightRate: number
  weekendMultiplier: number
  peakMultiplier: number
  createdAt?: string
}

export interface PricingCalculationRequest {
  entryTimeIso: string
  exitTimeIso: string
  vehicleCategory: VehicleCategory
  facilityId?: string
  planId?: string
  promotionalDiscountPercent?: number
  isLostTicket?: boolean
  customHourlyMultiplier?: number
}

export interface PricingBreakdownItem {
  description: string
  quantity: number
  unit: string
  rate: number
  subtotal: number
}

export interface PricingCalculationResult {
  totalDurationMinutes: number
  billableDurationMinutes: number
  gracePeriodMinutes: number
  isGracePeriodApplied: boolean
  isOvernightApplied: boolean
  isWeekendApplied: boolean
  isDailyCapApplied: boolean
  baseAmount: number
  additionalAmount: number
  discountAmount: number
  taxAmount: number
  finalPayableAmount: number
  currency: string
  breakdown: PricingBreakdownItem[]
  planCode: string
  planId?: string
  calculatedAt: string
}

export interface Invoice {
  id: string
  organizationId: string
  facilityId: string
  parkingSessionId?: string
  ticketId?: string
  invoiceNumber: string
  vehicleRegistration?: string
  vehicleCategory: VehicleCategory
  entryTime: string
  exitTime: string
  totalDurationMinutes: number
  billableDurationMinutes: number
  gracePeriodMinutes: number
  pricingPlanId?: string
  pricingPlanCode?: string
  baseAmount: number
  additionalAmount: number
  discountAmount: number
  taxAmount: number
  totalAmount: number
  currency: string
  paymentStatus: InvoiceStatus
  itemizedBreakdown: PricingBreakdownItem[]
  idempotencyKey?: string
  createdAt: string
  updatedAt: string
}

export interface PaymentTransaction {
  id: string
  organizationId: string
  facilityId: string
  invoiceId: string
  parkingSessionId?: string
  transactionReference: string
  paymentMethod: PaymentMethod
  paymentProvider: PaymentProviderType
  providerOrderId?: string
  providerPaymentId?: string
  providerSignature?: string
  amount: number
  currency: string
  status: PaymentStatus
  paidAt?: string
  errorCode?: string
  errorMessage?: string
  idempotencyKey?: string
  metadata?: Record<string, any>
  createdAt: string
  updatedAt: string
}

export interface RefundRecord {
  id: string
  organizationId: string
  facilityId: string
  paymentTransactionId: string
  invoiceId: string
  refundReference: string
  amount: number
  currency: string
  reason: string
  status: 'PENDING' | 'COMPLETED' | 'FAILED'
  authorizedBy: string
  providerRefundId?: string
  metadata?: Record<string, any>
  createdAt: string
}

export interface FinancialAuditLog {
  id: string
  organizationId: string
  facilityId: string
  entityType: 'INVOICE' | 'PAYMENT' | 'REFUND' | 'PRICING_PLAN'
  entityId: string
  action: string
  actor: string
  actorRole: string
  amount?: number
  currency?: string
  previousState?: Record<string, any>
  newState?: Record<string, any>
  reason?: string
  ipAddress?: string
  createdAt: string
}

