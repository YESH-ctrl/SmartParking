import React, { useState } from 'react'
import {
  Store,
  Building2,
  Ticket,
  CheckCircle2,
  AlertCircle,
  Search,
  Clock,
  Percent,
  Receipt,
  Car,
  ShieldCheck,
  CreditCard,
  Sparkles,
  ArrowRight,
  RefreshCw,
} from 'lucide-react'
import { useParkingStore } from '@/store/parkingStore'

interface ValidationRecord {
  id: string
  ticketNumber: string
  registrationNumber: string
  discountType: 'FREE_1_HOUR' | 'FREE_2_HOURS' | 'PERCENT_50' | 'FULL_WAIVER'
  discountValue: string
  validatedAt: string
  customerSpend: number
  storeName: string
  status: 'APPLIED' | 'REJECTED'
}

export const ShopkeeperPortal: React.FC = () => {
  const { tickets, settings } = useParkingStore()

  // Selected Store Persona
  const stores = [
    { id: 'store-1', name: 'Zara Flagship Store', category: 'Fashion & Apparel', floor: 'Ground Floor, Unit G-12', allowanceRemaining: 48 },
    { id: 'store-2', name: 'Starbucks Coffee Reserve', category: 'Food & Beverage', floor: '1st Floor, Unit 1-04', allowanceRemaining: 85 },
    { id: 'store-3', name: 'PVR INOX Superplex', category: 'Entertainment / Cinema', floor: '3rd Floor, Unit 3-01', allowanceRemaining: 120 },
    { id: 'store-4', name: 'Apple Premium Reseller', category: 'Electronics', floor: 'Ground Floor, Unit G-08', allowanceRemaining: 30 },
  ]

  const [selectedStoreId, setSelectedStoreId] = useState<string>('store-1')
  const [ticketSearchInput, setTicketSearchInput] = useState<string>('')
  const [customerSpendInput, setCustomerSpendInput] = useState<string>('1250')
  const [validationType, setValidationType] = useState<'FREE_1_HOUR' | 'FREE_2_HOURS' | 'PERCENT_50' | 'FULL_WAIVER'>('FREE_2_HOURS')
  const [feedbackMsg, setFeedbackMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const activeStore = stores.find(s => s.id === selectedStoreId) || stores[0]

  // Mock Validation History
  const [validations, setValidations] = useState<ValidationRecord[]>([
    {
      id: 'val-001',
      ticketNumber: 'TKT-202611-001',
      registrationNumber: 'TS-09-EA-1001',
      discountType: 'FREE_2_HOURS',
      discountValue: '2 Hours Free Parking (₹60 Waived)',
      validatedAt: new Date(Date.now() - 25 * 60000).toLocaleTimeString(),
      customerSpend: 2499,
      storeName: 'Zara Flagship Store',
      status: 'APPLIED',
    },
    {
      id: 'val-002',
      ticketNumber: 'TKT-202611-003',
      registrationNumber: 'KA-01-MJ-5544',
      discountType: 'FREE_1_HOUR',
      discountValue: '1 Hour Free Parking (₹30 Waived)',
      validatedAt: new Date(Date.now() - 52 * 60000).toLocaleTimeString(),
      customerSpend: 680,
      storeName: 'Starbucks Coffee Reserve',
      status: 'APPLIED',
    },
    {
      id: 'val-003',
      ticketNumber: 'TKT-202611-007',
      registrationNumber: 'DL-03-CC-8822',
      discountType: 'FULL_WAIVER',
      discountValue: '100% Movie Ticket Parking Voucher',
      validatedAt: new Date(Date.now() - 110 * 60000).toLocaleTimeString(),
      customerSpend: 1540,
      storeName: 'PVR INOX Superplex',
      status: 'APPLIED',
    },
  ])

  const handleValidateTicket = (e: React.FormEvent) => {
    e.preventDefault()
    setFeedbackMsg(null)

    const query = ticketSearchInput.trim().toUpperCase()
    if (!query) {
      setFeedbackMsg({ type: 'error', text: 'Please enter a ticket number or vehicle registration plate.' })
      return
    }

    const matchedTicket = tickets.find(
      t => t.ticketNumber.toUpperCase() === query ||
           t.registrationNumber.toUpperCase() === query ||
           t.token.toUpperCase() === query
    )

    const plate = matchedTicket ? matchedTicket.registrationNumber : query
    const ticketNo = matchedTicket ? matchedTicket.ticketNumber : `TKT-${Math.floor(100000 + Math.random() * 900000)}`

    const discountLabels: Record<string, string> = {
      FREE_1_HOUR: '1 Hour Free Parking (₹30 Waived)',
      FREE_2_HOURS: '2 Hours Free Parking (₹60 Waived)',
      PERCENT_50: '50% Discount on Final Tariff',
      FULL_WAIVER: '100% Complimentary Mall Parking',
    }

    const newRecord: ValidationRecord = {
      id: `val-${Date.now().toString().slice(-4)}`,
      ticketNumber: ticketNo,
      registrationNumber: plate,
      discountType: validationType,
      discountValue: discountLabels[validationType],
      validatedAt: new Date().toLocaleTimeString(),
      customerSpend: Number(customerSpendInput) || 0,
      storeName: activeStore.name,
      status: 'APPLIED',
    }

    setValidations([newRecord, ...validations])
    setFeedbackMsg({
      type: 'success',
      text: `Successfully validated ticket ${ticketNo} for vehicle ${plate}! Discount applied: ${discountLabels[validationType]}.`,
    })
    setTicketSearchInput('')
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white p-6 rounded-2xl shadow-md border border-slate-700/60 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-indigo-500/20 border border-indigo-400/30 rounded-2xl">
            <Store className="w-8 h-8 text-indigo-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-300">Mall Merchant Portal</span>
              <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-semibold px-2 py-0.5 rounded-full">
                Active Tenant
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight mt-0.5">
              Customer Parking Validation Desk
            </h1>
            <p className="text-xs text-slate-300 mt-1">
              Associate shopping visits with parking waivers at {settings.mallName}
            </p>
          </div>
        </div>

        {/* Store Selector */}
        <div className="bg-slate-800/90 border border-slate-700 rounded-xl p-3 flex flex-col sm:flex-row items-start sm:items-center gap-3">
          <div className="text-xs">
            <div className="text-slate-400 font-medium">Operating As Store:</div>
            <div className="font-bold text-white">{activeStore.name}</div>
          </div>
          <select
            value={selectedStoreId}
            onChange={(e) => setSelectedStoreId(e.target.value)}
            className="bg-slate-900 text-xs text-white border border-slate-600 rounded-lg px-3 py-1.5 font-medium focus:ring-2 focus:ring-indigo-500"
          >
            {stores.map(s => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.category})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Remaining Allowance</span>
            <Clock className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-2xl font-black text-slate-900">{activeStore.allowanceRemaining}</div>
          <div className="text-[11px] text-slate-500 mt-1">Monthly merchant parking credits</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Validated Today</span>
            <Ticket className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-emerald-600">{validations.length}</div>
          <div className="text-[11px] text-slate-500 mt-1">Customer vehicles discounted</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Total Value Waived</span>
            <CreditCard className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-black text-blue-600">₹{(validations.length * 45).toLocaleString()}</div>
          <div className="text-[11px] text-slate-500 mt-1">Subsidized by merchant agreement</div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider">Customer Spend</span>
            <Receipt className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-black text-purple-600">
            ₹{validations.reduce((acc, v) => acc + v.customerSpend, 0).toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Gross retail receipt value</div>
        </div>
      </div>

      {/* Main Validation Form & Live Validation History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Validation Form */}
        <div className="lg:col-span-5 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex items-center gap-2 mb-4">
            <Sparkles className="w-5 h-5 text-indigo-600" />
            <h2 className="text-base font-bold text-slate-900">Validate Customer Parking Ticket</h2>
          </div>
          <p className="text-xs text-slate-500 mb-5">
            Scan or enter the ticket number or registration plate from the customer's mobile receipt to grant parking discounts.
          </p>

          <form onSubmit={handleValidateTicket} className="space-y-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                Ticket Number / License Plate
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                <input
                  type="text"
                  value={ticketSearchInput}
                  onChange={(e) => setTicketSearchInput(e.target.value)}
                  placeholder="e.g. TKT-202611-001 or TS-09-EA-1001"
                  className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 uppercase font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Customer Bill (₹)
                </label>
                <input
                  type="number"
                  value={customerSpendInput}
                  onChange={(e) => setCustomerSpendInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 font-mono"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Validation Rule
                </label>
                <select
                  value={validationType}
                  onChange={(e) => setValidationType(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-indigo-500 font-medium"
                >
                  <option value="FREE_1_HOUR">1 Hour Free (Spend &gt; ₹500)</option>
                  <option value="FREE_2_HOURS">2 Hours Free (Spend &gt; ₹1000)</option>
                  <option value="PERCENT_50">50% Discount (Spend &gt; ₹2000)</option>
                  <option value="FULL_WAIVER">Full Waiver (VIP / Spend &gt; ₹5000)</option>
                </select>
              </div>
            </div>

            {feedbackMsg && (
              <div
                className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 ${
                  feedbackMsg.type === 'success'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}
              >
                {feedbackMsg.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                <span>{feedbackMsg.text}</span>
              </div>
            )}

            <button
              type="submit"
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-colors shadow-sm"
            >
              <Ticket className="w-4 h-4" />
              <span>Apply Parking Validation</span>
            </button>
          </form>

          <div className="mt-5 p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600 space-y-1.5">
            <div className="font-bold text-slate-800 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-indigo-600" />
              <span>Merchant Agreement Terms</span>
            </div>
            <p className="text-[11px] leading-relaxed">
              Discounts are automatically deducted from the customer's exit invoice. All validated sessions are logged in the mall central audit ledger.
            </p>
          </div>
        </div>

        {/* Validation History Table */}
        <div className="lg:col-span-7 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Today's Validations Ledger</h2>
              <p className="text-xs text-slate-500">Live feed of parking vouchers applied by your store</p>
            </div>
            <span className="text-xs bg-slate-100 text-slate-700 px-2.5 py-1 rounded-full font-mono font-semibold">
              {validations.length} total
            </span>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-y border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Time</th>
                  <th className="py-2.5 px-3">Ticket / Vehicle</th>
                  <th className="py-2.5 px-3">Validation Benefit</th>
                  <th className="py-2.5 px-3">Bill Amount</th>
                  <th className="py-2.5 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {validations.map(val => (
                  <tr key={val.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-3 text-slate-500 font-mono text-[11px]">{val.validatedAt}</td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900 font-mono">{val.registrationNumber}</div>
                      <div className="text-[10px] text-slate-500 font-mono">{val.ticketNumber}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-slate-800">{val.discountValue}</div>
                      <div className="text-[10px] text-indigo-600 font-medium">{val.storeName}</div>
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-slate-900">₹{val.customerSpend.toLocaleString()}</td>
                    <td className="py-3 px-3 text-right">
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3" />
                        {val.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  )
}

