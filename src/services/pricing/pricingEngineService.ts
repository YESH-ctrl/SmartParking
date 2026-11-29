import { supabase, isSupabaseConfigured } from '../supabase/supabaseClient'
import {
  PricingPlan,
  PricingRule,
  PricingCalculationRequest,
  PricingCalculationResult,
  PricingBreakdownItem,
} from '@/types/pricing'
import { VehicleCategory } from '@/types/vehicle'

// Fallback in-memory default plan if database is unreachable
const DEFAULT_IN_MEMORY_PLAN: PricingPlan = {
  id: '54236f6f-11fe-4d29-bfbf-b506f171f83c',
  organizationId: '00000000-0000-0000-0000-000000000001',
  facilityId: '00000000-0000-0000-0000-000000000002',
  planName: 'Standard Mall Visitor Tariff',
  planCode: 'PLAN_STD_MALL_2026',
  description: 'Standard hourly pricing with 15-minute grace period and category tariffs',
  currency: 'INR',
  gracePeriodMinutes: 15,
  maxDailyCap: 500.0,
  lostTicketFee: 300.0,
  isActive: true,
  isDefault: true,
  effectiveFrom: '2026-01-01T00:00:00Z',
  rules: [
    { vehicleCategory: 'TWO_WHEELER', pricingType: 'HOURLY', firstHourRate: 20.0, additionalHourRate: 10.0, perMinuteRate: 0.17, flatRate: 30.0, overnightRate: 80.0, weekendMultiplier: 1.2, peakMultiplier: 1.0 },
    { vehicleCategory: 'HATCHBACK', pricingType: 'HOURLY', firstHourRate: 40.0, additionalHourRate: 20.0, perMinuteRate: 0.33, flatRate: 50.0, overnightRate: 120.0, weekendMultiplier: 1.2, peakMultiplier: 1.0 },
    { vehicleCategory: 'COMPACT_CAR', pricingType: 'HOURLY', firstHourRate: 40.0, additionalHourRate: 20.0, perMinuteRate: 0.33, flatRate: 50.0, overnightRate: 120.0, weekendMultiplier: 1.2, peakMultiplier: 1.0 },
    { vehicleCategory: 'SEDAN', pricingType: 'HOURLY', firstHourRate: 50.0, additionalHourRate: 25.0, perMinuteRate: 0.42, flatRate: 60.0, overnightRate: 150.0, weekendMultiplier: 1.2, peakMultiplier: 1.0 },
    { vehicleCategory: 'COMPACT_SUV', pricingType: 'HOURLY', firstHourRate: 50.0, additionalHourRate: 25.0, perMinuteRate: 0.42, flatRate: 60.0, overnightRate: 150.0, weekendMultiplier: 1.2, peakMultiplier: 1.0 },
    { vehicleCategory: 'MIDSIZE_SUV', pricingType: 'HOURLY', firstHourRate: 60.0, additionalHourRate: 30.0, perMinuteRate: 0.50, flatRate: 70.0, overnightRate: 180.0, weekendMultiplier: 1.2, peakMultiplier: 1.0 },
    { vehicleCategory: 'FULLSIZE_SUV', pricingType: 'HOURLY', firstHourRate: 60.0, additionalHourRate: 30.0, perMinuteRate: 0.50, flatRate: 70.0, overnightRate: 180.0, weekendMultiplier: 1.2, peakMultiplier: 1.0 },
    { vehicleCategory: 'LARGE_SUV', pricingType: 'HOURLY', firstHourRate: 70.0, additionalHourRate: 35.0, perMinuteRate: 0.58, flatRate: 80.0, overnightRate: 200.0, weekendMultiplier: 1.2, peakMultiplier: 1.0 },
    { vehicleCategory: 'MUV', pricingType: 'HOURLY', firstHourRate: 70.0, additionalHourRate: 35.0, perMinuteRate: 0.58, flatRate: 80.0, overnightRate: 200.0, weekendMultiplier: 1.2, peakMultiplier: 1.0 },
    { vehicleCategory: 'VAN', pricingType: 'HOURLY', firstHourRate: 80.0, additionalHourRate: 40.0, perMinuteRate: 0.67, flatRate: 90.0, overnightRate: 220.0, weekendMultiplier: 1.2, peakMultiplier: 1.0 },
    { vehicleCategory: 'OVERSIZED', pricingType: 'HOURLY', firstHourRate: 100.0, additionalHourRate: 50.0, perMinuteRate: 0.83, flatRate: 120.0, overnightRate: 300.0, weekendMultiplier: 1.2, peakMultiplier: 1.0 },
    { vehicleCategory: 'VAN_OVERSIZED', pricingType: 'HOURLY', firstHourRate: 100.0, additionalHourRate: 50.0, perMinuteRate: 0.83, flatRate: 120.0, overnightRate: 300.0, weekendMultiplier: 1.2, peakMultiplier: 1.0 },
  ],
}

export class PricingEngineService {
  // Integer arithmetic helpers to eliminate IEEE-754 floating-point inaccuracies
  private toCents(amount: number): number {
    return Math.round(amount * 100)
  }

  private fromCents(cents: number): number {
    return Math.round(cents) / 100
  }

  /**
   * Retrieves the active pricing plan from Supabase or fallback
   */
  async getActivePlan(facilityId?: string, planId?: string): Promise<PricingPlan> {
    if (isSupabaseConfigured()) {
      try {
        let query = supabase
          .from('pricing_plans')
          .select('*, pricing_rules(*)')
          .eq('is_active', true)

        if (planId) {
          query = query.eq('id', planId)
        } else if (facilityId && /^[0-9a-f-]{36}$/i.test(facilityId)) {
          query = query.eq('facility_id', facilityId)
        } else {
          query = query.eq('is_default', true)
        }

        const { data, error } = await query.order('created_at', { ascending: false }).limit(1)

        if (!error && data && data.length > 0) {
          const row = data[0]
          return {
            id: row.id,
            organizationId: row.organization_id,
            facilityId: row.facility_id,
            planName: row.plan_name,
            planCode: row.plan_code,
            description: row.description,
            currency: row.currency || 'INR',
            gracePeriodMinutes: row.grace_period_minutes ?? 15,
            maxDailyCap: parseFloat(row.max_daily_cap) || 500.0,
            lostTicketFee: parseFloat(row.lost_ticket_fee) || 300.0,
            isActive: row.is_active,
            isDefault: row.is_default,
            effectiveFrom: row.effective_from,
            effectiveTo: row.effective_to,
            metadata: row.metadata || {},
            rules: (row.pricing_rules || []).map((r: any) => ({
              id: r.id,
              planId: r.plan_id,
              vehicleCategory: r.vehicle_category,
              pricingType: r.pricing_type,
              firstHourRate: parseFloat(r.first_hour_rate),
              additionalHourRate: parseFloat(r.additional_hour_rate),
              perMinuteRate: parseFloat(r.per_minute_rate),
              flatRate: parseFloat(r.flat_rate),
              overnightRate: parseFloat(r.overnight_rate),
              weekendMultiplier: parseFloat(r.weekend_multiplier),
              peakMultiplier: parseFloat(r.peak_multiplier),
            })),
          }
        }
      } catch (err) {
        console.warn('Error fetching pricing plan from DB, using fallback:', err)
      }
    }

    return DEFAULT_IN_MEMORY_PLAN
  }

  /**
   * Main calculation engine with fixed-precision arithmetic
   */
  async calculateFee(request: PricingCalculationRequest): Promise<PricingCalculationResult> {
    const plan = await this.getActivePlan(request.facilityId, request.planId)
    const entryDate = new Date(request.entryTimeIso)
    const exitDate = new Date(request.exitTimeIso)

    const diffMs = Math.max(0, exitDate.getTime() - entryDate.getTime())
    const totalDurationMinutes = Math.max(0, Math.floor(diffMs / (1000 * 60)))

    const rule =
      plan.rules?.find((r) => r.vehicleCategory === request.vehicleCategory) ||
      DEFAULT_IN_MEMORY_PLAN.rules!.find((r) => r.vehicleCategory === request.vehicleCategory) ||
      DEFAULT_IN_MEMORY_PLAN.rules![3] // Fallback to Sedan

    const breakdown: PricingBreakdownItem[] = []
    let isGracePeriodApplied = false
    let isDailyCapApplied = false
    let isOvernightApplied = false
    let isWeekendApplied = false

    // 1. Lost Ticket Handling
    if (request.isLostTicket) {
      const lostFeeCents = this.toCents(plan.lostTicketFee)
      breakdown.push({
        description: 'Lost Ticket Penalty Fee',
        quantity: 1,
        unit: 'ticket',
        rate: plan.lostTicketFee,
        subtotal: plan.lostTicketFee,
      })

      return {
        totalDurationMinutes,
        billableDurationMinutes: totalDurationMinutes,
        gracePeriodMinutes: 0,
        isGracePeriodApplied: false,
        isOvernightApplied: false,
        isWeekendApplied: false,
        isDailyCapApplied: false,
        baseAmount: plan.lostTicketFee,
        additionalAmount: 0,
        discountAmount: 0,
        taxAmount: 0,
        finalPayableAmount: plan.lostTicketFee,
        currency: plan.currency,
        breakdown,
        planCode: plan.planCode,
        planId: plan.id,
        calculatedAt: new Date().toISOString(),
      }
    }

    // 2. Grace Period Check
    if (totalDurationMinutes <= plan.gracePeriodMinutes) {
      isGracePeriodApplied = true
      breakdown.push({
        description: `Grace Period Applied (${totalDurationMinutes} mins <= ${plan.gracePeriodMinutes} mins limit)`,
        quantity: totalDurationMinutes,
        unit: 'minutes',
        rate: 0,
        subtotal: 0,
      })

      return {
        totalDurationMinutes,
        billableDurationMinutes: 0,
        gracePeriodMinutes: plan.gracePeriodMinutes,
        isGracePeriodApplied: true,
        isOvernightApplied: false,
        isWeekendApplied: false,
        isDailyCapApplied: false,
        baseAmount: 0,
        additionalAmount: 0,
        discountAmount: 0,
        taxAmount: 0,
        finalPayableAmount: 0,
        currency: plan.currency,
        breakdown,
        planCode: plan.planCode,
        planId: plan.id,
        calculatedAt: new Date().toISOString(),
      }
    }

    // 3. Billable Duration & Hourly / Additional Calculation
    let baseCents = 0
    let additionalCents = 0

    // Billable duration in full hours (ceiling rounded)
    const billableHours = Math.max(1, Math.ceil(totalDurationMinutes / 60))

    // First hour
    const firstHourRate = rule.firstHourRate
    baseCents = this.toCents(firstHourRate)
    breakdown.push({
      description: `First Hour (${request.vehicleCategory})`,
      quantity: 1,
      unit: 'hour',
      rate: firstHourRate,
      subtotal: firstHourRate,
    })

    // Additional hours
    if (billableHours > 1) {
      const additionalHours = billableHours - 1
      const addlRate = rule.additionalHourRate
      additionalCents = this.toCents(additionalHours * addlRate)
      breakdown.push({
        description: `Additional Duration (${additionalHours} hr(s) @ ${plan.currency} ${addlRate}/hr)`,
        quantity: additionalHours,
        unit: 'hours',
        rate: addlRate,
        subtotal: this.fromCents(additionalCents),
      })
    }

    let subtotalCents = baseCents + additionalCents

    // 4. Overnight Surcharge
    // Check if session crosses midnight or spans > 12 hours
    const entryDay = entryDate.getUTCDate()
    const exitDay = exitDate.getUTCDate()
    const spansMidnight = entryDay !== exitDay || totalDurationMinutes > 720

    if (spansMidnight && rule.overnightRate > 0) {
      isOvernightApplied = true
      const overnightCents = this.toCents(rule.overnightRate)
      subtotalCents += overnightCents
      breakdown.push({
        description: `Overnight Parking Surcharge`,
        quantity: 1,
        unit: 'night',
        rate: rule.overnightRate,
        subtotal: rule.overnightRate,
      })
    }

    // 5. Weekend Multiplier
    const dayOfWeek = exitDate.getUTCDay()
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6 // Sun or Sat
    if (isWeekend && rule.weekendMultiplier > 1.0) {
      isWeekendApplied = true
      const surchargeCents = Math.round(subtotalCents * (rule.weekendMultiplier - 1.0))
      subtotalCents += surchargeCents
      breakdown.push({
        description: `Weekend Surcharge (${Math.round((rule.weekendMultiplier - 1.0) * 100)}%)`,
        quantity: 1,
        unit: 'multiplier',
        rate: rule.weekendMultiplier,
        subtotal: this.fromCents(surchargeCents),
      })
    }

    // 6. Max Daily Cap
    const maxCapCents = this.toCents(plan.maxDailyCap)
    if (subtotalCents > maxCapCents) {
      isDailyCapApplied = true
      const deductionCents = subtotalCents - maxCapCents
      subtotalCents = maxCapCents
      breakdown.push({
        description: `Maximum Daily Cap Applied (Capped at ${plan.currency} ${plan.maxDailyCap.toFixed(2)})`,
        quantity: 1,
        unit: 'cap',
        rate: -this.fromCents(deductionCents),
        subtotal: -this.fromCents(deductionCents),
      })
    }

    // 7. Promotional Discount
    let discountCents = 0
    if (request.promotionalDiscountPercent && request.promotionalDiscountPercent > 0) {
      const pct = Math.min(100, Math.max(0, request.promotionalDiscountPercent))
      discountCents = Math.round((subtotalCents * pct) / 100)
      subtotalCents = Math.max(0, subtotalCents - discountCents)
      breakdown.push({
        description: `Promotional Discount (${pct}% OFF)`,
        quantity: 1,
        unit: 'discount',
        rate: -this.fromCents(discountCents),
        subtotal: -this.fromCents(discountCents),
      })
    }

    // 8. Taxes (e.g., GST 18% inclusive or itemized; standard configurable tax 0% or configured)
    const taxRatePercent = 0.0 // Standard mall direct tariff is tax inclusive
    const taxCents = Math.round((subtotalCents * taxRatePercent) / 100)
    const finalPayableCents = subtotalCents + taxCents

    return {
      totalDurationMinutes,
      billableDurationMinutes: billableHours * 60,
      gracePeriodMinutes: plan.gracePeriodMinutes,
      isGracePeriodApplied,
      isOvernightApplied,
      isWeekendApplied,
      isDailyCapApplied,
      baseAmount: this.fromCents(baseCents),
      additionalAmount: this.fromCents(additionalCents),
      discountAmount: this.fromCents(discountCents),
      taxAmount: this.fromCents(taxCents),
      finalPayableAmount: this.fromCents(finalPayableCents),
      currency: plan.currency,
      breakdown,
      planCode: plan.planCode,
      planId: plan.id,
      calculatedAt: new Date().toISOString(),
    }
  }

  /**
   * Admin: List all pricing plans
   */
  async listPlans(): Promise<PricingPlan[]> {
    if (isSupabaseConfigured()) {
      try {
        const { data, error } = await supabase
          .from('pricing_plans')
          .select('*, pricing_rules(*)')
          .order('created_at', { ascending: false })

        if (!error && data) {
          return data.map((row: any) => ({
            id: row.id,
            organizationId: row.organization_id,
            facilityId: row.facility_id,
            planName: row.plan_name,
            planCode: row.plan_code,
            description: row.description,
            currency: row.currency || 'INR',
            gracePeriodMinutes: row.grace_period_minutes,
            maxDailyCap: parseFloat(row.max_daily_cap),
            lostTicketFee: parseFloat(row.lost_ticket_fee),
            isActive: row.is_active,
            isDefault: row.is_default,
            effectiveFrom: row.effective_from,
            effectiveTo: row.effective_to,
            metadata: row.metadata || {},
            rules: (row.pricing_rules || []).map((r: any) => ({
              id: r.id,
              planId: r.plan_id,
              vehicleCategory: r.vehicle_category,
              pricingType: r.pricing_type,
              firstHourRate: parseFloat(r.first_hour_rate),
              additionalHourRate: parseFloat(r.additional_hour_rate),
              perMinuteRate: parseFloat(r.per_minute_rate),
              flatRate: parseFloat(r.flat_rate),
              overnightRate: parseFloat(r.overnight_rate),
              weekendMultiplier: parseFloat(r.weekend_multiplier),
              peakMultiplier: parseFloat(r.peak_multiplier),
            })),
          }))
        }
      } catch (err) {
        console.warn('Error loading plans from DB:', err)
      }
    }

    return [DEFAULT_IN_MEMORY_PLAN]
  }

  /**
   * Admin: Create or update a pricing plan
   */
  async savePlan(plan: Partial<PricingPlan>): Promise<PricingPlan | null> {
    if (!isSupabaseConfigured()) {
      return { ...DEFAULT_IN_MEMORY_PLAN, ...plan } as PricingPlan
    }

    try {
      const planPayload = {
        organization_id: plan.organizationId || '00000000-0000-0000-0000-000000000001',
        facility_id: plan.facilityId || '00000000-0000-0000-0000-000000000002',
        plan_name: plan.planName || 'Custom Tariff Plan',
        plan_code: plan.planCode || `PLAN_${Date.now()}`,
        description: plan.description || '',
        currency: plan.currency || 'INR',
        grace_period_minutes: plan.gracePeriodMinutes ?? 15,
        max_daily_cap: plan.maxDailyCap ?? 500.0,
        lost_ticket_fee: plan.lostTicketFee ?? 300.0,
        is_active: plan.isActive ?? true,
        is_default: plan.isDefault ?? false,
      }

      let savedId = plan.id
      if (savedId) {
        await supabase.from('pricing_plans').update(planPayload).eq('id', savedId)
      } else {
        const { data, error } = await supabase.from('pricing_plans').insert(planPayload).select('id').single()
        if (error) throw error
        savedId = data.id
      }

      return (await this.getActivePlan(undefined, savedId)) || null
    } catch (err) {
      console.error('Error saving pricing plan:', err)
      return null
    }
  }
}

export const pricingEngineService = new PricingEngineService()

