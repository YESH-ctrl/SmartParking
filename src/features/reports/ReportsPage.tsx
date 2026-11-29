import React, { useState, useEffect } from 'react'
import {
  FileSpreadsheet,
  Download,
  Filter,
  Calendar,
  Building,
  RefreshCw,
  FileText,
  CheckCircle2,
} from 'lucide-react'
import { ReportType } from '@/types/admin'
import { reportExportService, GeneratedReport } from '@/services/admin/reportExportService'
import { adminAuthService } from '@/services/admin/adminAuthService'

const REPORT_OPTIONS: { type: ReportType; label: string; desc: string }[] = [
  { type: 'OCCUPANCY', label: 'Slot Inventory & Occupancy', desc: 'Real-time and historic bay utilization status' },
  { type: 'REVENUE', label: 'Financial Revenue & Collections', desc: 'Daily collected amounts, pending fees, and refunds' },
  { type: 'SESSIONS', label: 'Parking Sessions Operational Audit', desc: 'Detailed vehicle duration, states, and tickets' },
  { type: 'DEVICE_HEALTH', label: 'IoT & ANPR Camera Device Health', desc: 'Connection status, heartbeats, and latencies' },
  { type: 'ALERTS', label: 'Operational Incident & Exception Log', desc: 'Resolved and open alerts with audit actions' },
  { type: 'UTILISATION', label: 'Demand & Turnover Utilisation', desc: 'Floor/zone distribution and turnover indices' },
  { type: 'VEHICLE_DISTRIBUTION', label: 'Vehicle Category Distribution', desc: 'Demand share across Sedans, SUVs, and Two-Wheelers' },
  { type: 'TRANSACTIONS', label: 'Payment Gateway Transactions', desc: 'UPI, Card, and Cash reconciliation ledger' },
  { type: 'REFUNDS', label: 'Customer Dispute & Goodwill Refunds', desc: 'Supervisor-authorized partial and full waivers' },
  { type: 'ALLOCATIONS', label: 'Intelligent Allocation Performance', desc: 'Snug-fit scores and algorithm response metrics' },
]

export const ReportsPage: React.FC = () => {
  const [selectedType, setSelectedType] = useState<ReportType>('OCCUPANCY')
  const [report, setReport] = useState<GeneratedReport | null>(null)
  const [loading, setLoading] = useState<boolean>(false)
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null)

  const currentUser = adminAuthService.getCurrentUser()

  const handleGenerate = async (type: ReportType = selectedType) => {
    setLoading(true)
    try {
      const res = await reportExportService.generateReport(type, {
        organizationId: currentUser.organizationId || undefined,
        facilityId: currentUser.facilityId || undefined,
      })
      setReport(res)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    handleGenerate(selectedType)
  }, [selectedType])

  const handleDownloadCsv = () => {
    if (!report) return

    const blob = new Blob([report.csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.setAttribute('download', `ParkIQ_${report.reportType}_Report_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)

    setDownloadNotice(`Exported ${report.rowCount} rows to CSV successfully.`)
    setTimeout(() => setDownloadNotice(null), 4000)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-indigo-600" />
            Enterprise Reports & Data Export Center
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Generate and export scoped compliance, revenue, occupancy, and device health reports in standard CSV format.
          </p>
        </div>

        {report && (
          <button
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-xs"
          >
            <Download className="w-4 h-4" />
            Download CSV Report
          </button>
        )}
      </div>

      {downloadNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          {downloadNotice}
        </div>
      )}

      {/* Report Selection Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {REPORT_OPTIONS.map((opt) => (
          <button
            key={opt.type}
            onClick={() => setSelectedType(opt.type)}
            className={`p-3 rounded-xl border text-left transition-all ${
              selectedType === opt.type
                ? 'bg-indigo-50 border-indigo-300 text-indigo-900 shadow-xs'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <div className="text-xs font-bold truncate">{opt.label}</div>
            <div className="text-[10px] text-slate-500 mt-1 line-clamp-2">{opt.desc}</div>
          </button>
        ))}
      </div>

      {/* Report Preview Table */}
      {report && (
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between border-b border-slate-100 pb-3 gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">{report.title}</h3>
              <div className="text-xs text-slate-500 font-mono mt-0.5">
                Generated By: {report.generatedBy} | Time: {new Date(report.generatedAt).toLocaleString()}
              </div>
            </div>

            <div className="text-xs font-mono text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded border border-indigo-100">
              {report.rowCount} records ready for export
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  {report.headers.map((h, i) => (
                    <th key={i} className="px-4 py-2.5 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                    {row.map((cell, cIdx) => (
                      <td key={cIdx} className="px-4 py-2.5 text-slate-700 font-mono text-[11px] whitespace-nowrap">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

