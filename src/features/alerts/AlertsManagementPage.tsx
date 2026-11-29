import React, { useState, useEffect } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  UserCheck,
  Filter,
  RefreshCw,
  Search,
  Check,
  XCircle,
  FileText,
} from 'lucide-react'
import { OperationalAlert, AlertSeverity, AlertStatus } from '@/types/admin'
import { alertService } from '@/services/admin/alertService'
import { adminAuthService } from '@/services/admin/adminAuthService'
import { eventBus } from '@/services/events/eventBus'

export const AlertsManagementPage: React.FC = () => {
  const [alerts, setAlerts] = useState<OperationalAlert[]>([])
  const [loading, setLoading] = useState<boolean>(true)
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [severityFilter, setSeverityFilter] = useState<string>('ALL')
  const [searchTerm, setSearchTerm] = useState<string>('')
  const [selectedAlert, setSelectedAlert] = useState<OperationalAlert | null>(null)
  const [resolutionNotes, setResolutionNotes] = useState<string>('')

  const currentUser = adminAuthService.getCurrentUser()

  const loadAlerts = async () => {
    setLoading(true)
    try {
      const data = await alertService.getAlerts({
        facilityId: currentUser.facilityId || undefined,
        limit: 100,
      })
      setAlerts(data)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAlerts()
    const unsub = eventBus.subscribe('CAMERA_ALERT', () => {
      loadAlerts()
    })
    return () => unsub()
  }, [])

  const handleAcknowledge = async (alertId: string) => {
    await alertService.acknowledgeAlert(alertId, currentUser.fullName)
    await loadAlerts()
  }

  const handleAssignToMe = async (alertId: string) => {
    await alertService.assignAlert(alertId, currentUser.id, currentUser.fullName)
    await loadAlerts()
  }

  const handleResolve = async (alertId: string) => {
    if (!resolutionNotes.trim()) {
      alert('Please provide resolution notes before marking the alert as resolved.')
      return
    }
    await alertService.resolveAlert(alertId, resolutionNotes, currentUser.fullName)
    setSelectedAlert(null)
    setResolutionNotes('')
    await loadAlerts()
  }

  const handleDismiss = async (alertId: string) => {
    const reason = prompt('Reason for dismissing this alert (e.g. False Positive, Expected Maintenance):')
    if (reason) {
      await alertService.dismissAlert(alertId, reason, currentUser.fullName)
      await loadAlerts()
    }
  }

  const filteredAlerts = alerts.filter((a) => {
    if (statusFilter !== 'ALL' && a.status !== statusFilter) return false
    if (severityFilter !== 'ALL' && a.severity !== severityFilter) return false
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      const match =
        a.title.toLowerCase().includes(term) ||
        a.description.toLowerCase().includes(term) ||
        (a.relatedEntityId && a.relatedEntityId.toLowerCase().includes(term))
      if (!match) return false
    }
    return true
  })

  const getSeverityBadge = (sev: AlertSeverity) => {
    switch (sev) {
      case 'CRITICAL':
        return 'bg-red-100 text-red-800 border-red-300'
      case 'HIGH':
        return 'bg-amber-100 text-amber-800 border-amber-300'
      case 'MEDIUM':
        return 'bg-blue-100 text-blue-800 border-blue-300'
      case 'LOW':
        return 'bg-slate-100 text-slate-700 border-slate-300'
    }
  }

  const getStatusBadge = (st: AlertStatus) => {
    switch (st) {
      case 'OPEN':
        return 'bg-rose-50 text-rose-700 border-rose-200'
      case 'ACKNOWLEDGED':
        return 'bg-blue-50 text-blue-700 border-blue-200'
      case 'IN_PROGRESS':
        return 'bg-purple-50 text-purple-700 border-purple-200'
      case 'RESOLVED':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200'
      case 'DISMISSED':
        return 'bg-slate-50 text-slate-500 border-slate-200'
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <ShieldAlert className="w-6 h-6 text-indigo-600" />
            Operational Alerts & Exception Management
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Centralized monitoring of camera outages, bay mismatches, ANPR exceptions, and payment issues.
          </p>
        </div>

        <button
          onClick={loadAlerts}
          className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg text-xs font-medium hover:bg-slate-50 shadow-xs"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-xs text-slate-500 font-medium">Open Alerts</div>
          <div className="text-2xl font-bold text-rose-600 mt-1">
            {alerts.filter((a) => a.status === 'OPEN').length}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-xs text-slate-500 font-medium">In Progress</div>
          <div className="text-2xl font-bold text-purple-600 mt-1">
            {alerts.filter((a) => a.status === 'IN_PROGRESS' || a.status === 'ACKNOWLEDGED').length}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-xs text-slate-500 font-medium">Critical / High</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">
            {alerts.filter((a) => (a.severity === 'CRITICAL' || a.severity === 'HIGH') && a.status !== 'RESOLVED').length}
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-xs text-slate-500 font-medium">Resolved Today</div>
          <div className="text-2xl font-bold text-emerald-600 mt-1">
            {alerts.filter((a) => a.status === 'RESOLVED').length}
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search alerts or entities..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs w-60 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-500">Status:</span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-slate-50 font-medium"
            >
              <option value="ALL">All Statuses</option>
              <option value="OPEN">Open</option>
              <option value="ACKNOWLEDGED">Acknowledged</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="RESOLVED">Resolved</option>
              <option value="DISMISSED">Dismissed</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-500">Severity:</span>
            <select
              value={severityFilter}
              onChange={(e) => setSeverityFilter(e.target.value)}
              className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-slate-50 font-medium"
            >
              <option value="ALL">All Severities</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
          </div>
        </div>

        <div className="text-xs text-slate-400 font-mono">
          Showing {filteredAlerts.length} of {alerts.length} alerts
        </div>
      </div>

      {/* Alerts Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="px-4 py-3">Severity</th>
                <th className="px-4 py-3">Alert Title & Description</th>
                <th className="px-4 py-3">Related Entity</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Assigned Operator</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAlerts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No operational alerts match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredAlerts.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-md font-bold text-[10px] border ${getSeverityBadge(a.severity)}`}>
                        {a.severity}
                      </span>
                    </td>
                    <td className="px-4 py-3 max-w-sm">
                      <div className="font-semibold text-slate-900">{a.title}</div>
                      <div className="text-slate-500 text-[11px] truncate mt-0.5">{a.description}</div>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700">
                      {a.relatedEntityId ? (
                        <span className="bg-slate-100 px-1.5 py-0.5 rounded text-[11px]">
                          {a.relatedEntityType ? `${a.relatedEntityType}: ` : ''}
                          {a.relatedEntityId}
                        </span>
                      ) : (
                        '-'
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                      {new Date(a.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full font-medium text-[10px] border ${getStatusBadge(a.status)}`}>
                        {a.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      {a.assignedOperatorName || <span className="text-slate-400 italic">Unassigned</span>}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        {a.status === 'OPEN' && (
                          <button
                            onClick={() => handleAcknowledge(a.id)}
                            className="px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded hover:bg-blue-100 text-[11px] font-medium"
                          >
                            Acknowledge
                          </button>
                        )}

                        {a.status !== 'RESOLVED' && a.status !== 'DISMISSED' && (
                          <>
                            <button
                              onClick={() => handleAssignToMe(a.id)}
                              className="px-2 py-1 bg-purple-50 text-purple-700 border border-purple-200 rounded hover:bg-purple-100 text-[11px] font-medium"
                            >
                              Assign Me
                            </button>
                            <button
                              onClick={() => setSelectedAlert(a)}
                              className="px-2 py-1 bg-emerald-600 text-white rounded hover:bg-emerald-700 text-[11px] font-medium"
                            >
                              Resolve
                            </button>
                            <button
                              onClick={() => handleDismiss(a.id)}
                              className="px-2 py-1 bg-slate-100 text-slate-600 rounded hover:bg-slate-200 text-[11px]"
                            >
                              Dismiss
                            </button>
                          </>
                        )}

                        {a.status === 'RESOLVED' && (
                          <span className="text-emerald-600 font-medium flex items-center gap-1 text-[11px]">
                            <Check className="w-3.5 h-3.5" /> Resolved
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Resolution Dialog */}
      {selectedAlert && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                Resolve Operational Alert
              </h3>
              <button onClick={() => setSelectedAlert(null)} className="text-slate-400 hover:text-slate-600">
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 text-xs">
              <div className="font-semibold text-slate-900">{selectedAlert.title}</div>
              <div className="text-slate-600 mt-1">{selectedAlert.description}</div>
              {selectedAlert.relatedEntityId && (
                <div className="mt-2 text-slate-500 font-mono">
                  Entity: {selectedAlert.relatedEntityType} #{selectedAlert.relatedEntityId}
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Resolution Notes (Required for Audit Log)
              </label>
              <textarea
                rows={3}
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                placeholder="Describe corrective actions taken (e.g. Camera restarted, bay cleaned and re-enabled, plate verified manually)..."
                className="w-full text-xs border border-slate-200 rounded-lg p-2.5 focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setSelectedAlert(null)}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={() => handleResolve(selectedAlert.id)}
                className="px-4 py-1.5 text-xs font-medium bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-xs"
              >
                Confirm Resolution
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

