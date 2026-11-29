import React, { useState, useEffect, useMemo, useCallback } from 'react'
import {
  CreditCard,
  DollarSign,
  Receipt,
  RotateCcw,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  AlertCircle,
  TrendingUp,
  Download,
  ShieldCheck,
  Ban,
  ArrowUpRight,
  Eye,
  Sliders,
  Calendar,
  Save,
  Building,
} from 'lucide-react'
import { billingService } from '@/services/billing/billingService'
import { paymentGatewayService } from '@/services/payments/paymentGatewayService'
import { pricingEngineService } from '@/services/pricing/pricingEngineService'
import { supabase, isSupabaseConfigured } from '@/services/supabase/supabaseClient'
import { Invoice, PaymentTransaction, PricingPlan, RefundRecord } from '@/types/pricing'

export const PaymentManagementPage: React.FC = () => {
  const [invoices, setInvoices] = useState<Invoice[]>([])
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([])
  const [plans, setPlans] = useState<PricingPlan[]>([])
  const [selectedPlan, setSelectedPlan] = useState<PricingPlan | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [methodFilter, setMethodFilter] = useState<string>('ALL')
  const [isLoading, setIsLoading] = useState(false)

  // Refund Modal State
  const [refundModalOpen, setRefundModalOpen] = useState(false)
  const [selectedInvoiceForRefund, setSelectedInvoiceForRefund] = useState<Invoice | null>(null)
  const [refundAmount, setRefundAmount] = useState<number>(0)
  const [refundReason, setRefundReason] = useState<string>('Customer Disputed Overcharge')
  const [isRefunding, setIsRefunding] = useState(false)
  const [refundSuccessMsg, setRefundSuccessMsg] = useState<string | null>(null)

  // Pricing Config Form State
  const [editGracePeriod, setEditGracePeriod] = useState<number>(15)
  const [editDailyCap, setEditDailyCap] = useState<number>(500)
  const [pricingSaveSuccess, setPricingSaveSuccess] = useState(false)

  // Load Data
  const loadData = useCallback(async () => {
    setIsLoading(true)
    try {
      if (isSupabaseConfigured()) {
        const [invRes, txRes] = await Promise.all([
          supabase.from('invoices').select('*').order('created_at', { ascending: false }).limit(100),
          supabase.from('payment_transactions').select('*').order('created_at', { ascending: false }).limit(100),
        ])

        if (invRes.data) {
          setInvoices(
            invRes.data.map((r: any) => ({
              id: r.id,
              organizationId: r.organization_id,
              facilityId: r.facility_id,
              parkingSessionId: r.parking_session_id,
              invoiceNumber: r.invoice_number,
              vehicleRegistration: r.vehicle_registration,
              vehicleCategory: r.vehicle_category,
              entryTime: r.entry_time,
              exitTime: r.exit_time,
              totalDurationMinutes: r.total_duration_minutes,
              billableDurationMinutes: r.billable_duration_minutes,
              gracePeriodMinutes: r.grace_period_minutes,
              baseAmount: parseFloat(r.base_amount),
              additionalAmount: parseFloat(r.additional_amount),
              discountAmount: parseFloat(r.discount_amount),
              taxAmount: parseFloat(r.tax_amount),
              totalAmount: parseFloat(r.total_amount),
              currency: r.currency || 'INR',
              paymentStatus: r.payment_status,
              itemizedBreakdown: r.itemized_breakdown || [],
              createdAt: r.created_at,
              updatedAt: r.updated_at,
            }))
          )
        }

        if (txRes.data) {
          setTransactions(
            txRes.data.map((r: any) => ({
              id: r.id,
              organizationId: r.organization_id,
              facilityId: r.facility_id,
              invoiceId: r.invoice_id,
              transactionReference: r.transaction_reference,
              paymentMethod: r.payment_method,
              paymentProvider: r.payment_provider,
              amount: parseFloat(r.amount),
              currency: r.currency || 'INR',
              status: r.status,
              paidAt: r.paid_at,
              createdAt: r.created_at,
              updatedAt: r.updated_at,
            }))
          )
        }
      }

      const planList = await pricingEngineService.listPlans()
      setPlans(planList)
      if (planList.length > 0) {
        setSelectedPlan(planList[0])
        setEditGracePeriod(planList[0].gracePeriodMinutes)
        setEditDailyCap(planList[0].maxDailyCap)
      }
    } catch (err) {
      console.error('Error loading payments data:', err)
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadData()
  }, [loadData])

  // Filtered invoices
  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const matchesSearch =
        inv.invoiceNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        inv.vehicleRegistration?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        inv.parkingSessionId?.toLowerCase().includes(searchQuery.toLowerCase())

      const matchesStatus = statusFilter === 'ALL' || inv.paymentStatus === statusFilter
      return matchesSearch && matchesStatus
    })
  }, [invoices, searchQuery, statusFilter])

  // Financial KPIs
  const metrics = useMemo(() => {
    const totalRev = invoices
      .filter((i) => i.paymentStatus === 'PAID')
      .reduce((sum, i) => sum + i.totalAmount, 0)

    const todayStart = new Date()
    todayStart.setUTCHours(0, 0, 0, 0)
    const todayRev = invoices
      .filter((i) => i.paymentStatus === 'PAID' && new Date(i.createdAt) >= todayStart)
      .reduce((sum, i) => sum + i.totalAmount, 0)

    const pendingCount = invoices.filter((i) => i.paymentStatus === 'PENDING').length
    const paidCount = invoices.filter((i) => i.paymentStatus === 'PAID').length
    const refundedTotal = invoices
      .filter((i) => i.paymentStatus === 'REFUNDED' || i.paymentStatus === 'PARTIALLY_REFUNDED')
      .reduce((sum, i) => sum + i.totalAmount, 0)

    return { totalRev, todayRev, pendingCount, paidCount, refundedTotal }
  }, [invoices])

  // Print/Download Receipt
  const handlePrintReceipt = (inv: Invoice) => {
    const html = billingService.generateReceiptHtml(inv)
    const win = window.open('', '_blank')
    if (win) {
      win.document.write(html)
      win.document.close()
      win.focus()
      setTimeout(() => win.print(), 500)
    }
  }

  // Open Refund Modal
  const handleOpenRefundModal = (inv: Invoice) => {
    setSelectedInvoiceForRefund(inv)
    setRefundAmount(inv.totalAmount)
    setRefundModalOpen(true)
    setRefundSuccessMsg(null)
  }

  // Submit Refund
  const handleProcessRefund = async () => {
    if (!selectedInvoiceForRefund || refundAmount <= 0) return
    setIsRefunding(true)

    try {
      const tx = transactions.find((t) => t.invoiceId === selectedInvoiceForRefund.id)
      const res = await paymentGatewayService.processRefund({
        paymentTransactionId: tx?.id || `sim-tx-${Date.now()}`,
        invoiceId: selectedInvoiceForRefund.id,
        amount: refundAmount,
        currency: selectedInvoiceForRefund.currency,
        reason: refundReason,
        authorizedBy: 'STORE_MANAGER_01',
      })

      if (res.success) {
        setRefundSuccessMsg(
          `Refund of ${selectedInvoiceForRefund.currency} ${refundAmount.toFixed(2)} processed! Ref: ${res.refundReference}`
        )
        setTimeout(() => {
          setRefundModalOpen(false)
          loadData()
        }, 1500)
      }
    } catch (err) {
      console.error('Refund failed:', err)
    } finally {
      setIsRefunding(false)
    }
  }

  // Save Pricing Plan Changes
  const handleSavePricingConfig = async () => {
    if (!selectedPlan) return
    const updated = await pricingEngineService.savePlan({
      ...selectedPlan,
      gracePeriodMinutes: editGracePeriod,
      maxDailyCap: editDailyCap,
    })

    if (updated) {
      setPricingSaveSuccess(true)
      setTimeout(() => setPricingSaveSuccess(false), 3000)
      loadData()
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-white rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 font-semibold text-xs tracking-wider uppercase">
            <DollarSign className="w-4 h-4" />
            <span>Task 06 — FinTech Engine & Dynamic Tariffs</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
            Parking Payments, Dynamic Pricing & Transactions
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Configurable category tariffs, automated invoice generation, cryptographic payment gateways, and audited refunds.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={loadData}
            disabled={isLoading}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 transition-all"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Ledger</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Total Revenue */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Total Revenue</span>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono mt-2">
            ₹{metrics.totalRev.toFixed(2)}
          </div>
          <span className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1 mt-1">
            <TrendingUp className="w-3 h-3" /> All-time collected
          </span>
        </div>

        {/* Today's Revenue */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Today's Collections</span>
            <Calendar className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono mt-2">
            ₹{metrics.todayRev.toFixed(2)}
          </div>
          <span className="text-[11px] text-slate-400 mt-1 block">Live 24-hr window</span>
        </div>

        {/* Paid Sessions */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Paid Invoices</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-emerald-600 font-mono mt-2">
            {metrics.paidCount}
          </div>
          <span className="text-[11px] text-slate-400 mt-1 block">Settled transactions</span>
        </div>

        {/* Pending Invoices */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Pending Invoices</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-amber-600 font-mono mt-2">
            {metrics.pendingCount}
          </div>
          <span className="text-[11px] text-slate-400 mt-1 block">Vehicles in lot / unpaid</span>
        </div>

        {/* Total Refunds */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
            <span>Refunds Issued</span>
            <RotateCcw className="w-4 h-4 text-rose-500" />
          </div>
          <div className="text-2xl font-bold text-rose-600 font-mono mt-2">
            ₹{metrics.refundedTotal.toFixed(2)}
          </div>
          <span className="text-[11px] text-rose-500 font-semibold mt-1 block">Audited chargebacks</span>
        </div>
      </div>

      {/* Main Grid: Ledger & Dynamic Pricing Admin */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Ledger & Invoices Table (2 Cols) */}
        <div className="lg:col-span-2 space-y-4">
          {/* Filter Bar */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search invoice number, plate, or session..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 outline-hidden focus:ring-2 focus:ring-indigo-500 font-medium text-slate-800"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-slate-600">Status:</span>
              {(['ALL', 'PAID', 'PENDING', 'REFUNDED'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
                    statusFilter === st
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Table */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-indigo-600" />
                <h3 className="font-bold text-slate-900 text-sm">Audited Invoice Ledger</h3>
              </div>
              <span className="text-xs font-mono font-bold text-slate-500">
                {filteredInvoices.length} Records
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/75 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Vehicle</th>
                    <th className="py-3 px-4">Duration</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {filteredInvoices.length > 0 ? (
                    filteredInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-3.5 px-4 font-mono font-bold text-indigo-700">
                          {inv.invoiceNumber}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="font-mono font-bold text-slate-900 block">
                            {inv.vehicleRegistration || 'Visitor'}
                          </span>
                          <span className="text-[11px] text-slate-400">{inv.vehicleCategory}</span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 font-mono">
                          {Math.floor(inv.totalDurationMinutes / 60)}h {inv.totalDurationMinutes % 60}m
                        </td>
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                          {inv.currency} {inv.totalAmount.toFixed(2)}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                              inv.paymentStatus === 'PAID'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : inv.paymentStatus === 'PENDING'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}
                          >
                            {inv.paymentStatus}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right space-x-2">
                          <button
                            onClick={() => handlePrintReceipt(inv)}
                            className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px] transition-all"
                            title="Download/Print Receipt"
                          >
                            <Download className="w-3.5 h-3.5 inline mr-1" />
                            Receipt
                          </button>

                          {inv.paymentStatus === 'PAID' && (
                            <button
                              onClick={() => handleOpenRefundModal(inv)}
                              className="px-2.5 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-[11px] transition-all"
                              title="Process Authorized Refund"
                            >
                              Refund
                            </button>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        No transactions found matching your criteria.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Dynamic Pricing Admin Card (1 Col) */}
        <div className="space-y-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-indigo-600" />
                <h3 className="font-bold text-slate-900 text-sm">Dynamic Pricing Plan</h3>
              </div>
              <span className="text-[10px] font-mono font-bold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded border border-emerald-200">
                ACTIVE
              </span>
            </div>

            {selectedPlan && (
              <div className="space-y-3.5 text-xs">
                <div>
                  <span className="text-slate-500 font-medium">Plan Name:</span>
                  <div className="font-bold text-slate-800 text-sm mt-0.5">{selectedPlan.planName}</div>
                  <span className="font-mono text-[11px] text-slate-400">{selectedPlan.planCode}</span>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <label className="text-slate-500 font-semibold block mb-1">Grace Period:</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0"
                        max="60"
                        value={editGracePeriod}
                        onChange={(e) => setEditGracePeriod(parseInt(e.target.value, 10) || 0)}
                        className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-mono font-bold text-slate-800"
                      />
                      <span className="text-slate-400 text-[11px]">mins</span>
                    </div>
                  </div>

                  <div>
                    <label className="text-slate-500 font-semibold block mb-1">Max Daily Cap:</label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="50"
                        max="5000"
                        value={editDailyCap}
                        onChange={(e) => setEditDailyCap(parseFloat(e.target.value) || 0)}
                        className="w-full p-2 bg-slate-50 border border-slate-200 rounded-lg font-mono font-bold text-slate-800"
                      />
                      <span className="text-slate-400 text-[11px]">₹</span>
                    </div>
                  </div>
                </div>

                {/* Category Tariff Breakdown Table */}
                <div className="pt-2">
                  <span className="text-slate-500 font-bold block mb-1.5">Category Rates (First / Addl):</span>
                  <div className="max-h-[220px] overflow-y-auto border border-slate-100 rounded-xl divide-y divide-slate-100 bg-slate-50/50">
                    {selectedPlan.rules?.map((r, idx) => (
                      <div key={idx} className="p-2 flex items-center justify-between text-[11px]">
                        <span className="font-bold text-slate-700">{r.vehicleCategory}</span>
                        <span className="font-mono text-slate-600">
                          ₹{r.firstHourRate.toFixed(0)} / ₹{r.additionalHourRate.toFixed(0)} hr
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {pricingSaveSuccess && (
                  <div className="p-2.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Pricing rules updated successfully in Supabase!</span>
                  </div>
                )}

                <button
                  onClick={handleSavePricingConfig}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-1.5 transition-all"
                >
                  <Save className="w-4 h-4" />
                  <span>Update Tariff Rules</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Authorized Refund Modal */}
      {refundModalOpen && selectedInvoiceForRefund && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white w-full max-w-md rounded-3xl p-6 border border-slate-200 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2 text-rose-600">
                <RotateCcw className="w-5 h-5" />
                <h3 className="font-bold text-slate-900 text-base">Issue Authorized Refund</h3>
              </div>
              <button
                onClick={() => setRefundModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold"
              >
                ×
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Invoice Number:</span>
                  <span className="font-mono font-bold text-slate-800">
                    {selectedInvoiceForRefund.invoiceNumber}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Vehicle:</span>
                  <span className="font-mono text-slate-800">
                    {selectedInvoiceForRefund.vehicleRegistration || 'Visitor'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Paid Amount:</span>
                  <span className="font-mono font-bold text-emerald-600">
                    {selectedInvoiceForRefund.currency} {selectedInvoiceForRefund.totalAmount.toFixed(2)}
                  </span>
                </div>
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Refund Amount:</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  max={selectedInvoiceForRefund.totalAmount}
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(parseFloat(e.target.value) || 0)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl font-mono font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="font-semibold text-slate-700 block mb-1">Reason for Refund:</label>
                <select
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-800"
                >
                  <option value="Customer Disputed Overcharge">Customer Disputed Overcharge</option>
                  <option value="Double Payment / Gateway Glitch">Double Payment / Gateway Glitch</option>
                  <option value="Barrier Opened Without Physical Delay">Barrier Opened Without Delay</option>
                  <option value="Special Goodwill / Management Waiver">Special Goodwill / Management Waiver</option>
                </select>
              </div>

              {refundSuccessMsg && (
                <div className="p-3 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl">
                  {refundSuccessMsg}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setRefundModalOpen(false)}
                className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-bold text-xs transition-all"
              >
                Cancel
              </button>
              <button
                onClick={handleProcessRefund}
                disabled={isRefunding || refundAmount <= 0}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-md transition-all flex items-center gap-1.5"
              >
                {isRefunding ? 'Processing...' : 'Authorize Refund'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

