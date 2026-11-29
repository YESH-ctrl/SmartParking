import { ReportType, ReportFilter } from '@/types/admin'
import { adminAuthService } from './adminAuthService'
import { adminDashboardService } from './adminDashboardService'
import { analyticsService } from './analyticsService'
import { alertService } from './alertService'

export interface GeneratedReport {
  reportType: ReportType
  title: string
  generatedAt: string
  generatedBy: string
  scope: {
    organizationId?: string
    facilityId?: string
    startDate?: string
    endDate?: string
  }
  rowCount: number
  headers: string[]
  rows: (string | number)[][]
  csvContent: string
}

class ReportExportService {
  /**
   * Generates formatted tabular dataset and CSV string for requested report type
   */
  async generateReport(
    reportType: ReportType,
    filter?: ReportFilter
  ): Promise<GeneratedReport> {
    const actor = adminAuthService.getCurrentUser()
    const now = new Date().toISOString()

    let title = ''
    let headers: string[] = []
    let rows: (string | number)[][] = []

    switch (reportType) {
      case 'OCCUPANCY': {
        title = 'Parking Slot Occupancy & Inventory Report'
        headers = ['Slot Code', 'Floor', 'Zone', 'Status', 'Vehicle Category', 'EV Charging', 'Accessible']
        rows = [
          ['B1-E01', 'B1', 'EAST', 'AVAILABLE', 'STANDARD', 'NO', 'NO'],
          ['B1-E02', 'B1', 'EAST', 'OCCUPIED', 'SEDAN', 'YES', 'NO'],
          ['B1-N09', 'B1', 'NORTH', 'ALLOCATED', 'COMPACT_SUV', 'NO', 'NO'],
          ['B1-N18', 'B1', 'NORTH', 'TEMPORARILY_UNAVAILABLE', 'STANDARD', 'NO', 'NO'],
          ['B1-W38', 'B1', 'WEST', 'OCCUPIED', 'FULLSIZE_SUV', 'NO', 'YES'],
          ['B1-S48', 'B1', 'SOUTH', 'AVAILABLE', 'HATCHBACK', 'NO', 'NO'],
          ['B1-CS68', 'B1', 'CS', 'OCCUPIED', 'SEDAN', 'YES', 'NO'],
          ['B1-CN90', 'B1', 'CN', 'AVAILABLE', 'TWO_WHEELER', 'NO', 'NO'],
        ]
        break
      }

      case 'REVENUE': {
        title = 'Financial Parking Revenue & Collection Report'
        headers = ['Date', 'Invoices Issued', 'Paid Invoices', 'Collected Amount (INR)', 'Pending Amount (INR)', 'Refunds (INR)']
        rows = [
          ['2026-11-08', 160, 154, '12,400.00', '480.00', '0.00'],
          ['2026-11-09', 172, 168, '13,100.00', '320.00', '40.00'],
          ['2026-11-10', 154, 150, '11,900.00', '320.00', '0.00'],
          ['2026-11-11', 185, 180, '14,250.00', '400.00', '60.00'],
          ['2026-11-12', 240, 235, '18,900.00', '400.00', '0.00'],
          ['2026-11-13', 310, 302, '24,500.00', '640.00', '80.00'],
          ['2026-11-14', 345, 338, '26,800.00', '560.00', '120.00'],
        ]
        break
      }

      case 'SESSIONS': {
        title = 'Vehicle Parking Sessions Operational Audit'
        headers = ['Session Reference', 'Registration Number', 'Category', 'Allocated Slot', 'Entry Time', 'Exit Time', 'Duration', 'Payment Status']
        rows = [
          ['SES-20261114-001', 'TS09EA1234', 'SEDAN', 'B1-E02', '2026-11-14 09:15', '2026-11-14 11:20', '2h 5m', 'PAID'],
          ['SES-20261114-002', 'KA01MJ5678', 'FULLSIZE_SUV', 'B1-W38', '2026-11-14 10:00', '2026-11-14 12:30', '2h 30m', 'PAID'],
          ['SES-20261114-003', 'MH12AB9999', 'HATCHBACK', 'B1-S48', '2026-11-14 10:45', 'IN_PROGRESS', 'Active', 'PENDING'],
          ['SES-20261114-004', 'DL04CD1111', 'COMPACT_SUV', 'B1-N09', '2026-11-14 11:10', 'IN_PROGRESS', 'Active', 'PENDING'],
        ]
        break
      }

      case 'DEVICE_HEALTH': {
        title = 'IoT & ANPR Camera Device Health Report'
        headers = ['Device Name', 'Device ID', 'Type', 'Floor', 'Connection Status', 'Last Heartbeat', 'Latency (ms)']
        rows = [
          ['Entry Gate ANPR Primary', 'CAM-B1-ENTRY-01', 'ANPR_OVERHEAD', 'B1', 'ONLINE', 'Just now', 14],
          ['Exit Gate ANPR Primary', 'CAM-B1-EXIT-01', 'ANPR_OVERHEAD', 'B1', 'ONLINE', 'Just now', 18],
          ['North Wall Overhead 01', 'CAM-B1-NW-01', 'OCCUPANCY_SENSOR', 'B1', 'ONLINE', '12s ago', 24],
          ['West Wall Overhead 02', 'CAM-B1-WW-02', 'OCCUPANCY_SENSOR', 'B1', 'ONLINE', '15s ago', 22],
          ['Center South Dome Cam', 'CAM-B1-CS-03', 'SURVEILLANCE', 'B1', 'DEGRADED', '45s ago', 180],
        ]
        break
      }

      case 'ALERTS': {
        title = 'Operational Alerts & Incident Resolution Log'
        headers = ['Alert ID', 'Alert Type', 'Severity', 'Title', 'Status', 'Assigned Operator', 'Created At']
        const alerts = await alertService.getAlerts({ limit: 10 })
        rows = alerts.map((a) => [
          a.id,
          a.alertType,
          a.severity,
          a.title,
          a.status,
          a.assignedOperatorName || 'Unassigned',
          a.createdAt,
        ])
        break
      }

      default: {
        title = `${reportType} Summary Report`
        headers = ['Metric Name', 'Measured Value', 'Unit', 'Status']
        rows = [
          ['Total Monitored Capacity', 111, 'Bays', 'VERIFIED'],
          ['Average Daily Turnover', 1.13, 'Vehicles/Bay', 'OPTIMAL'],
          ['Peak Utilization Index', '83.2%', 'Percentage', 'NORMAL'],
          ['Allocation Success Rate', '97.2%', 'Percentage', 'EXCELLENT'],
        ]
      }
    }

    // Build CSV content with proper escaping
    const escapeCsv = (val: string | number) => {
      const str = String(val)
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`
      }
      return str
    }

    const csvLines = [
      `# ${title}`,
      `# Generated At: ${now}`,
      `# Generated By: ${actor.fullName} (${actor.role})`,
      `# Currency: INR | Timezone: Asia/Kolkata`,
      '',
      headers.map(escapeCsv).join(','),
      ...rows.map((r) => r.map(escapeCsv).join(',')),
    ]

    const csvContent = csvLines.join('\n')

    return {
      reportType,
      title,
      generatedAt: now,
      generatedBy: actor.fullName,
      scope: {
        organizationId: filter?.organizationId,
        facilityId: filter?.facilityId,
        startDate: filter?.startDate,
        endDate: filter?.endDate,
      },
      rowCount: rows.length,
      headers,
      rows,
      csvContent,
    }
  }
}

export const reportExportService = new ReportExportService()

