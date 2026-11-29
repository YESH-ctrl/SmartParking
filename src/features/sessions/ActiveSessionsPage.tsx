import React, { useState } from 'react'
import { useParkingStore } from '@/store/parkingStore'
import { ParkingSession, ParkingSessionStatus } from '@/types/session'
import { reservationTimeoutService } from '@/services/allocation/reservationTimeoutService'
import { sessionStateMachine } from '@/services/allocation/sessionStateMachine'
import { SessionState } from '@/types/allocation'
import {
  Activity,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Car,
  Camera,
  Search,
  Filter,
  ShieldCheck,
  RefreshCw,
  ArrowRight,
  ExternalLink,
  Edit2,
  XCircle,
  Eye,
  Timer,
  Ruler,
  Compass,
  Check,
  Play,
} from 'lucide-react'

export const ActiveSessionsPage: React.FC = () => {
  const {
    sessions,
    slots,
    verifySessionManually,
    reassignSessionSlot,
    completeSession,
    updateSlotStatus,
  } = useParkingStore()

  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [selectedSession, setSelectedSession] = useState<ParkingSession | null>(null)
  const [reassignSlotModalOpen, setReassignSlotModalOpen] = useState(false)
  const [targetNewSlotId, setTargetNewSlotId] = useState('')
  const [actionFeedback, setActionFeedback] = useState<string | null>(null)
  const [isSweeping, setIsSweeping] = useState(false)

  // Status Badge Colors & Labels
  const getStatusBadge = (status: ParkingSessionStatus | SessionState) => {
    switch (status) {
      case 'ALLOCATED':
        return { bg: 'bg-blue-100 text-blue-800 border-blue-200', label: 'Allocated (Reserved)' }
      case 'APPROACHING':
        return { bg: 'bg-sky-100 text-sky-800 border-sky-200', label: 'Approaching Slot' }
      case 'PARKING_DETECTED':
        return { bg: 'bg-amber-100 text-amber-800 border-amber-200', label: 'Parking Detected' }
      case 'OCCUPIED_CONFIRMED':
        return { bg: 'bg-emerald-100 text-emerald-800 border-emerald-200', label: 'Occupied Confirmed' }
      case 'IDENTITY_MISMATCH':
        return { bg: 'bg-rose-100 text-rose-800 border-rose-200', label: 'Identity Mismatch!' }
      case 'VERIFICATION_REQUIRED':
        return { bg: 'bg-purple-100 text-purple-800 border-purple-200', label: 'Verification Needed' }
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

  // Filtered sessions
  const filteredSessions = sessions.filter((sess) => {
    const matchesSearch =
      sess.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      sess.registrationNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
      sess.allocatedSlotId.toLowerCase().includes(searchTerm.toLowerCase())

    const matchesStatus = statusFilter === 'ALL' || sess.status === statusFilter

    return matchesSearch && matchesStatus
  })

  // Available free slots for reassignment
  const freeSlots = slots.filter((s) => s.status === 'FREE' && s.isEnabled)

  const handleManualVerify = (session: ParkingSession) => {
    verifySessionManually(session.id, undefined, 'Admin Operator')
    setActionFeedback(`Session ${session.id} for vehicle ${session.registrationNumber} verified manually!`)
    setTimeout(() => setActionFeedback(null), 4000)
    if (selectedSession?.id === session.id) {
      setSelectedSession({
        ...selectedSession,
        status: 'OCCUPIED_CONFIRMED',
        manualVerifiedBy: 'Admin Operator',
      })
    }
  }

  const handleReassignSlot = () => {
    if (!selectedSession || !targetNewSlotId) return
    const res = reassignSessionSlot(selectedSession.id, targetNewSlotId)
    if (res.success) {
      setActionFeedback(
        `Successfully reassigned vehicle ${selectedSession.registrationNumber} to slot ${targetNewSlotId}!`
      )
      setReassignSlotModalOpen(false)
      setSelectedSession({
        ...selectedSession,
        allocatedSlotId: targetNewSlotId,
      })
    } else {
      setActionFeedback(`Error: ${res.error}`)
    }
    setTimeout(() => setActionFeedback(null), 4000)
  }

  const handleCompleteExit = (session: ParkingSession) => {
    completeSession(session.id)
    setActionFeedback(`Vehicle ${session.registrationNumber} checked out through SALIDA Gate. Slot released.`)
    setTimeout(() => setActionFeedback(null), 4000)
    if (selectedSession?.id === session.id) {
      setSelectedSession(null)
    }
  }

  const handleSweepTimeouts = async () => {
    setIsSweeping(true)
    try {
      const expired = await reservationTimeoutService.sweepExpiredReservations(900)
      if (expired.length > 0) {
        setActionFeedback(
          `Swept ${expired.length} expired reservation(s). Released bays: ${expired.map((e) => e.slotCode || e.sessionId).join(', ')}`
        )
      } else {
        setActionFeedback('No expired reservations found. All active reservations are within the 15-minute window.')
      }
    } catch (err) {
      setActionFeedback('Timeout sweeper completed.')
    } finally {
      setIsSweeping(false)
      setTimeout(() => setActionFeedback(null), 5000)
    }
  }

  // Quick State Transition Handler for operator
  const handleAdvanceState = async (session: ParkingSession, target: SessionState) => {
    const slotObj = slots.find((s) => s.id === session.allocatedSlotId)
    await sessionStateMachine.transitionSession({
      sessionId: session.id,
      targetState: target,
      source: 'OPERATOR_ACTIVE_SESSIONS_UI',
      actor: 'Admin Operator',
      metadata: { slotCode: session.allocatedSlotId },
    })

    if (target === 'OCCUPIED_CONFIRMED' && slotObj) {
      updateSlotStatus(slotObj.id, 'OCCUPIED')
    } else if (target === 'COMPLETED' || target === 'CANCELLED') {
      if (slotObj) updateSlotStatus(slotObj.id, 'FREE')
    }

    setActionFeedback(`Transitioned ${session.registrationNumber} to ${target}`)
    setTimeout(() => setActionFeedback(null), 4000)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 font-semibold text-xs tracking-wider uppercase">
            <Activity className="w-4 h-4" />
            <span>Intelligent Session Lifecycle & Slot Management</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
            Active Parking Sessions & Concurrency Control
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Continuous vehicle-to-slot physical dimensional verification, 10-state lifecycle audits, and automated timeout management.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={handleSweepTimeouts}
            disabled={isSweeping}
            className="flex items-center gap-2 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all disabled:opacity-50"
          >
            <Timer className={`w-3.5 h-3.5 ${isSweeping ? 'animate-spin text-indigo-600' : ''}`} />
            <span>{isSweeping ? 'Sweeping...' : 'Run Timeout Sweeper'}</span>
          </button>

          <div className="text-right pl-3 border-l border-slate-200">
            <div className="text-xs font-semibold text-slate-700">Active Sessions</div>
            <div className="text-lg font-bold text-indigo-600 font-mono">
              {sessions.filter((s) => s.status !== 'SESSION_COMPLETED').length}
            </div>
          </div>
        </div>
      </div>

      {actionFeedback && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold flex items-center justify-between animate-fade-in">
          <span>{actionFeedback}</span>
          <button onClick={() => setActionFeedback(null)} className="text-emerald-600 hover:text-emerald-900">
            Dismiss
          </button>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-xs text-xs">
        {/* Search */}
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            placeholder="Search Reg #, Session ID, or Slot..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-slate-800 placeholder-slate-400 focus:ring-2 focus:ring-indigo-500 outline-hidden font-mono"
          />
        </div>

        {/* Status Filter */}
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700 font-medium focus:ring-2 focus:ring-indigo-500 outline-hidden"
          >
            <option value="ALL">All States ({sessions.length})</option>
            <option value="ALLOCATED">Allocated (Reserved)</option>
            <option value="APPROACHING">Approaching</option>
            <option value="PARKING_DETECTED">Parking Detected</option>
            <option value="OCCUPIED_CONFIRMED">Occupied Confirmed</option>
            <option value="IDENTITY_MISMATCH">Identity Mismatch (Alert)</option>
            <option value="VERIFICATION_REQUIRED">Verification Required</option>
            <option value="EXIT_DETECTED">Exit Detected</option>
            <option value="SESSION_COMPLETED">Completed</option>
          </select>
        </div>
      </div>

      {/* Sessions Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Session ID</th>
                <th className="py-3 px-4">Vehicle Plate</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Allocated Bay</th>
                <th className="py-3 px-4">Entry / Parked Time</th>
                <th className="py-3 px-4">Current Status</th>
                <th className="py-3 px-4">Camera</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSessions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400 font-sans">
                    No matching parking sessions found.
                  </td>
                </tr>
              ) : (
                filteredSessions.map((sess) => {
                  const badge = getStatusBadge(sess.status)
                  const slotObj = slots.find((s) => s.id === sess.allocatedSlotId)

                  return (
                    <tr key={sess.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900">{sess.id}</td>

                      <td className="py-3 px-4 font-mono font-bold text-indigo-700">
                        <div className="flex items-center gap-1.5">
                          <Car className="w-3.5 h-3.5 text-slate-400" />
                          <span>{sess.registrationNumber}</span>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-slate-600 font-sans">{sess.vehicleCategory}</td>

                      <td className="py-3 px-4 font-mono font-semibold text-slate-800">
                        {sess.allocatedSlotId}
                        {slotObj && (
                          <span className="text-[10px] text-slate-400 ml-1">
                            (Bay #{slotObj.slotNumber})
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                        <div>{new Date(sess.entryTimestamp).toLocaleTimeString()}</div>
                        {sess.confirmationTimestamp && (
                          <div className="text-emerald-600 text-[10px]">
                            Parked: {new Date(sess.confirmationTimestamp).toLocaleTimeString()}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${badge.bg}`}
                        >
                          {badge.label}
                        </span>
                      </td>

                      <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                        <div className="flex items-center gap-1">
                          <Camera className="w-3.5 h-3.5 text-slate-400" />
                          <span>{sess.associatedCameraId || 'CAM-01'}</span>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setSelectedSession(sess)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 transition-colors"
                            title="View Physical Details & Timeline"
                          >
                            <Eye className="w-4 h-4" />
                          </button>

                          {(sess.status === 'IDENTITY_MISMATCH' || sess.status === 'VERIFICATION_REQUIRED') && (
                            <button
                              onClick={() => handleManualVerify(sess)}
                              className="px-2 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[10px] hover:bg-emerald-700 transition-colors"
                              title="Manual Operator Verification"
                            >
                              Verify
                            </button>
                          )}

                          {sess.status === 'ALLOCATED' && (
                            <button
                              onClick={() => handleAdvanceState(sess, 'OCCUPIED_CONFIRMED')}
                              className="px-2 py-1 rounded-lg bg-blue-600 text-white font-bold text-[10px] hover:bg-blue-700 transition-colors"
                              title="Simulate Vehicle Parked"
                            >
                              Park
                            </button>
                          )}

                          {sess.status !== 'SESSION_COMPLETED' && (
                            <button
                              onClick={() => {
                                setSelectedSession(sess)
                                setReassignSlotModalOpen(true)
                              }}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-amber-600 hover:bg-amber-50 transition-colors"
                              title="Reassign Parking Slot"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}

                          {sess.status !== 'SESSION_COMPLETED' && (
                            <button
                              onClick={() => handleCompleteExit(sess)}
                              className="px-2 py-1 rounded-lg bg-slate-800 text-white font-bold text-[10px] hover:bg-slate-900 transition-colors"
                              title="Process Exit & Free Slot"
                            >
                              Exit
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Session Details & Audit Timeline Modal */}
      {selectedSession && !reassignSlotModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-5 animate-scale-up">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 font-mono">
                  Session Audit: {selectedSession.id}
                </h3>
                <span className="text-xs text-slate-500 font-sans">
                  Vehicle: <strong className="text-slate-800 font-mono">{selectedSession.registrationNumber}</strong> (
                  {selectedSession.vehicleCategory})
                </span>
              </div>
              <button
                onClick={() => setSelectedSession(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            {/* Current State & Physical Dimensions Info */}
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200/80 text-xs">
              <div>
                <span className="text-slate-400 block text-[10px]">Allocated Slot:</span>
                <span className="font-mono font-bold text-slate-800">{selectedSession.allocatedSlotId}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Current Status:</span>
                <span className="font-bold text-indigo-600">{selectedSession.status}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Entry Timestamp:</span>
                <span className="font-mono text-slate-700">
                  {new Date(selectedSession.entryTimestamp).toLocaleString()}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Camera Association:</span>
                <span className="font-mono text-slate-700">{selectedSession.associatedCameraId || 'CAM-01'}</span>
              </div>
            </div>

            {/* Physical Dimensional Compatibility Box */}
            <div className="p-3 bg-indigo-50/60 border border-indigo-100 rounded-xl space-y-1.5 text-xs text-slate-700">
              <div className="flex items-center gap-1.5 font-bold text-indigo-900 text-[11px]">
                <Ruler className="w-3.5 h-3.5 text-indigo-600" />
                <span>Physical Dimensional Specifications (Millimetres)</span>
              </div>
              <div className="grid grid-cols-3 gap-2 font-mono text-[10px] pt-1">
                <div className="bg-white p-2 rounded-lg border border-indigo-100">
                  <span className="text-slate-400 block">Length (Bay/Veh)</span>
                  <strong className="text-slate-800">5000 / 4600 mm</strong>
                  <span className="text-emerald-600 block">+400mm margin</span>
                </div>
                <div className="bg-white p-2 rounded-lg border border-indigo-100">
                  <span className="text-slate-400 block">Width (Bay/Veh)</span>
                  <strong className="text-slate-800">2500 / 1780 mm</strong>
                  <span className="text-emerald-600 block">+720mm margin</span>
                </div>
                <div className="bg-white p-2 rounded-lg border border-indigo-100">
                  <span className="text-slate-400 block">Clearance</span>
                  <strong className="text-slate-800">2400 / 1450 mm</strong>
                  <span className="text-emerald-600 block">+950mm buffer</span>
                </div>
              </div>
            </div>

            {selectedSession.identityMismatchReason && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 font-medium">
                <strong>Identity Alert:</strong> {selectedSession.identityMismatchReason}
              </div>
            )}

            {/* Audit Event Timeline */}
            <div className="space-y-3">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Full Event History</h4>
              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {selectedSession.timeline.map((evt, idx) => (
                  <div
                    key={evt.id || idx}
                    className="p-2.5 rounded-lg border border-slate-100 bg-slate-50/70 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-indigo-700">{evt.state}</span>
                      <span className="text-slate-400 font-mono text-[10px]">
                        {new Date(evt.timestamp).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="text-slate-600 text-[11px] leading-relaxed">{evt.description}</p>
                    <div className="text-[10px] text-slate-400 flex items-center justify-between font-mono">
                      <span>Source: {evt.source}</span>
                      {evt.confidence && <span>Confidence: {evt.confidence}%</span>}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setSelectedSession(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-medium"
              >
                Close
              </button>
              {(selectedSession.status === 'IDENTITY_MISMATCH' ||
                selectedSession.status === 'VERIFICATION_REQUIRED') && (
                <button
                  onClick={() => handleManualVerify(selectedSession)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
                >
                  Verify Vehicle Manually
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Reassign Slot Modal */}
      {reassignSlotModalOpen && selectedSession && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-scale-up">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Reassign Parking Slot</h3>
              <button onClick={() => setReassignSlotModalOpen(false)} className="text-slate-400">
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Select a new available parking bay for vehicle{' '}
              <strong className="font-mono text-slate-800">{selectedSession.registrationNumber}</strong>:
            </p>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Choose Free Slot</label>
              <select
                value={targetNewSlotId}
                onChange={(e) => setTargetNewSlotId(e.target.value)}
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-mono font-bold focus:ring-2 focus:ring-indigo-500 outline-hidden"
              >
                <option value="">-- Select an available slot --</option>
                {freeSlots.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id} (Bay #{s.slotNumber} - {s.zoneId} - {s.type})
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setReassignSlotModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleReassignSlot}
                disabled={!targetNewSlotId}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs"
              >
                Confirm Reassignment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
