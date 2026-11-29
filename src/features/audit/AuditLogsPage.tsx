import React, { useState, useEffect } from 'react'
import {
  FileText,
  Shield,
  Search,
  Filter,
  RefreshCw,
  Clock,
  Eye,
  User,
  Activity,
  Layers,
} from 'lucide-react'
import { AdminAuditRecord } from '@/types/admin'
import { adminAuditService } from '@/services/admin/adminAuditService'
import { adminAuthService } from '@/services/admin/adminAuthService'

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AdminAuditRecord[]>([])
  const [loading, setLoading] = useState<boolean>(true)
  const [actionFilter, setActionFilter] = useState<string>('ALL')
  const [searchTerm, setSearchTerm] = useState<string>('')
  const [selectedRecord, setSelectedRecord] = useState<AdminAuditRecord | null>(null)

  const currentUser = adminAuthService.getCurrentUser()

  const loadLogs = async () => {
    setLoading(true)
    try {
      const data = await adminAuditService.getAuditLogs({
        organizationId: currentUser.organizationId || undefined,
        facilityId: currentUser.facilityId || undefined,
        limit: 100,
      })
      setLogs(data)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadLogs()
  }, [])

  const filteredLogs = logs.filter((l) => {
    if (actionFilter !== 'ALL' && l.action !== actionFilter) return false
    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      return (
        l.action.toLowerCase().includes(term) ||
        (l.actorName && l.actorName.toLowerCase().includes(term)) ||
        l.entityType.toLowerCase().includes(term) ||
        l.entityId.toLowerCase().includes(term) ||
        (l.reason && l.reason.toLowerCase().includes(term))
      )
    }
    return true
  })

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Shield className="w-6 h-6 text-indigo-600" />
            Administrative Audit Trail & Security Logs
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Immutable records of all role changes, pricing adjustments, barrier releases, and operator exceptions.
          </p>
        </div>

        <button
          onClick={loadLogs}
          className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg text-xs font-medium hover:bg-slate-50 shadow-xs"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Logs
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap gap-3 items-center justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              placeholder="Search action, actor, entity..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs w-64 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-500">Action:</span>
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-slate-50 font-medium"
            >
              <option value="ALL">All Actions</option>
              <option value="RESOLVE_OPERATIONAL_ALERT">Resolve Alert</option>
              <option value="OPERATOR_MANUAL_VERIFY_OCCUPANCY">Manual Verify</option>
              <option value="OPERATOR_FORCE_EXIT_RELEASE">Force Exit Release</option>
              <option value="INVITE_ADMIN_USER">Invite User</option>
              <option value="UPDATE_USER_ROLE">Update Role</option>
              <option value="PAYMENT_PROCESSED">Payment Processed</option>
              <option value="REFUND_PROCESSED">Refund Issued</option>
            </select>
          </div>
        </div>

        <div className="text-xs text-slate-500 font-mono">
          Showing {filteredLogs.length} audit records
        </div>
      </div>

      {/* Logs Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor / Operator</th>
                <th className="px-4 py-3">Action Type</th>
                <th className="px-4 py-3">Target Entity</th>
                <th className="px-4 py-3">Audit Reason / Justification</th>
                <th className="px-4 py-3">IP Address</th>
                <th className="px-4 py-3 text-right">Payload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No audit records found matching criteria.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap font-mono text-[11px]">
                      {new Date(l.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-900">{l.actorName || 'System Service'}</div>
                      {l.actorUserId && (
                        <div className="text-slate-400 text-[10px] font-mono">{l.actorUserId.slice(0, 8)}...</div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span className="bg-slate-100 text-slate-800 font-mono font-bold px-2 py-0.5 rounded text-[10px] border border-slate-200">
                        {l.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-700">
                      {l.entityType}: <span className="font-bold">{l.entityId.slice(0, 10)}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-600 max-w-xs truncate">
                      {l.reason || <span className="text-slate-400 italic">No note provided</span>}
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-400 text-[11px]">
                      {l.ipAddress || '127.0.0.1'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {(l.previousData || l.newData) && (
                        <button
                          onClick={() => setSelectedRecord(l)}
                          className="px-2 py-1 bg-white border border-slate-200 text-slate-700 rounded hover:bg-slate-50 text-[11px] font-medium inline-flex items-center gap-1 shadow-xs"
                        >
                          <Eye className="w-3 h-3 text-slate-400" /> Inspect
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payload Inspector Modal */}
      {selectedRecord && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-5 h-5 text-indigo-600" />
                Audit Record State Inspection
              </h3>
              <button onClick={() => setSelectedRecord(null)} className="text-slate-400 hover:text-slate-600">
                &times;
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2.5 rounded-lg font-mono">
                <div>
                  <span className="text-slate-400 block text-[10px]">Action</span>
                  <span className="font-bold text-slate-800">{selectedRecord.action}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Actor</span>
                  <span className="font-bold text-slate-800">{selectedRecord.actorName}</span>
                </div>
              </div>

              {selectedRecord.previousData && (
                <div>
                  <div className="font-semibold text-slate-700 mb-1">Previous State:</div>
                  <pre className="p-2.5 bg-slate-900 text-slate-100 rounded-lg text-[11px] overflow-x-auto">
                    {JSON.stringify(selectedRecord.previousData, null, 2)}
                  </pre>
                </div>
              )}

              {selectedRecord.newData && (
                <div>
                  <div className="font-semibold text-slate-700 mb-1">New State:</div>
                  <pre className="p-2.5 bg-slate-900 text-slate-100 rounded-lg text-[11px] overflow-x-auto">
                    {JSON.stringify(selectedRecord.newData, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <button
                onClick={() => setSelectedRecord(null)}
                className="px-4 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

