import React from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { ParkingTicket } from '@/types/ticket'
import { useParkingStore } from '@/store/parkingStore'
import { Printer, MapPin, Calendar, Clock, Car, ShieldCheck, Download, ExternalLink } from 'lucide-react'
import { Link } from 'react-router-dom'

interface PrintableTicketProps {
  ticket: ParkingTicket
  onPrint?: () => void
  showActions?: boolean
}

export const PrintableTicket: React.FC<PrintableTicketProps> = ({
  ticket,
  onPrint,
  showActions = true,
}) => {
  const settings = useParkingStore(s => s.settings)

  // Construct full customer URL or relative
  const customerUrl = `${window.location.origin}/customer/ticket/${ticket.token}`

  const handlePrint = () => {
    if (onPrint) {
      onPrint()
    } else {
      window.print()
    }
  }

  return (
    <div className="flex flex-col items-center w-full">
      {/* Printable Ticket Receipt Card */}
      <div
        id="printable-ticket"
        className="w-full max-w-sm bg-white rounded-2xl border-2 border-dashed border-slate-300 shadow-xl p-4 sm:p-6 text-slate-800 font-sans relative overflow-hidden"
      >
        {/* Top Header */}
        <div className="text-center pb-3 sm:pb-4 border-b border-dashed border-slate-200">
          <div className="flex items-center justify-center gap-1.5 text-brand-600 mb-1 font-bold text-base sm:text-lg tracking-tight">
            <span>{settings.mallName}</span>
          </div>
          <div className="text-[10px] sm:text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
            Intelligent Smart Parking Receipt
          </div>
          <div className="text-xs font-mono font-bold text-slate-900 mt-0.5 sm:mt-1">
            {ticket.ticketNumber}
          </div>
        </div>

        {/* Assigned Parking Highlight Box */}
        <div className="my-3 sm:my-4 p-3 sm:p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-center">
          <div className="text-[9px] sm:text-[10px] font-bold text-slate-500 uppercase tracking-widest">
            Assigned Parking Space
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-brand-600 font-mono tracking-tight my-1">
            {ticket.slotId}
          </div>
          <div className="flex items-center justify-center gap-2 sm:gap-3 text-xs font-semibold text-slate-700">
            <span>Floor: <strong className="text-slate-900">{ticket.floorId}</strong></span>
            <span>•</span>
            <span>Zone: <strong className="text-slate-900">{ticket.zoneId}</strong></span>
          </div>
        </div>

        {/* Vehicle & Entry Metadata */}
        <div className="space-y-1.5 sm:space-y-2 text-xs py-2 border-t border-b border-dashed border-slate-200">
          <div className="flex justify-between items-center">
            <span className="text-slate-500">Category:</span>
            <span className="font-semibold text-slate-800 truncate max-w-[160px]">{ticket.vehicleCategory}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-slate-500">Registration:</span>
            <span className="font-mono font-bold text-slate-900">
              {ticket.registrationNumber || 'NOT SPECIFIED'}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-slate-500">Entry Time:</span>
            <span className="font-medium text-slate-800">
              {new Date(ticket.entryTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} ({new Date(ticket.entryTime).toLocaleDateString()})
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-slate-500">Hourly Rate:</span>
            <span className="font-bold text-slate-900">
              ${ticket.feeAmount.toFixed(2)}/hr
            </span>
          </div>
        </div>

        {/* QR Code Section */}
        <div className="flex flex-col items-center justify-center pt-3 sm:pt-4 pb-2">
          <div className="p-2.5 sm:p-3 bg-white rounded-xl border border-slate-200 shadow-sm">
            <QRCodeSVG
              value={customerUrl}
              size={120}
              level="M"
              includeMargin={false}
            />
          </div>
          <p className="text-[10px] text-center text-slate-500 mt-2 font-medium max-w-[220px]">
            Scan to navigate directly to your slot & pay mobile fee on exit
          </p>
          <div className="text-[9px] font-mono text-slate-400 mt-0.5 truncate max-w-full">
            Token: {ticket.token}
          </div>
        </div>

        {/* Footer info */}
        <div className="text-center text-[10px] text-slate-400 pt-2.5 sm:pt-3 border-t border-slate-100 flex items-center justify-center gap-1">
          <ShieldCheck className="w-3 h-3 text-emerald-600" />
          <span>Keep ticket safe. Grace period: {settings.pricing.gracePeriodMinutes} mins.</span>
        </div>
      </div>

      {/* Action Buttons: Responsive full-width on mobile */}
      {showActions && (
        <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3 mt-3 sm:mt-4 w-full max-w-sm no-print">
          <button
            onClick={handlePrint}
            className="w-full sm:flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shadow-md transition-all active:scale-95"
          >
            <Printer className="w-4 h-4" />
            <span>Print Ticket</span>
          </button>

          <Link
            to={`/customer/ticket/${ticket.token}`}
            className="w-full sm:flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-brand-50 hover:bg-brand-100 text-brand-700 text-xs font-semibold border border-brand-200 transition-all text-center"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Open Customer Portal</span>
          </Link>
        </div>
      )}
    </div>
  )
}
