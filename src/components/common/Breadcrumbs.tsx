import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronRight, Home } from 'lucide-react'

export const Breadcrumbs: React.FC = () => {
  const location = useLocation()
  const pathnames = location.pathname.split('/').filter(x => x)

  const routeNameMap: Record<string, string> = {
    'monitoring': 'Live Floor Monitoring',
    'parking-management': 'Parking Lot Management',
    'vehicle-management': 'Vehicle Classification',
    'navigation': 'Indoor Navigation',
    'analytics': 'Analytics & Reports',
    'devices': 'IoT Device Management',
    'settings': 'System Settings',
    'simulation': 'Simulation Console',
    'kiosk': 'Entry Kiosk',
    'customer': 'Customer Portal',
    'ticket': 'Ticket Details',
  }

  return (
    <nav className="flex items-center text-xs text-slate-500 font-medium py-2 px-1">
      <Link to="/" className="flex items-center gap-1.5 hover:text-brand-600 transition-colors">
        <Home className="w-3.5 h-3.5" />
        <span>Dashboard</span>
      </Link>
      {pathnames.map((name, index) => {
        const routeTo = `/${pathnames.slice(0, index + 1).join('/')}`
        const isLast = index === pathnames.length - 1
        const displayName = routeNameMap[name] || name

        return (
          <React.Fragment key={name}>
            <ChevronRight className="w-3.5 h-3.5 mx-1 text-slate-400 shrink-0" />
            {isLast ? (
              <span className="text-slate-900 font-semibold truncate max-w-[200px]">
                {displayName}
              </span>
            ) : (
              <Link to={routeTo} className="hover:text-brand-600 transition-colors">
                {displayName}
              </Link>
            )}
          </React.Fragment>
        )
      })}
    </nav>
  )
}
