import React, { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useParkingStore } from '@/store/parkingStore'
import {
  Car,
  Compass,
  MapPin,
  Clock,
  ShieldCheck,
  CreditCard,
  PhoneCall,
  CheckCircle2,
  AlertCircle,
  Search,
  ExternalLink,
  ChevronRight,
  QrCode,
  Download,
  Smartphone,
  Check,
  Receipt,
} from 'lucide-react'
import { StatusPill } from '@/components/common/StatusPill'
import { calculateParkingFee } from '@/utils/pricing'
import { billingService } from '@/services/billing/billingService'
import { paymentGatewayService } from '@/services/payments/paymentGatewayService'
import { Invoice } from '@/types/pricing'

export const CustomerPortal: React.FC = () => {
  const { token } = useParams<{ token?: string }>()
  const navigate = useNavigate()

  const tickets = useParkingStore(s => s.tickets)
  const slots = useParkingStore(s => s.slots)
  const settings = useParkingStore(s => s.settings)
  const confirmVehicleParked = useParkingStore(s => s.confirmVehicleParked)
  const processVehicleExit = useParkingStore(s => s.processVehicleExit)

  const [manualTokenInput, setManualTokenInput] = useState<string>('')
  const [ticketSearchError, setTicketSearchError] = useState<string | null>(null)
  const [liveDuration, setLiveDuration] = useState<number>(0)
  const [exitProcessing, setExitProcessing] = useState<boolean>(false)
  const [exitSuccessMsg, setExitSuccessMsg] = useState<string | null>(null)

  // Payment Modal State
  const [payModalOpen, setPayModalOpen] = useState(false)
  const [selectedPayMethod, setSelectedPayMethod] = useState<'UPI' | 'CARD' | 'CASH'>('UPI')
  const [invoice, setInvoice] = useState<Invoice | null>(null)
  const [isProcessingPayment, setIsProcessingPayment] = useState(false)
  const [paidSuccess, setPaidSuccess] = useState(false)

  // Find ticket by token or fallback to the most recent active ticket
  const ticket = tickets.find(t => t.token === token || t.id === token || t.ticketNumber === token)
    || (token ? undefined : tickets[0])

  const assignedSlot = ticket ? slots.find(s => s.id === ticket.slotId) : undefined

  // Live timer for elapsed parking duration
  useEffect(() => {
    if (!ticket) return

    const updateDuration = () => {
      const entryTime = new Date(ticket.entryTime).getTime()
      const now = ticket.exitTime ? new Date(ticket.exitTime).getTime() : Date.now()
      const diffMinutes = Math.max(0, Math.floor((now - entryTime) / (1000 * 60)))
      setLiveDuration(diffMinutes)
    }

    updateDuration()
    const interval = setInterval(updateDuration, 10000)
    return () => clearInterval(interval)
  }, [ticket])

  const handleManualSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (!manualTokenInput.trim()) return

    const found = tickets.find(
      t => t.token.toLowerCase() === manualTokenInput.trim().toLowerCase() ||
           t.ticketNumber.toLowerCase() === manualTokenInput.trim().toLowerCase() ||
           t.registrationNumber?.toLowerCase() === manualTokenInput.trim().toLowerCase()
    )

    if (found) {
      setTicketSearchError(null)
      navigate(`/customer/ticket/${found.token}`)
    } else {
      setTicketSearchError('Ticket not found. Please verify the code on your printed receipt.')
    }
  }

  const handleConfirmParked = () => {
    if (ticket && assignedSlot) {
      confirmVehicleParked(assignedSlot.id, ticket.id)
    }
  }

  const handleSimulateExit = () => {
    if (!ticket) return
    setExitProcessing(true)
    setTimeout(() => {
      const res = processVehicleExit(ticket.token, 'UPI')
      setExitProcessing(false)
      if (res.success) {
        setExitSuccessMsg(`Payment of $${res.fee.toFixed(2)} received. Exit barrier opened. Have a safe journey!`)
      }
    }, 1000)
  }

  const handleOpenPayment = async () => {
    if (!ticket) return
    setIsProcessingPayment(true)
    try {
      const inv = await billingService.generateInvoice({
        ticketId: ticket.id,
        ticketToken: ticket.token,
        vehicleRegistration: ticket.registrationNumber,
        vehicleCategory: ticket.vehicleCategory as any,
        entryTimeIso: ticket.entryTime,
        exitTimeIso: new Date().toISOString(),
      })
      setInvoice(inv)
      setPaidSuccess(inv.paymentStatus === 'PAID')
      setPayModalOpen(true)
    } finally {
      setIsProcessingPayment(false)
    }
  }

  const handleExecutePayment = async () => {
    if (!invoice) return
    setIsProcessingPayment(true)
    try {
      const order = await paymentGatewayService.createPaymentOrder(invoice.id, selectedPayMethod)
      if (order.success) {
        const simProvider = paymentGatewayService.getSimulatedProvider()
        const sig = simProvider.createSignature(order.orderId, `pay_sim_${Date.now()}`)
        const verifyRes = await paymentGatewayService.confirmPayment({
          invoiceId: invoice.id,
          providerOrderId: order.orderId,
          providerPaymentId: `pay_sim_${Date.now()}`,
          providerSignature: sig,
          paymentMethod: selectedPayMethod,
          amount: invoice.totalAmount,
          currency: invoice.currency,
        })
        if (verifyRes.success) {
          setPaidSuccess(true)
          setInvoice({ ...invoice, paymentStatus: 'PAID' })
        }
      }
    } finally {
      setIsProcessingPayment(false)
    }
  }

  const handleDownloadReceipt = () => {
    if (!invoice) return
    const html = billingService.generateReceiptHtml(invoice)
    const win = window.open('', '_blank')
    if (win) {
      win.document.write(html)
      win.document.close()
      win.focus()
      setTimeout(() => win.print(), 500)
    }
  }

  // Calculate live fee
  const currentFee = ticket
    ? calculateParkingFee(ticket.entryTime, ticket.exitTime || new Date().toISOString(), ticket.vehicleCategory, settings.pricing)
    : null

  return (
    <div className="max-w-md mx-auto py-4 px-4 sm:px-0 space-y-5">
      
      {/* Top Mobile Bar */}
      <div className="text-center space-y-1">
        <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 text-emerald-700 rounded-full text-xs font-semibold border border-emerald-200">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>{settings.mallName} Smart Parking Pass</span>
        </div>
        <div className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full inline-block font-mono">
          Live Gateway: Not enabled in simulation (Sandbox Mode)
        </div>
        <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">Customer Parking Portal</h1>
      </div>

      {/* If no ticket found or searching */}
      {!ticket ? (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-md space-y-4 text-center">
          <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-600 mx-auto flex items-center justify-center">
            <QrCode className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-bold text-slate-900 text-base">Enter Ticket Code</h2>
            <p className="text-xs text-slate-500 mt-1">
              If camera scanning was bypassed, enter your ticket number or token below.
            </p>
          </div>

          <form onSubmit={handleManualSearch} className="space-y-3">
            <input
              type="text"
              placeholder="e.g. TKT-2026-8812 or tk_..."
              value={manualTokenInput}
              onChange={(e) => setManualTokenInput(e.target.value)}
              className="w-full p-3 rounded-xl border border-slate-300 text-center font-mono font-bold text-sm text-slate-900 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
            />
            {ticketSearchError && (
              <p className="text-xs text-rose-600 font-medium">{ticketSearchError}</p>
            )}
            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-bold text-xs shadow-md transition-all"
            >
              Search Ticket
            </button>
          </form>

          {/* Quick links to existing mock tickets */}
          <div className="pt-3 border-t border-slate-100 text-left">
            <span className="text-[11px] font-semibold text-slate-400 uppercase">Demo Active Tickets:</span>
            <div className="space-y-1.5 mt-2">
              {tickets.slice(0, 3).map(t => (
                <button
                  key={t.id}
                  onClick={() => navigate(`/customer/ticket/${t.token}`)}
                  className="w-full text-left p-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs flex items-center justify-between"
                >
                  <span className="font-mono font-bold text-slate-700">{t.ticketNumber} ({t.slotId})</span>
                  <span className="text-[10px] text-brand-600 font-medium">Open →</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* ================= TICKET ACTIVE VIEW ================= */
        <div className="space-y-4">
          
          {/* Main Hero Slot Card */}
          <div className="bg-gradient-to-br from-slate-900 via-navy-900 to-slate-950 text-white p-6 rounded-3xl shadow-xl border border-slate-800 text-center relative overflow-hidden">
            <div className="flex items-center justify-between text-xs text-slate-300 pb-3 border-b border-slate-800/80">
              <span className="font-mono font-bold text-brand-300">{ticket.ticketNumber}</span>
              <StatusPill status={ticket.status} type="ticket" size="sm" />
            </div>

            <div className="my-5">
              <div className="text-[11px] font-bold uppercase tracking-widest text-slate-400">
                Your Assigned Parking Bay
              </div>
              <div className="text-5xl font-black font-mono tracking-tight text-white my-1 text-transparent bg-clip-text bg-gradient-to-r from-blue-300 via-white to-blue-200">
                {ticket.slotId}
              </div>
              <div className="flex items-center justify-center gap-4 text-xs font-semibold text-slate-300 mt-2">
                <span>Floor: <strong className="text-white">{ticket.floorId}</strong></span>
                <span>•</span>
                <span>Zone: <strong className="text-white">{ticket.zoneId}</strong></span>
                <span>•</span>
                <span>{ticket.vehicleCategory}</span>
              </div>
            </div>

            {/* PRIMARY BUTTON: Navigate to my slot */}
            <Link
              to={`/navigation?slot=${ticket.slotId}&floor=${ticket.floorId}&ticket=${ticket.token}`}
              className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-500 hover:to-indigo-500 text-white font-bold text-xs shadow-lg shadow-brand-500/30 flex items-center justify-center gap-2 transition-all active:scale-98"
            >
              <Compass className="w-4 h-4 animate-pulse" />
              <span>Navigate to My Parking Slot</span>
            </Link>

            {/* SECONDARY BUTTON: Pay Parking Bill */}
            <button
              onClick={handleOpenPayment}
              className="w-full mt-2 py-3 px-6 rounded-2xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs border border-slate-700 flex items-center justify-center gap-2 transition-all active:scale-98"
            >
              <CreditCard className="w-4 h-4 text-emerald-400" />
              <span>Pay Parking Fee & View Receipt</span>
            </button>
          </div>

          {/* Parking Lifecycle Action Box */}
          {ticket.status === 'ACTIVE_RESERVED' && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-center justify-between gap-3 shadow-xs">
              <div>
                <div className="text-xs font-bold text-amber-900">Vehicle En-Route to Bay</div>
                <div className="text-[11px] text-amber-700">Tap when you have parked your car in {ticket.slotId}</div>
              </div>
              <button
                onClick={handleConfirmParked}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white rounded-xl text-xs font-bold shrink-0 shadow-sm"
              >
                I Have Parked
              </button>
            </div>
          )}

          {ticket.status === 'ACTIVE_PARKED' && (
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-2xl flex items-center justify-between gap-3 shadow-xs">
              <div>
                <div className="text-xs font-bold text-blue-900">Vehicle Safely Parked</div>
                <div className="text-[11px] text-blue-700">Slot overhead sensor has confirmed vehicle presence.</div>
              </div>
              <button
                onClick={handleSimulateExit}
                disabled={exitProcessing}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shrink-0 shadow-sm flex items-center gap-1.5"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>{exitProcessing ? 'Paying...' : 'Pay & Exit'}</span>
              </button>
            </div>
          )}

          {exitSuccessMsg && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-900 text-xs flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
              <span>{exitSuccessMsg}</span>
            </div>
          )}

          {/* Session Summary Card */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3 text-xs">
            <h3 className="font-bold text-slate-900 text-sm">Parking Session Details</h3>

            <div className="space-y-2 divide-y divide-slate-100 text-slate-600">
              <div className="flex justify-between items-center pt-1.5">
                <span>Vehicle Registration:</span>
                <span className="font-mono font-bold text-slate-800">
                  {ticket.registrationNumber || 'Standard'}
                </span>
              </div>

              <div className="flex justify-between items-center pt-1.5">
                <span>Entry Timestamp:</span>
                <span className="font-medium text-slate-800">
                  {new Date(ticket.entryTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>

              <div className="flex justify-between items-center pt-1.5">
                <span>Elapsed Duration:</span>
                <span className="font-mono font-bold text-brand-600">
                  {liveDuration} minutes
                </span>
              </div>

              <div className="flex justify-between items-center pt-1.5">
                <span>Current Fee:</span>
                <span className="font-bold text-base text-slate-900">
                  ${currentFee?.calculatedFee.toFixed(2)}
                  {currentFee?.isGracePeriod && (
                    <span className="text-[10px] text-emerald-600 font-semibold ml-1.5">
                      (Grace Period Free)
                    </span>
                  )}
                </span>
              </div>

              {assignedSlot && (
                <div className="flex justify-between items-center pt-1.5">
                  <span>Slot Dimensions:</span>
                  <span className="font-mono text-slate-800">
                    {assignedSlot.dimensions.length}m L × {assignedSlot.dimensions.width}m W
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Secondary Action Options */}
          <div className="space-y-2">
            <Link
              to="/navigation"
              className="w-full p-3.5 bg-white hover:bg-slate-50 rounded-2xl border border-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-between transition-colors shadow-xs"
            >
              <div className="flex items-center gap-2.5">
                <MapPin className="w-4 h-4 text-brand-600" />
                <span>View Full Floor Plan</span>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400" />
            </Link>

            <button
              onClick={() => alert(`Calling ${settings.mallName || 'Hospital'} Parking Control Desk at ${settings.contactPhone}`)}
              className="w-full p-3.5 bg-white hover:bg-slate-50 rounded-2xl border border-slate-200 text-slate-800 text-xs font-semibold flex items-center justify-between transition-colors shadow-xs"
            >
              <div className="flex items-center gap-2.5">
                <PhoneCall className="w-4 h-4 text-emerald-600" />
                <span>Contact Parking Assistance Desk</span>
              </div>
              <span className="text-[11px] text-slate-400 font-mono">{settings.contactPhone}</span>
            </button>
          </div>

          {/* QR Payment Modal */}
          {payModalOpen && invoice && (
            <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4 z-50">
              <div className="bg-white w-full max-w-sm rounded-3xl p-6 border border-slate-200 shadow-2xl space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2 text-indigo-600">
                    <Receipt className="w-5 h-5" />
                    <h3 className="font-bold text-slate-900 text-base">Parking Tax Invoice</h3>
                  </div>
                  <button
                    onClick={() => setPayModalOpen(false)}
                    className="text-slate-400 hover:text-slate-600 text-lg font-bold"
                  >
                    ×
                  </button>
                </div>

                <div className="space-y-3 text-xs">
                  <div className="p-3 bg-slate-50 rounded-xl space-y-1 text-slate-600">
                    <div className="flex justify-between">
                      <span>Invoice Number:</span>
                      <strong className="text-slate-900 font-mono">{invoice.invoiceNumber}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Total Duration:</span>
                      <strong className="text-slate-900 font-mono">{invoice.totalDurationMinutes} mins</strong>
                    </div>
                  </div>

                  {/* Line Items */}
                  <div className="space-y-1.5 border-t border-b border-slate-100 py-2.5">
                    {invoice.itemizedBreakdown.map((item, i) => (
                      <div key={i} className="flex justify-between text-[11px] text-slate-600">
                        <span>{item.description}</span>
                        <span className="font-mono font-bold text-slate-800">
                          {invoice.currency} {item.subtotal.toFixed(2)}
                        </span>
                      </div>
                    ))}
                    <div className="flex justify-between pt-1 font-bold text-sm text-slate-900">
                      <span>Total Due:</span>
                      <span className="font-mono text-indigo-600">
                        {invoice.currency} {invoice.totalAmount.toFixed(2)}
                      </span>
                    </div>
                  </div>

                  {/* Payment Method Selector */}
                  {!paidSuccess ? (
                    <div className="space-y-2">
                      <span className="font-semibold text-slate-700 block">Select Payment Method:</span>
                      <div className="grid grid-cols-3 gap-2">
                        {(['UPI', 'CARD', 'CASH'] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setSelectedPayMethod(m)}
                            className={`p-2 rounded-xl text-xs font-bold text-center border transition-all ${
                              selectedPayMethod === m
                                ? 'bg-indigo-50 border-indigo-500 text-indigo-700 shadow-xs'
                                : 'bg-slate-50 border-slate-200 text-slate-600'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>

                      <button
                        onClick={handleExecutePayment}
                        disabled={isProcessingPayment}
                        className="w-full mt-3 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-600/30 flex items-center justify-center gap-2 transition-all"
                      >
                        <CreditCard className="w-4 h-4" />
                        <span>{isProcessingPayment ? 'Processing Gateway...' : `Pay ${invoice.currency} ${invoice.totalAmount.toFixed(2)}`}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-center space-y-2">
                      <div className="w-10 h-10 rounded-full bg-emerald-600 text-white flex items-center justify-center mx-auto">
                        <Check className="w-5 h-5" />
                      </div>
                      <div className="font-bold text-emerald-900 text-sm">Payment Verified Successfully!</div>
                      <p className="text-[11px] text-emerald-700">
                        SALIDA gate barrier will automatically open when you approach.
                      </p>

                      <button
                        onClick={handleDownloadReceipt}
                        className="mt-2 w-full py-2.5 rounded-xl bg-white border border-emerald-300 text-emerald-800 font-bold text-xs shadow-xs flex items-center justify-center gap-1.5 hover:bg-emerald-50 transition-all"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download Tax Invoice</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

        </div>
      )}

    </div>
  )
}
