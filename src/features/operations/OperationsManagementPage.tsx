import React, { useState, useEffect } from 'react'
import {
  Activity,
  Car,
  Clock,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Search,
  Filter,
  Eye,
  CreditCard,
  Compass,
  FileText,
  XCircle,
  ShieldAlert,
  ArrowRight,
  UserCheck,
  Check,
} from 'lucide-react'
import { sessionStateMachine, StoredSession } from '@/services/allocation/sessionStateMachine'
import { adminAuditService } from '@/services/admin/adminAuditService'
import { adminAuthService } from '@/services/admin/adminAuthService'
import { exitValidationService } from '@/services/exit/exitValidationService'
import { billingService } from '@/services/billing/billingService'
import { paymentGatewayService } from '@/services/payments/paymentGatewayService'
import { eventBus } from '@/services/events/eventBus'

export const OperationsManagementPage: React.FC = () => {
  const [sessions, setSessions] = useState<StoredSession[]>([])
  const [loading, setLoading] = useState<boolean>(true)
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [searchTerm, setSearchTerm] = useState<string>('')
  const [selectedSession, setSelectedSession] = useState<StoredSession | null>(null)
  const [actionNotice, setActionNotice] = useState<string | null>(null)

  const currentUser = adminAuthService.getCurrentUser()

  const loadSessions = async () => {
    setLoading(true)
    try {
      const list = await sessionStateMachine.getActiveSessions()
      setSessions(list)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadSessions()
    const unsub = eventBus.subscribe('*', () => {
      loadSessions()
    })
    return () => unsub()
  }, [])

  const handleVerifyManually = async (sessionId: string) => {
    await sessionStateMachine.transitionSession({
      sessionId,
      targetState: 'OCCUPIED_CONFIRMED',
      source: 'OPERATOR_WORKSPACE',
      actor: currentUser.fullName,
    })

    await adminAuditService.recordAudit({
      actorUserId: currentUser.id,
      actorName: currentUser.fullName,
      action: 'OPERATOR_MANUAL_VERIFY_OCCUPANCY',
      entityType: 'SESSION',
      entityId: sessionId,
      reason: 'Physical visual bay confirmation by operator',
    })

    setActionNotice(`Session ${sessionId.slice(0, 8)} manually verified and confirmed.`)
    await loadSessions()
    if (selectedSession?.id === sessionId) {
      setSelectedSession(null)
    }
  }

  const handleForceReleaseSlot = async (sessionId: string) => {
    if (!confirm('Are you sure you want to release this parking bay and complete the session?')) return

    await exitValidationService.completeExitAndReleaseSlot(sessionId, 'OPERATOR_DESK')

    await adminAuditService.recordAudit({
      actorUserId: currentUser.id,
      actorName: currentUser.fullName,
      action: 'OPERATOR_FORCE_EXIT_RELEASE',
      entityType: 'SESSION',
      entityId: sessionId,
      reason: 'Manual exit override by operator at barrier desk',
    })

    setActionNotice(`Slot released and session ${sessionId.slice(0, 8)} marked completed.`)
    await loadSessions()
    setSelectedSession(null)
  }

  const handleCancelSession = async (sessionId: string) => {
    const reason = prompt('Reason for session cancellation (e.g. Vehicle aborted entry, allocation mistake):')
    if (!reason) return

    await sessionStateMachine.transitionSession({
      sessionId,
      targetState: 'CANCELLED',
      source: 'OPERATOR_WORKSPACE',
      actor: currentUser.fullName,
      metadata: { cancellationReason: reason },
    })

    await adminAuditService.recordAudit({
      actorUserId: currentUser.id,
      actorName: currentUser.fullName,
      action: 'CANCEL_PARKING_SESSION',
      entityType: 'SESSION',
      entityId: sessionId,
      reason,
    })

    setActionNotice(`Session ${sessionId.slice(0, 8)} has been cancelled.`)
    await loadSessions()
    setSelectedSession(null)
  }

  const filteredSessions = sessions.filter((s) => {
    if (statusFilter !== 'ALL' && s.currentState !== statusFilter) return false
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const match =
        s.id.toLowerCase().includes(term) ||
        (s.slotCode && s.slotCode.toLowerCase().includes(term)) ||
        (s.metadata?.registrationNumber && s.metadata.registrationNumber.toLowerCase().includes(term))
      if (!match) return false
    }
    return true
  })

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Activity className="w-6 h-6 text-indigo-600" />
            Parking Operations Management
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Real-time session ledger, allocation oversight, manual verification, and barrier release exceptions.
          </p>
        </div>

        <button
          onClick={loadSessions}
          className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg text-xs font-medium hover:bg-slate-50 shadow-xs"
        >
          <RotateCcw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Ledger
        </button>
      </div>

      {actionNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center justify-between">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {actionNotice}
          </span>
          <button onClick={() => setActionNotice(null)} className="text-emerald-600 hover:underline font-medium">
            Dismiss
          </button>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search plate, slot, or session..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs w-64 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-500">State:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-slate-50 font-medium"
            >
              <option value="ALL">All States</option>
              <option value="ALLOCATED">Allocated</option>
              <option value="APPROACHING">Approaching</option>
              <option value="OCCUPIED_CONFIRMED">Occupied Confirmed</option>
              <option value="VERIFICATION_REQUIRED">Verification Required</option>
              <option value="EXIT_DETECTED">Exit Detected</option>
            </select>
          </div>
        </div>

        <div className="text-xs text-slate-500 font-mono">
          {filteredSessions.length} active records in memory
        </div>
      </div>

      {/* Sessions Ledger Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="px-4 py-3">Session Ref</th>
                <th className="px-4 py-3">Vehicle Details</th>
                <th className="px-4 py-3">Target Slot</th>
                <th className="px-4 py-3">Entry Time</th>
                <th className="px-4 py-3">Current Status</th>
                <th className="px-4 py-3">Ticket Token</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredSessions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No active parking sessions matching criteria.
                  </td>
                </tr>
              ) : (
                filteredSessions.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3 font-mono font-bold text-slate-900">
                      {s.id.slice(0, 13)}...
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-indigo-700">
                        {s.metadata?.registrationNumber || 'UNREGISTERED'}
                      </div>
                      <div className="text-slate-400 text-[10px] font-mono">
                        {s.metadata?.categoryId || 'STANDARD'}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono">
                      <span className="bg-slate-100 text-slate-800 font-bold px-2 py-0.5 rounded border border-slate-200">
                        {s.slotCode || 'Unassigned'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                      {new Date(s.entryTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold text-[10px] border ${
                          s.currentState === 'OCCUPIED_CONFIRMED'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : s.currentState === 'VERIFICATION_REQUIRED'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-blue-50 text-blue-700 border-blue-200'
                        }`}
                      >
                        {s.currentState}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-500 text-[11px]">
                      {s.ticketToken ? s.ticketToken.slice(0, 10) + '...' : '-'}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => setSelectedSession(s)}
                          className="px-2.5 py-1 bg-white border border-slate-200 text-slate-700 rounded hover:bg-slate-50 text-[11px] font-medium inline-flex items-center gap-1 shadow-xs"
                        >
                          <Eye className="w-3 h-3 text-slate-400" /> View
                        </button>

                        {s.currentState === 'VERIFICATION_REQUIRED' && (
                          <button
                            onClick={() => handleVerifyManually(s.id)}
                            className="px-2.5 py-1 bg-emerald-600 text-white rounded hover:bg-emerald-700 text-[11px] font-medium shadow-xs"
                          >
                            Verify
                          </button>
                        )}

                        <button
                          onClick={() => handleForceReleaseSlot(s.id)}
                          className="px-2.5 py-1 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded hover:bg-indigo-100 text-[11px] font-medium"
                        >
                          Release Gate
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Session Details Drawer / Modal */}
      {selectedSession && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-xl border border-slate-200 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Car className="w-5 h-5 text-indigo-600" />
                  Parking Session Details
                </h3>
                <div className="text-xs font-mono text-slate-400 mt-0.5">ID: {selectedSession.id}</div>
              </div>
              <button onClick={() => setSelectedSession(null)} className="text-slate-400 hover:text-slate-600">
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Vehicle Registration</span>
                <span className="text-base font-bold text-indigo-700">
                  {selectedSession.metadata?.registrationNumber || 'N/A'}
                </span>
                <span className="block text-slate-500 font-mono mt-0.5">
                  Category: {selectedSession.metadata?.categoryId || 'STANDARD'}
                </span>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Allocated Bay</span>
                <span className="text-base font-bold text-emerald-700">
                  {selectedSession.slotCode || 'Pending'}
                </span>
                <span className="block text-slate-500 font-mono mt-0.5">Floor: Basement 1</span>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Lifecycle State</span>
                <span className="font-bold text-slate-800">{selectedSession.currentState}</span>
                <span className="block text-slate-500 font-mono mt-0.5">
                  Entry: {new Date(selectedSession.entryTime).toLocaleTimeString()}
                </span>
              </div>

              <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
                <span className="text-slate-400 block text-[10px] uppercase font-bold">Ticket Token Reference</span>
                <span className="font-mono text-slate-800 truncate block">
                  {selectedSession.ticketToken || 'N/A'}
                </span>
                <span className="block text-emerald-600 font-semibold mt-0.5">Active QR Token</span>
              </div>
            </div>

            {/* Operator Actions Bar */}
            <div className="border-t border-slate-100 pt-4 flex flex-wrap gap-2 justify-end">
              <button
                onClick={() => handleCancelSession(selectedSession.id)}
                className="px-3 py-1.5 text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-lg hover:bg-rose-100"
              >
                Cancel Session
              </button>

              <button
                onClick={() => handleVerifyManually(selectedSession.id)}
                className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 shadow-xs"
              >
                Mark Occupied Confirmed
              </button>

              <button
                onClick={() => handleForceReleaseSlot(selectedSession.id)}
                className="px-3 py-1.5 text-xs font-medium text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 shadow-xs"
              >
                Authorize Exit Clearance
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

