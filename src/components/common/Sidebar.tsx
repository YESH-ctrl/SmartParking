import React, { useState } from 'react'
import { NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  Map,
  Car,
  LogIn,
  Sliders,
  PlayCircle,
  AlertTriangle,
  FileSpreadsheet,
  Settings,
  Camera,
  Layers,
  BarChart3,
  CreditCard,
  Users,
  Shield,
  ChevronDown,
  ChevronRight,
  Sparkles,
  Database,
} from 'lucide-react'
import { useParkingStore } from '@/store/parkingStore'

export const Sidebar: React.FC = () => {
  const { slots, sessions, devices } = useParkingStore()
  const [showAdvanced, setShowAdvanced] = useState(false)

  const occupiedCount = slots.filter(s => s.status === 'OCCUPIED').length
  const activeSessionsCount = sessions.filter(s => s.status !== 'SESSION_COMPLETED').length
  const onlineDevicesCount = devices.filter(d => d.status === 'ONLINE').length

  // Primary 8 Nav Items for the Operations & Simulation Dashboard
  const primaryNavItems = [
    { name: 'Overview', path: '/', icon: LayoutDashboard },
    { name: 'Live Parking Map', path: '/map', icon: Map, badge: `${occupiedCount}/${slots.length || 111}` },
    { name: 'Algorithm Testing Lab', path: '/algorithm-lab', icon: Sliders, badge: 'Python AI' },
    { name: 'Vehicles & Sessions', path: '/sessions', icon: Car, badge: `${activeSessionsCount}` },
    { name: 'Entry Management', path: '/entry', icon: LogIn, badge: 'ANPR' },
    { name: 'Simulation Centre', path: '/simulation', icon: PlayCircle, badge: 'Scenarios' },
    { name: 'Incidents & Alerts', path: '/alerts', icon: AlertTriangle, badge: 'Live' },
    { name: 'Reports', path: '/reports', icon: FileSpreadsheet },
    { name: 'Settings', path: '/settings', icon: Settings },
  ]

  // Advanced / Enterprise Subsystems
  const advancedNavItems = [
    { name: 'Database Inspector', path: '/db-inspector', icon: Database, badge: 'PostgreSQL' },
    { name: 'Cameras & IoT Edge', path: '/cameras', icon: Camera, badge: `${onlineDevicesCount} Cam` },
    { name: 'Blueprint Management', path: '/blueprint', icon: Layers, badge: 'CAD' },
    { name: 'Advanced Analytics', path: '/analytics', icon: BarChart3 },
    { name: 'Tariffs & Payments', path: '/payments', icon: CreditCard },
    { name: 'User Management (RBAC)', path: '/users', icon: Users },
    { name: 'Security Audit Logs', path: '/audit-logs', icon: Shield },
  ]

  return (
    <aside className="w-64 bg-slate-900 border-r border-slate-800 text-slate-300 flex flex-col shrink-0 min-h-[calc(100vh-4rem)]">
      {/* Navigation List */}
      <div className="p-3 space-y-4 flex-1 overflow-y-auto">
        <div>
          <div className="px-3 mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
            <span>Operations & Simulation</span>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
          </div>
          <nav className="space-y-1">
            {primaryNavItems.map(item => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === '/'}
                  className={({ isActive }) =>
                    `flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                      isActive
                        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
                    }`
                  }
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0 text-slate-400 group-hover:text-white" />
                    <span className="truncate">{item.name}</span>
                  </div>
                  {item.badge && (
                    <span className="text-[10px] bg-slate-800 text-slate-300 border border-slate-700/80 font-mono font-semibold px-2 py-0.5 rounded-md">
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              )
            })}
          </nav>
        </div>

        {/* Collapsible Advanced Systems */}
        <div className="pt-2 border-t border-slate-800">
          <button
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="w-full flex items-center justify-between px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 hover:text-slate-200 transition-colors"
          >
            <span>Platform Systems</span>
            {showAdvanced ? (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            )}
          </button>

          {showAdvanced && (
            <nav className="space-y-1 mt-2">
              {advancedNavItems.map(item => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    className={({ isActive }) =>
                      `flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                        isActive
                          ? 'bg-slate-800 text-indigo-400 font-semibold'
                          : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                      }`
                    }
                  >
                    <div className="flex items-center gap-2 truncate">
                      <Icon className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{item.name}</span>
                    </div>
                    {item.badge && (
                      <span className="text-[9px] bg-slate-800 text-slate-400 px-1.5 py-0.2 rounded font-mono">
                        {item.badge}
                      </span>
                    )}
                  </NavLink>
                )
              })}
            </nav>
          )}
        </div>
      </div>

      {/* System Status Footer */}
      <div className="p-3 border-t border-slate-800 bg-slate-950/60">
        <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800">
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-slate-400 font-medium">B1 Operational</span>
            <span className="font-mono font-bold text-emerald-400">
              {slots.length ? Math.round(((slots.length - occupiedCount) / slots.length) * 100) : 90}% Free
            </span>
          </div>
          <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-emerald-500 h-full rounded-full transition-all duration-300"
              style={{ width: `${slots.length ? ((slots.length - occupiedCount) / slots.length) * 100 : 90}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400">
            <span>Occupied: {occupiedCount}</span>
            <span>Total: {slots.length || 111} bays</span>
          </div>
        </div>
      </div>
    </aside>
  )
}
