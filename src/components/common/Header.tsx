import React, { useState, useEffect } from 'react'
import {
  Bell,
  Clock,
  Building2,
  AlertTriangle,
  CheckCircle2,
  Car,
  RotateCcw,
  Sparkles,
} from 'lucide-react'
import { useParkingStore } from '@/store/parkingStore'
import { eventBus, ParkingEvent } from '@/services/events/eventBus'
import { RoleSwitcher } from './RoleSwitcher'

export const Header: React.FC = () => {
  const settings = useParkingStore(s => s.settings)
  const resetEnvironment = useParkingStore(s => s.resetEnvironment)
  const [time, setTime] = useState<string>('')
  const [shortTime, setShortTime] = useState<string>('')
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [events, setEvents] = useState<ParkingEvent[]>([])
  const [unreadCount, setUnreadCount] = useState(0)

  useEffect(() => {
    // Update live clock with clean single-line format
    const updateTime = () => {
      const now = new Date()
      const datePart = now.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      })
      const timePart = now.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      })
      setTime(`${datePart} • ${timePart}`)
      setShortTime(timePart)
    }
    updateTime()
    const timer = setInterval(updateTime, 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    // Subscribe to all eventBus events for live notification center
    const unsubscribe = eventBus.subscribe('*', (event) => {
      setEvents(prev => [event, ...prev.slice(0, 19)])
      setUnreadCount(c => c + 1)
    })
    return () => unsubscribe()
  }, [])

  const handleOpenNotifications = () => {
    setNotificationsOpen(!notificationsOpen)
    if (!notificationsOpen) {
      setUnreadCount(0)
    }
  }

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-xs">
      <div className="max-w-[1720px] w-full mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-3 sm:gap-4">

          {/* Left: Mall Identity & Logo */}
          <div className="flex items-center gap-3 shrink-0">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-tr from-indigo-700 via-indigo-600 to-indigo-500 flex items-center justify-center text-white shadow-md shadow-indigo-500/20 shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="hidden sm:block shrink-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-slate-900 text-sm sm:text-base tracking-tight whitespace-nowrap shrink-0">
                  {settings.mallName || 'Apex Hospital & Healthcare Center'}
                </span>
                <span className="text-[10px] font-semibold bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-full border border-indigo-200 whitespace-nowrap shrink-0 select-none">
                  ParkIQ v2.4
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-medium whitespace-nowrap hidden xl:block select-none">
                Intelligent Smart Parking Management
              </p>
            </div>
          </div>

          {/* Center: Global Portal Switcher */}
          <div className="hidden md:flex items-center justify-center shrink-0">
            <RoleSwitcher />
          </div>

          {/* Right: Operational Tools & Profile */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">

            {/* Live Monospace Clock - Never wraps, responsive on large screens */}
            <div className="hidden lg:inline-flex items-center gap-1.5 text-xs text-slate-700 bg-slate-50/90 px-3 py-1.5 rounded-lg border border-slate-200/90 whitespace-nowrap shrink-0 min-w-max select-none shadow-xs">
              <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="font-mono text-[11px] font-semibold tracking-tight tabular-nums whitespace-nowrap shrink-0 hidden xl:inline">
                {time}
              </span>
              <span className="font-mono text-[11px] font-semibold tracking-tight tabular-nums whitespace-nowrap shrink-0 xl:hidden">
                {shortTime}
              </span>
            </div>

            {/* System Status Indicator */}
            <div className="hidden sm:inline-flex items-center gap-1.5 text-xs bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-1.5 rounded-lg whitespace-nowrap shrink-0 select-none">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span className="font-semibold text-[11px] whitespace-nowrap">System Live</span>
            </div>

            {/* Quick Reset State Button */}
            <button
              onClick={() => {
                if (window.confirm('Reset all parking slots and tickets to initial demo state?')) {
                  resetEnvironment()
                }
              }}
              title="Reset mock environment state"
              className="p-2 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg border border-transparent hover:border-slate-200 transition-colors shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            {/* Notification Center */}
            <div className="relative shrink-0">
              <button
                onClick={handleOpenNotifications}
                className="relative p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors"
                title="Activity Feed & Alerts"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-rose-500 text-white text-[10px] font-bold h-4 w-4 rounded-full flex items-center justify-center animate-pulse">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {/* Notification Dropdown Panel */}
              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white rounded-xl shadow-xl border border-slate-200 py-2 z-50 animate-in fade-in slide-in-from-top-2">
                  <div className="px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-xs text-slate-900">Live Activity Feed</span>
                      <span className="bg-indigo-50 text-indigo-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
                        Real-Time
                      </span>
                    </div>
                    <button
                      onClick={() => setEvents([])}
                      className="text-[11px] text-slate-400 hover:text-slate-700"
                    >
                      Clear
                    </button>
                  </div>

                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                    {events.length === 0 ? (
                      <div className="py-8 text-center text-slate-400 text-xs">
                        No recent activity events yet.
                      </div>
                    ) : (
                      events.map(evt => (
                        <div key={evt.id} className="p-3 hover:bg-slate-50 transition-colors">
                          <div className="flex items-start gap-2.5">
                            <div className="mt-0.5 p-1 rounded-md bg-slate-100 text-slate-600 shrink-0">
                              {evt.type.includes('OCCUPIED') ? (
                                <Car className="w-3.5 h-3.5 text-rose-500" />
                              ) : evt.type.includes('RELEASED') ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                              ) : evt.type.includes('DEVICE') ? (
                                <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                              ) : (
                                <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between">
                                <span className="font-semibold text-xs text-slate-800 truncate">
                                  {evt.type.replace(/_/g, ' ')}
                                </span>
                                <span className="text-[10px] text-slate-400 font-mono shrink-0 ml-2">
                                  {new Date(evt.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 truncate mt-0.5">
                                {evt.payload?.slotId ? `Slot: ${evt.payload.slotId} ` : ''}
                                {evt.payload?.regNumber ? `• Reg: ${evt.payload.regNumber} ` : ''}
                                {evt.payload?.category ? `• ${evt.payload.category} ` : ''}
                                {evt.payload?.fee !== undefined ? `• Fee: ₹${evt.payload.fee.toFixed(2)}` : ''}
                              </p>
                              <span className="text-[9px] text-slate-400 font-medium">Source: {evt.source}</span>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Admin Profile */}
            <div className="flex items-center gap-2 pl-2 border-l border-slate-200 shrink-0">
              <div className="w-8 h-8 rounded-full bg-slate-800 text-white flex items-center justify-center font-bold text-xs ring-2 ring-slate-100 shrink-0 shadow-xs">
                AD
              </div>
              <div className="hidden xl:block text-left shrink-0 select-none">
                <div className="text-xs font-semibold text-slate-800 whitespace-nowrap">Chief Operator</div>
                <div className="text-[10px] text-slate-400 whitespace-nowrap">Admin Level 1</div>
              </div>
            </div>

          </div>
        </div>

        {/* Mobile View Role Switcher */}
        <div className="md:hidden pb-3 pt-1">
          <RoleSwitcher />
        </div>
      </div>
    </header>
  )
}
