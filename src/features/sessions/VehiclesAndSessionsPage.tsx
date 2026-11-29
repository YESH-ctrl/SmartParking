import React, { useState } from 'react'
import { useParkingStore } from '@/store/parkingStore'
import { ParkingSession, ParkingSessionStatus } from '@/types/session'
import { SessionState } from '@/types/allocation'
import {
  Car,
  Search,
  Filter,
  Eye,
  CheckCircle2,
  Clock,
  Camera,
  MapPin,
  Compass,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  CreditCard,
  X,
  Sparkles,
  Layers,
  ChevronRight,
  Check,
  Maximize2,
  Zap,
} from 'lucide-react'

// The 11 canonical steps in the parking session lifecycle
const ELEVEN_STEPS = [
  { key: 'IDENTIFIED', label: '1. Vehicle Identified', desc: 'Plate scanned via ANPR' },
  { key: 'ENTRY', label: '2. Entry Event', desc: 'Barrier gate opened' },
  { key: 'DIMENSIONS', label: '3. Dimensions Checked', desc: 'Length/Width/Height validated' },
  { key: 'ALLOCATION_REQ', label: '4. Allocation Requested', desc: 'Engine queried with constraints' },
  { key: 'SLOT_ASSIGNED', label: '5. Slot Assigned', desc: 'Optimal CAD bay reserved' },
  { key: 'ROUTE_GEN', label: '6. Route Generated', desc: 'Dijkstra navigation computed' },
  { key: 'APPROACHING', label: '7. Approaching Bay', desc: 'Vehicle navigating floor lanes' },
  { key: 'PARK_DETECTED', label: '8. Parked Detected', desc: 'Overhead camera detected motion' },
  { key: 'OCCUPANCY_CONFIRMED', label: '9. Occupancy Confirmed', desc: 'Plate matches assigned bay' },
  { key: 'EXIT_DETECTED', label: '10. Exit Detected', desc: 'Approaching SALIDA barrier' },
  { key: 'COMPLETED', label: '11. Session Completed', desc: 'Payment verified & departed' },
]

export const VehiclesAndSessionsPage: React.FC = () => {
  const { sessions, slots, tickets, verifySessionManually, completeSession } = useParkingStore()

  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [selectedSession, setSelectedSession] = useState<ParkingSession | null>(null)

  // Map state to 11-step progress index (1 to 11)
  const getStepProgressIndex = (status: ParkingSessionStatus | SessionState): number => {
    switch (status) {
      case 'CREATED':
        return 2
      case 'ALLOCATED':
        return 5
      case 'APPROACHING':
        return 7
      case 'PARKING_DETECTED':
        return 8
      case 'OCCUPIED_CONFIRMED':
        return 9
      case 'IDENTITY_MISMATCH':
      case 'VERIFICATION_REQUIRED':
        return 8
      case 'EXIT_DETECTED':
        return 10
      case 'SESSION_COMPLETED':
      case 'COMPLETED':
        return 11
      case 'CANCELLED':
        return 1
      default:
        return 5
    }
  }

  // Determine badge styling
  const getStatusBadge = (status: ParkingSessionStatus | SessionState) => {
    switch (status) {
      case 'ALLOCATED':
        return { bg: 'bg-blue-100 text-blue-800 border-blue-200', label: 'Allocated' }
      case 'APPROACHING':
        return { bg: 'bg-sky-100 text-sky-800 border-sky-200', label: 'Approaching' }
      case 'PARKING_DETECTED':
        return { bg: 'bg-amber-100 text-amber-800 border-amber-200', label: 'Parking Detected' }
      case 'OCCUPIED_CONFIRMED':
        return { bg: 'bg-emerald-100 text-emerald-800 border-emerald-200', label: 'Occupied Confirmed' }
      case 'IDENTITY_MISMATCH':
        return { bg: 'bg-rose-100 text-rose-800 border-rose-200', label: 'Mismatch Alert' }
      case 'VERIFICATION_REQUIRED':
        return { bg: 'bg-purple-100 text-purple-800 border-purple-200', label: 'Verification Required' }
      case 'EXIT_DETECTED':
        return { bg: 'bg-orange-100 text-orange-800 border-orange-200', label: 'Exit Detected' }
      case 'SESSION_COMPLETED':
      case 'COMPLETED':
        return { bg: 'bg-slate-100 text-slate-700 border-slate-200', label: 'Completed' }
      case 'CANCELLED':
        return { bg: 'bg-red-100 text-red-700 border-red-200', label: 'Cancelled' }
      default:
        return { bg: 'bg-slate-100 text-slate-700 border-slate-200', label: status }
    }
  }

  // Filter sessions
  const filteredSessions = sessions.filter((sess) => {
    const matchesSearch =
      sess.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      sess.registrationNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      sess.allocatedSlotId.toLowerCase().includes(searchTerm.toLowerCase())

    let matchesStatus = true
    if (statusFilter === 'INSIDE') {
      matchesStatus = sess.status !== 'SESSION_COMPLETED'
    } else if (statusFilter === 'WAITING') {
      matchesStatus = sess.status === 'ALLOCATED'
    } else if (statusFilter === 'ALLOCATED') {
      matchesStatus = sess.status === 'ALLOCATED' || sess.status === 'APPROACHING'
    } else if (statusFilter === 'OCCUPIED') {
      matchesStatus = sess.status === 'OCCUPIED_CONFIRMED' || sess.status === 'PARKING_DETECTED'
    } else if (statusFilter === 'VERIFICATION_REQUIRED') {
      matchesStatus = sess.status === 'VERIFICATION_REQUIRED' || sess.status === 'IDENTITY_MISMATCH'
    } else if (statusFilter === 'COMPLETED') {
      matchesStatus = sess.status === 'SESSION_COMPLETED'
    } else if (statusFilter === 'CANCELLED') {
      matchesStatus = (sess.status as string) === 'CANCELLED'
    }

    return matchesSearch && matchesStatus
  })

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">Operations Ledger</span>
            <span className="bg-slate-100 text-slate-700 text-[10px] font-mono px-2 py-0.5 rounded-full font-bold">
              {sessions.length} Total Sessions
            </span>
          </div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight mt-1">
            Vehicles & Parking Sessions Registry
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Full lifecycle traceability with 11-step event verification and camera surveillance audit
          </p>
        </div>

        {/* Quick Filter Counts */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setStatusFilter('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${statusFilter === 'ALL'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
          >
            All ({sessions.length})
          </button>
          <button
            onClick={() => setStatusFilter('INSIDE')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${statusFilter === 'INSIDE'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
              }`}
          >
            Inside ({sessions.filter(s => s.status !== 'SESSION_COMPLETED').length})
          </button>
          <button
            onClick={() => setStatusFilter('OCCUPIED')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${statusFilter === 'OCCUPIED'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
          >
            Occupied ({sessions.filter(s => s.status === 'OCCUPIED_CONFIRMED' || s.status === 'PARKING_DETECTED').length})
          </button>
          <button
            onClick={() => setStatusFilter('VERIFICATION_REQUIRED')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${statusFilter === 'VERIFICATION_REQUIRED'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'bg-purple-50 text-purple-700 hover:bg-purple-100'
              }`}
          >
            Verification ({sessions.filter(s => s.status === 'VERIFICATION_REQUIRED' || s.status === 'IDENTITY_MISMATCH').length})
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-xs text-xs">
        <div className="relative w-full sm:w-96">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search Registration Plate, Bay Code, or Session ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-indigo-500 outline-hidden font-mono"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <span className="text-slate-500 font-medium">Status Filter:</span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700 font-bold focus:ring-2 focus:ring-indigo-500 outline-hidden"
          >
            <option value="ALL">All Lifecycle Stages</option>
            <option value="INSIDE">Vehicles Inside Facility</option>
            <option value="WAITING">Waiting for Allocation</option>
            <option value="ALLOCATED">Allocated / En-Route</option>
            <option value="OCCUPIED">Occupied (Confirmed)</option>
            <option value="VERIFICATION_REQUIRED">Requiring Verification</option>
            <option value="COMPLETED">Completed</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Registration</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Dimensions (L×W×H)</th>
                <th className="py-3 px-4">Entry Time</th>
                <th className="py-3 px-4">Assigned Slot</th>
                <th className="py-3 px-4">Floor</th>
                <th className="py-3 px-4">Session Status</th>
                <th className="py-3 px-4">Source</th>
                <th className="py-3 px-4">Payment</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSessions.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-slate-400">
                    No matching vehicle sessions found.
                  </td>
                </tr>
              ) : (
                filteredSessions.map((sess) => {
                  const badge = getStatusBadge(sess.status)
                  const slotObj = slots.find((s) => s.id === sess.allocatedSlotId)
                  const ticket = tickets.find((t) => t.id === sess.ticketId || t.registrationNumber === sess.registrationNumber)

                  return (
                    <tr key={sess.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">
                        <div className="flex items-center gap-1.5">
                          <Car className="w-3.5 h-3.5 text-slate-400" />
                          <span>{sess.registrationNumber}</span>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-slate-700 font-semibold">{sess.vehicleCategory}</td>

                      <td className="py-3 px-4 font-mono text-[11px] text-slate-500">
                        4550×1750×1480mm
                      </td>

                      <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                        {new Date(sess.entryTimestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </td>

                      <td className="py-3 px-4 font-mono font-bold text-indigo-700">
                        {sess.allocatedSlotId}
                        {slotObj && (
                          <span className="text-[10px] text-slate-400 ml-1">
                            (Bay #{slotObj.slotNumber})
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 font-bold text-slate-700">Basement 1</td>

                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badge.bg}`}
                        >
                          {badge.label}
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <span className="bg-slate-100 text-slate-700 font-mono text-[10px] font-bold px-2 py-0.5 rounded">
                          ANPR
                        </span>
                      </td>

                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${ticket?.paymentStatus === 'PAID'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                          }`}>
                          {ticket?.paymentStatus === 'PAID' ? 'PAID' : 'PENDING'}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => setSelectedSession(sess)}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 rounded-lg font-bold text-xs transition-colors flex items-center gap-1 ml-auto"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Timeline</span>
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 11-STEP VISUAL EVENT TIMELINE MODAL / DRAWER */}
      {selectedSession && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-y-auto border border-slate-200 shadow-2xl p-6 animate-in fade-in zoom-in-95">

            {/* Header */}
            <div className="flex items-start justify-between border-b border-slate-100 pb-4 mb-6">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                    Session Audit
                  </span>
                  <span className="font-mono text-xs text-slate-400">{selectedSession.id}</span>
                </div>
                <h2 className="text-xl font-black text-slate-900 mt-1">
                  11-Step Event Timeline: {selectedSession.registrationNumber}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Category: {selectedSession.vehicleCategory} | Assigned Bay: {selectedSession.allocatedSlotId}
                </p>
              </div>

              <button
                onClick={() => setSelectedSession(null)}
                className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 11-Step Visual Stepper */}
            <div className="space-y-4 mb-6">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                End-to-End Lifecycle Stepper
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {ELEVEN_STEPS.map((st, idx) => {
                  const stepNumber = idx + 1
                  const currentProgress = getStepProgressIndex(selectedSession.status)
                  const isPassed = stepNumber < currentProgress
                  const isCurrent = stepNumber === currentProgress

                  return (
                    <div
                      key={st.key}
                      className={`p-3 rounded-xl border transition-all ${isCurrent
                          ? 'bg-indigo-50/80 border-indigo-300 ring-2 ring-indigo-500/20 shadow-xs'
                          : isPassed
                            ? 'bg-emerald-50/50 border-emerald-200 text-slate-700'
                            : 'bg-slate-50 border-slate-200 opacity-60'
                        }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-mono font-bold uppercase text-slate-500">
                          Step {stepNumber}/11
                        </span>
                        {isPassed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        ) : isCurrent ? (
                          <span className="flex h-2.5 w-2.5 relative">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-indigo-600" />
                          </span>
                        ) : (
                          <div className="w-3.5 h-3.5 rounded-full border border-slate-300" />
                        )}
                      </div>
                      <div className="text-xs font-bold text-slate-900">{st.label}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{st.desc}</div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Operational Metadata */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs mb-6">
              <div>
                <span className="text-slate-400 text-[10px] uppercase font-bold block">Entry Recorded</span>
                <span className="font-mono font-bold text-slate-800">
                  {new Date(selectedSession.entryTimestamp).toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] uppercase font-bold block">Assigned Camera</span>
                <span className="font-mono font-bold text-indigo-600">
                  {selectedSession.associatedCameraId || 'CAM-01 (Entry ANPR)'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 text-[10px] uppercase font-bold block">Current State</span>
                <span className="font-bold text-slate-900">{selectedSession.status}</span>
              </div>
            </div>

            {/* Operator Quick Actions */}
            <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
              {(selectedSession.status === 'IDENTITY_MISMATCH' || selectedSession.status === 'VERIFICATION_REQUIRED') && (
                <button
                  onClick={() => {
                    verifySessionManually(selectedSession.id)
                    setSelectedSession(null)
                  }}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors"
                >
                  Approve Verification
                </button>
              )}

              <button
                onClick={() => setSelectedSession(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors"
              >
                Close Audit
              </button>
            </div>

          </div>
        </div>
      )}
    </div>
  )
}
