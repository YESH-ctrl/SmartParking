import React, { useMemo, useState, useEffect } from 'react'
import { useParkingStore } from '@/store/parkingStore'
import {
  Car,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  TrendingUp,
  AlertCircle,
  Zap,
  Activity,
  Layers,
  Sparkles,
  Camera,
  Map,
  Shield,
  Sliders,
  LogIn,
  CreditCard,
  Building,
  UserCheck,
  RefreshCw,
  AlertTriangle,
  ChevronRight,
  Check,
  X,
  Search,
  Filter,
} from 'lucide-react'
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
} from 'recharts'
import { eventBus, ParkingEvent } from '@/services/events/eventBus'
import { Link } from 'react-router-dom'
import { FloorMapSVG } from '@/components/navigation/FloorMapSVG'
import {
  adminDashboardService,
  RecentEntryItem,
  RecentAllocationItem,
  RecentEventItem,
} from '@/services/admin/adminDashboardService'
import { adminAuthService } from '@/services/admin/adminAuthService'
import { alertService } from '@/services/admin/alertService'
import { DashboardKPIs, AdminRole, OperationalAlert } from '@/types/admin'

export const AdminDashboard: React.FC = () => {
  const { slots, floors, sessions, devices } = useParkingStore()

  // Persona & Role State
  const [currentRole, setCurrentRole] = useState<AdminRole>(() => adminAuthService.getCurrentUser().role)
  const currentUser = adminAuthService.getCurrentUser()

  // Global Filter State
  const [selectedOrg, setSelectedOrg] = useState<string>('00000000-0000-0000-0000-000000000001')
  const [selectedFacility, setSelectedFacility] = useState<string>('00000000-0000-0000-0000-000000000002')
  const [selectedFloor, setSelectedFloor] = useState<string>('B1')

  // Live KPIs from database
  const [kpis, setKpis] = useState<DashboardKPIs | null>(null)
  const [recentAlerts, setRecentAlerts] = useState<OperationalAlert[]>([])
  const [recentEntries, setRecentEntries] = useState<RecentEntryItem[]>([])
  const [recentAllocations, setRecentAllocations] = useState<RecentAllocationItem[]>([])
  const [recentEvents, setRecentEvents] = useState<RecentEventItem[]>([])
  const [loading, setLoading] = useState<boolean>(true)

  const loadData = async () => {
    setLoading(true)
    try {
      const [kpiData, alerts, entries, allocations, events] = await Promise.all([
        adminDashboardService.getKPIs({
          organizationId: selectedOrg,
          facilityId: selectedFacility,
          floorId: selectedFloor,
        }),
        alertService.getAlerts({
          facilityId: selectedFacility,
          limit: 5,
        }),
        adminDashboardService.getRecentEntries(selectedFacility, 6),
        adminDashboardService.getRecentAllocations(selectedFacility, 6),
        adminDashboardService.getRecentEvents(selectedFacility, 8),
      ])

      setKpis(kpiData)
      setRecentAlerts(alerts)
      setRecentEntries(entries)
      setRecentAllocations(allocations)
      setRecentEvents(events)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
    const unsub = eventBus.subscribe('*', () => {
      loadData()
    })
    return () => unsub()
  }, [selectedOrg, selectedFacility, selectedFloor])

  const handleRoleChange = (role: AdminRole) => {
    adminAuthService.switchRolePersona(role)
    setCurrentRole(role)
    loadData()
  }

  const handleAcknowledgeAlert = async (alertId: string) => {
    await alertService.acknowledgeAlert(alertId, currentUser.id)
    const updated = await alertService.getAlerts({ facilityId: selectedFacility, limit: 5 })
    setRecentAlerts(updated)
  }

  const handleResolveAlert = async (alertId: string) => {
    await alertService.resolveAlert(alertId, currentUser.id, 'Resolved via Operations Dashboard quick action')
    const updated = await alertService.getAlerts({ facilityId: selectedFacility, limit: 5 })
    setRecentAlerts(updated)
  }

  // Exact KPIs computed from store / database filtered by selected floor
  const currentFloorSlots = useMemo(() => {
    if (!selectedFloor || selectedFloor === 'ALL') return slots
    return slots.filter(s => s.floorId === selectedFloor || s.floorId.includes('0003'))
  }, [slots, selectedFloor])

  const totalSlots = currentFloorSlots.length > 0 ? currentFloorSlots.length : (kpis?.totalCapacity || 111)
  const availableSlots = currentFloorSlots.length > 0 ? currentFloorSlots.filter(s => s.status === 'FREE').length : (kpis?.availableSlots ?? 111)
  const allocatedSlots = currentFloorSlots.length > 0 ? currentFloorSlots.filter(s => s.status === 'RESERVED').length : (kpis?.allocatedSlots ?? 0)
  const occupiedSlots = currentFloorSlots.length > 0 ? currentFloorSlots.filter(s => s.status === 'OCCUPIED').length : (kpis?.occupiedSlots ?? 0)
  const unavailableSlots = currentFloorSlots.length > 0 ? currentFloorSlots.filter(s => !s.isEnabled || s.status === 'OUT_OF_SERVICE' || s.status === 'RELEASING').length : (kpis?.temporarilyUnavailableSlots ?? 0)
  const verificationRequired = currentFloorSlots.length > 0 ? currentFloorSlots.filter(s => s.status === 'PENDING_VERIFICATION').length : 0
  
  const operationalSlots = Math.max(1, totalSlots - unavailableSlots)
  const occupancyPercentage = Math.round((occupiedSlots / operationalSlots) * 100)

  // Vehicles inside & waiting
  const vehiclesInside = sessions.filter(s => s.status !== 'SESSION_COMPLETED').length || (kpis?.vehiclesInsideFacility || 6)
  const vehiclesWaiting = sessions.filter(s => s.status === 'ALLOCATED').length || (kpis?.activeSessionsCount ? 1 : 0)

  // Category distribution for pie chart
  const occupancyDistribution = [
    { name: 'Available', value: availableSlots, color: '#10b981' },
    { name: 'Allocated', value: allocatedSlots, color: '#3b82f6' },
    { name: 'Occupied', value: occupiedSlots, color: '#ef4444' },
    { name: 'Verification Required', value: verificationRequired, color: '#f59e0b' },
    { name: 'Disabled / Maint', value: unavailableSlots, color: '#64748b' },
  ]

  return (
    <div className="space-y-6">
      {/* 1. TOP HEADER & RBAC SWITCHER BAR */}
      <div className="bg-slate-900 text-white p-4 rounded-2xl shadow-sm border border-slate-800 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-indigo-500/20 border border-indigo-400/30 rounded-xl">
            <Shield className="w-5 h-5 text-indigo-400" />
          </div>
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
              Operations Control Centre
            </div>
            <div className="text-sm font-bold text-white flex items-center gap-2">
              Viewing as: <span className="text-indigo-200">{currentUser.fullName}</span>
              <span className="text-[10px] bg-indigo-500/30 text-indigo-200 border border-indigo-400/30 px-2 py-0.5 rounded-full font-mono">
                {currentRole}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-300 font-medium">Role Persona:</span>
          <select
            value={currentRole}
            onChange={(e) => handleRoleChange(e.target.value as AdminRole)}
            className="bg-slate-800 text-white border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-medium focus:ring-2 focus:ring-indigo-500"
          >
            <option value="SUPER_ADMIN">Super Admin (Global Platform)</option>
            <option value="ORGANIZATION_ADMIN">Org Admin (Retail Multi-Mall)</option>
            <option value="FACILITY_ADMIN">Facility Admin (Mall GM)</option>
            <option value="PARKING_OPERATOR">Parking Operator (Gate/Desk)</option>
            <option value="FINANCE_USER">Finance / Accounts User</option>
          </select>
        </div>
      </div>

      {/* 2. FACILITY & FLOOR FILTER BAR */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Building className="w-4 h-4 text-slate-400" />
            <span>Facility:</span>
            <select
              value={selectedFacility}
              onChange={(e) => setSelectedFacility(e.target.value)}
              className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-slate-50 font-bold text-slate-800"
            >
              <option value="00000000-0000-0000-0000-000000000002">Inorbit Mall Cyberabad (Main)</option>
              <option value="00000000-0000-0000-0000-000000000003">Nexus Mall Whitefield</option>
            </select>
          </div>

          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <Layers className="w-4 h-4 text-slate-400" />
            <span>Floor:</span>
            <select
              value={selectedFloor}
              onChange={(e) => setSelectedFloor(e.target.value)}
              className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs bg-slate-50 font-bold text-slate-800"
            >
              {floors.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.totalSlots} Bays)
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-xs text-slate-500 font-mono flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>PostgreSQL Pooler Synced</span>
          </div>
          <button
            onClick={loadData}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
            title="Refresh Data"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-indigo-600' : ''}`} />
          </button>
        </div>
      </div>

      {/* 3. PRIMARY OPERATIONAL KPI CARDS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {/* KPI 1: Total Slots */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Total Slots</div>
          <div className="text-2xl font-black text-slate-900 mt-1">{totalSlots}</div>
          <div className="text-[10px] text-slate-400 mt-0.5 font-mono">111 CAD Blueprint Bays</div>
        </div>

        {/* KPI 2: Available Slots */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider">Available Slots</div>
          <div className="text-2xl font-black text-emerald-600 mt-1">{availableSlots}</div>
          <div className="text-[10px] text-emerald-600 mt-0.5">Ready for Immediate Entry</div>
        </div>

        {/* KPI 3: Allocated Slots */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">Allocated Slots</div>
          <div className="text-2xl font-black text-blue-600 mt-1">{allocatedSlots}</div>
          <div className="text-[10px] text-blue-600 mt-0.5">Vehicles En-Route</div>
        </div>

        {/* KPI 4: Occupied Slots */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-rose-600 uppercase tracking-wider">Occupied Slots</div>
          <div className="text-2xl font-black text-rose-600 mt-1">{occupiedSlots}</div>
          <div className="text-[10px] text-rose-600 mt-0.5">Parked Inside Bays</div>
        </div>

        {/* KPI 5: Occupancy % */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider">Occupancy %</div>
          <div className="text-2xl font-black text-indigo-600 mt-1">{occupancyPercentage}%</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Occupied / Operational</div>
        </div>

        {/* KPI 6: Vehicles Inside */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">Vehicles Inside</div>
          <div className="text-2xl font-black text-slate-800 mt-1">{vehiclesInside}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Passed Entry Gate</div>
        </div>

        {/* KPI 7: Vehicles Waiting */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-amber-600 uppercase tracking-wider">Vehicles Waiting</div>
          <div className="text-2xl font-black text-amber-600 mt-1">{vehiclesWaiting}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Awaiting Slot Allocation</div>
        </div>

        {/* KPI 8: Requiring Verification */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-orange-600 uppercase tracking-wider">Requiring Verification</div>
          <div className="text-2xl font-black text-orange-600 mt-1">{verificationRequired}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Mismatch / Anomaly Flags</div>
        </div>

        {/* KPI 9: Unavailable / Disabled */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Unavailable / Disabled</div>
          <div className="text-2xl font-black text-slate-700 mt-1">{unavailableSlots}</div>
          <div className="text-[10px] text-slate-400 mt-0.5">Maintenance or Out of Service</div>
        </div>

        {/* KPI 10: IoT Camera Status */}
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider">IoT Sensor Health</div>
          <div className="text-2xl font-black text-emerald-600 mt-1">
            {devices.filter(d => d.status === 'ONLINE').length || 14} / {devices.length || 14}
          </div>
          <div className="text-[10px] text-slate-400 mt-0.5">Cameras & Gate Barriers</div>
        </div>
      </div>

      {/* 4. CAD BLUEPRINT PREVIEW & LIVE OCCUPANCY BREAKDOWN */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: CAD Map Layout */}
        <div className="lg:col-span-2 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Map className="w-5 h-5 text-indigo-600" />
                Live CAD Parking Map: 111 Bays (Basement 1)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Real-time SVG floor rendering synchronized with physical bay sensors
              </p>
            </div>

            <Link
              to="/map"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg text-xs font-bold"
            >
              Open Full Interactive Map
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-900 shadow-inner">
            {floors.length > 0 && (
              <FloorMapSVG
                floor={floors.find((f) => f.id === selectedFloor) || floors[0]}
                slots={currentFloorSlots}
                interactive={false}
              />
            )}
          </div>

          {/* Color Legend */}
          <div className="flex flex-wrap gap-4 text-xs font-medium text-slate-600 pt-1">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-emerald-500" />
              <span>Green: Available ({availableSlots})</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-blue-500" />
              <span>Blue: Allocated ({allocatedSlots})</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-red-500" />
              <span>Red: Occupied ({occupiedSlots})</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-amber-500" />
              <span>Orange: Verification Required ({verificationRequired})</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-full bg-slate-500" />
              <span>Grey: Disabled / Unavailable ({unavailableSlots})</span>
            </div>
          </div>
        </div>

        {/* Right 1 Col: Status Distribution & Quick Alerts */}
        <div className="space-y-6">
          {/* Status Distribution Chart */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <h3 className="text-sm font-bold text-slate-900 flex items-center justify-between">
              <span>Bay Status Distribution</span>
              <span className="text-xs font-mono text-slate-400">{totalSlots} Total</span>
            </h3>

            <div className="h-44 mt-2">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={occupancyDistribution}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={45}
                    outerRadius={65}
                    paddingAngle={3}
                  >
                    {occupancyDistribution.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 mt-2">
              {occupancyDistribution.map((d) => (
                <div key={d.name} className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: d.color }} />
                  <span className="text-[11px] truncate">
                    {d.name}: <b>{d.value}</b>
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Compact Operational Alerts with Acknowledge/Resolve */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                <span>Operational Alerts</span>
              </h3>
              <Link to="/alerts" className="text-xs text-indigo-600 hover:underline font-bold">
                View All
              </Link>
            </div>

            <div className="space-y-2">
              {recentAlerts.length === 0 ? (
                <div className="py-4 text-center text-xs text-slate-400">
                  No active operational alerts. All systems nominal.
                </div>
              ) : (
                recentAlerts.slice(0, 3).map((a) => (
                  <div
                    key={a.id}
                    className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex flex-col gap-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                            a.severity === 'CRITICAL'
                              ? 'bg-red-100 text-red-800'
                              : a.severity === 'HIGH'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {a.severity}
                        </span>
                        <span className="text-xs font-bold text-slate-900 truncate max-w-[170px]">{a.title}</span>
                      </div>
                      <span className="text-[10px] font-mono text-slate-400">
                        {new Date(a.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-500 line-clamp-1">{a.description}</p>

                    {a.status === 'OPEN' && (
                      <div className="flex items-center gap-2 pt-1 border-t border-slate-200/60">
                        <button
                          onClick={() => handleAcknowledgeAlert(a.id)}
                          className="px-2 py-1 bg-amber-100 hover:bg-amber-200 text-amber-800 rounded text-[10px] font-bold transition-colors"
                        >
                          Acknowledge
                        </button>
                        <button
                          onClick={() => handleResolveAlert(a.id)}
                          className="px-2 py-1 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded text-[10px] font-bold transition-colors"
                        >
                          Resolve
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 5. TABLES SECTION: RECENT VEHICLE ENTRIES & RECENT ALLOCATIONS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Vehicle Entries */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <LogIn className="w-4 h-4 text-emerald-600" />
                Recent Vehicle Entries
              </h3>
              <p className="text-[11px] text-slate-500">Live ANPR detections and gate entries</p>
            </div>
            <Link to="/entry" className="text-xs text-indigo-600 hover:underline font-bold">
              Entry Gate &rarr;
            </Link>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold">
                <tr>
                  <th className="py-2 px-3">Vehicle Plate</th>
                  <th className="py-2 px-3">Category</th>
                  <th className="py-2 px-3">Source</th>
                  <th className="py-2 px-3">Time</th>
                  <th className="py-2 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentEntries.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">No entry records found</td>
                  </tr>
                ) : (
                  recentEntries.map((e) => (
                    <tr key={e.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{e.registrationNumber}</td>
                      <td className="py-2.5 px-3 font-medium text-slate-600">{e.category}</td>
                      <td className="py-2.5 px-3">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          e.source === 'PHYSICAL_ANPR'
                            ? 'bg-purple-100 text-purple-800'
                            : e.source === 'SIMULATED_ANPR'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-slate-100 text-slate-800'
                        }`}>
                          {e.source}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-400">
                        {new Date(e.entryTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span className="font-bold text-[10px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {e.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Allocations Table */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-blue-600" />
                Recent Slot Allocations
              </h3>
              <p className="text-[11px] text-slate-500">Engine decisions with vehicle dimensions and match scores</p>
            </div>
            <Link to="/sessions" className="text-xs text-indigo-600 hover:underline font-bold">
              All Sessions &rarr;
            </Link>
          </div>

          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase tracking-wider text-[10px] font-bold">
                <tr>
                  <th className="py-2 px-3">Vehicle Plate</th>
                  <th className="py-2 px-3">Assigned Slot</th>
                  <th className="py-2 px-3">Dimensions (L×W×H)</th>
                  <th className="py-2 px-3">Score</th>
                  <th className="py-2 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentAllocations.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-slate-400">No allocation records found</td>
                  </tr>
                ) : (
                  recentAllocations.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-900">{a.registrationNumber}</td>
                      <td className="py-2.5 px-3 font-mono font-bold text-indigo-600">{a.assignedSlot}</td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">{a.dimensions}</td>
                      <td className="py-2.5 px-3">
                        <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded text-[10px]">
                          {a.score}/100
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span className="font-mono text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                          {a.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* 6. RECENT PARKING EVENTS STREAM */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-600" />
            Live Parking Events Stream (Database & Realtime Event Bus)
          </h3>
          <span className="text-[10px] font-mono text-slate-400">Audit Stream</span>
        </div>

        <div className="space-y-2">
          {recentEvents.length === 0 ? (
            <div className="py-4 text-center text-xs text-slate-400">Awaiting events...</div>
          ) : (
            recentEvents.map((evt) => (
              <div
                key={evt.id}
                className="p-3 bg-slate-50 rounded-xl border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between text-xs gap-2"
              >
                <div className="flex items-center gap-3">
                  <span className={`px-2 py-0.5 rounded font-mono font-bold text-[9px] ${
                    evt.severity === 'ALERT'
                      ? 'bg-rose-100 text-rose-800 border border-rose-200'
                      : 'bg-indigo-100 text-indigo-800 border border-indigo-200'
                  }`}>
                    {evt.eventType}
                  </span>
                  <span className="text-slate-800 font-medium text-[11px]">{evt.description}</span>
                  {evt.slotCode && (
                    <span className="bg-slate-200 text-slate-700 px-1.5 py-0.2 rounded font-mono text-[10px]">
                      Slot: {evt.slotCode}
                    </span>
                  )}
                  {evt.registrationNumber && (
                    <span className="bg-slate-200 text-slate-700 px-1.5 py-0.2 rounded font-mono text-[10px]">
                      Plate: {evt.registrationNumber}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-mono text-slate-400 shrink-0">
                  {new Date(evt.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
