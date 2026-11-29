import React from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { LayoutDashboard, Smartphone, Store, Shield } from 'lucide-react'
import { useParkingStore } from '@/store/parkingStore'

export const RoleSwitcher: React.FC = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const activeTicketId = useParkingStore(s => s.activeTicketId)
  const tickets = useParkingStore(s => s.tickets)

  // Find recent ticket token if available for Customer mobile portal
  const recentTicket = tickets.find(t => t.id === activeTicketId) || tickets[0]
  const customerPath = recentTicket ? `/customer/ticket/${recentTicket.token}` : '/customer'

  const portals = [
    {
      id: 'admin',
      label: 'Admin & Operations',
      compactLabel: 'Admin & Ops',
      mobileLabel: 'Admin',
      path: '/',
      icon: LayoutDashboard,
      activeColor: 'bg-indigo-600 text-white shadow-sm ring-1 ring-indigo-500/30',
      badge: 'Core Console',
      isCurrent: (pathname: string) => {
        return !pathname.startsWith('/customer') && !pathname.startsWith('/shopkeeper')
      },
    },
    {
      id: 'customer',
      label: 'Customer Driver Portal',
      compactLabel: 'Driver Portal',
      mobileLabel: 'Driver',
      path: customerPath,
      icon: Smartphone,
      activeColor: 'bg-emerald-600 text-white shadow-sm ring-1 ring-emerald-500/30',
      badge: 'Mobile Web',
      isCurrent: (pathname: string) => pathname.startsWith('/customer'),
    },
    {
      id: 'shopkeeper',
      label: 'Merchant Portal',
      compactLabel: 'Merchant Desk',
      mobileLabel: 'Merchant',
      path: '/shopkeeper',
      icon: Store,
      activeColor: 'bg-amber-600 text-white shadow-sm ring-1 ring-amber-500/30',
      badge: 'Validation Desk',
      isCurrent: (pathname: string) => pathname.startsWith('/shopkeeper'),
    },
  ]

  return (
    <nav
      aria-label="Portal Navigation"
      className="inline-flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200/90 shadow-inner shrink-0"
    >
      <div className="items-center gap-1 px-2.5 text-[10px] font-bold text-slate-400 uppercase tracking-wider hidden xl:flex shrink-0 select-none">
        <Shield className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span>PORTAL:</span>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {portals.map(p => {
          const active = p.isCurrent(location.pathname)
          const Icon = p.icon
          return (
            <button
              key={p.id}
              onClick={() => navigate(p.path)}
              title={p.label}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 select-none ${
                active
                  ? `${p.activeColor} font-bold`
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              {/* Full label on high-res desktop, compact on standard laptop */}
              <span className="whitespace-nowrap shrink-0 hidden 2xl:inline">{p.label}</span>
              <span className="whitespace-nowrap shrink-0 hidden md:inline 2xl:hidden">{p.compactLabel}</span>
              <span className="whitespace-nowrap shrink-0 md:hidden">{p.mobileLabel}</span>

              {/* Pill badge matching screenshot with zero truncation */}
              <span
                className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider whitespace-nowrap shrink-0 hidden xl:inline-block ${
                  active ? 'bg-white/20 text-white' : 'bg-slate-200/90 text-slate-600'
                }`}
              >
                {p.badge}
              </span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
