import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Smartphone,
  Store,
  Shield,
  ArrowRight,
  Database,
  Building2,
  CheckCircle2,
  AlertTriangle,
  Lock,
} from 'lucide-react'
import { adminAuthService } from '@/services/admin/adminAuthService'
import { AdminRole } from '@/types/admin'

export const DevelopmentAccessPage: React.FC = () => {
  const navigate = useNavigate()
  const [selectedPortal, setSelectedPortal] = useState<'admin' | 'customer' | 'shopkeeper'>('admin')
  const [selectedRole, setSelectedRole] = useState<AdminRole>('SUPER_ADMIN')

  const portals = [
    {
      id: 'admin',
      name: 'Admin & Operations Portal',
      badge: 'Core Console',
      path: '/',
      icon: LayoutDashboard,
      description: 'Operations overview, 111-bay CAD map, entry management, and simulation centre.',
      color: 'border-indigo-600 bg-indigo-50/50 text-indigo-900',
      activeRing: 'ring-2 ring-indigo-500',
    },
    {
      id: 'customer',
      name: 'Customer Driver Portal',
      badge: 'Mobile Pass',
      path: '/customer',
      icon: Smartphone,
      description: 'Driver mobile ticket pass, live elapsed timer, assigned bay, and navigation.',
      color: 'border-emerald-600 bg-emerald-50/50 text-emerald-900',
      activeRing: 'ring-2 ring-emerald-500',
    },
    {
      id: 'shopkeeper',
      name: 'Shopkeeper Merchant Desk',
      badge: 'Tenant Desk',
      path: '/shopkeeper',
      icon: Store,
      description: 'Retail store discount desk for customer parking validation and credit balance.',
      color: 'border-amber-600 bg-amber-50/50 text-amber-900',
      activeRing: 'ring-2 ring-amber-500',
    },
  ]

  const handleContinue = () => {
    if (selectedPortal === 'admin') {
      adminAuthService.switchRolePersona(selectedRole)
      navigate('/')
    } else if (selectedPortal === 'customer') {
      navigate('/customer')
    } else {
      navigate('/shopkeeper')
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4">
      <div className="max-w-xl w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-6">
        
        {/* Top Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-500/10 text-amber-400 border border-amber-500/20 rounded-full text-xs font-bold font-mono">
            <Lock className="w-3.5 h-3.5" />
            <span>DEVELOPMENT ENVIRONMENT ACCESS</span>
          </div>

          <div className="flex items-center justify-center gap-3 pt-1">
            <div className="h-10 w-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-lg shadow-indigo-600/30">
              <Building2 className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-black text-white tracking-tight">Smart Parking System</h1>
          </div>
          <p className="text-xs text-slate-400 max-w-sm mx-auto">
            Select an operational portal to inspect database connectivity, live CAD maps, or tenant features.
          </p>
        </div>

        {/* Portal Selection Cards */}
        <div className="space-y-3">
          <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
            1. Select Target Portal:
          </div>

          {portals.map((p) => {
            const isSelected = selectedPortal === p.id
            const Icon = p.icon
            return (
              <div
                key={p.id}
                onClick={() => setSelectedPortal(p.id as any)}
                className={`p-4 rounded-2xl border transition-all cursor-pointer flex items-start gap-3.5 ${
                  isSelected
                    ? 'bg-slate-800/90 border-indigo-500 ring-2 ring-indigo-500/40 text-white shadow-lg'
                    : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/50'
                }`}
              >
                <div
                  className={`p-2.5 rounded-xl shrink-0 ${
                    isSelected ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-white">{p.name}</span>
                    <span className="text-[10px] font-mono font-bold bg-slate-800 text-slate-300 border border-slate-700 px-2 py-0.5 rounded-full">
                      {p.badge}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">{p.description}</p>
                </div>
              </div>
            )
          })}
        </div>

        {/* Admin Role Persona (If Admin portal selected) */}
        {selectedPortal === 'admin' && (
          <div className="p-4 bg-slate-950 rounded-2xl border border-slate-800 space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-400">
              Admin Persona & Role Check:
            </label>
            <select
              value={selectedRole}
              onChange={(e) => setSelectedRole(e.target.value as AdminRole)}
              className="w-full bg-slate-900 text-white border border-slate-700 rounded-xl px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-indigo-500"
            >
              <option value="SUPER_ADMIN">1. Super Admin (Full Platform Access)</option>
              <option value="ORGANIZATION_ADMIN">2. Organization Admin (Retail Group)</option>
              <option value="FACILITY_ADMIN">3. Facility Admin (Mall GM)</option>
              <option value="PARKING_OPERATOR">4. Parking Operator (Gate / Kiosk Desk)</option>
              <option value="FINANCE_USER">5. Finance User (Billing & Accounts)</option>
            </select>
          </div>
        )}

        {/* Action Button */}
        <button
          onClick={handleContinue}
          className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-2xl text-xs flex items-center justify-center gap-2 transition-all shadow-lg shadow-indigo-600/30"
        >
          <span>Continue to {portals.find((p) => p.id === selectedPortal)?.name}</span>
          <ArrowRight className="w-4 h-4" />
        </button>

        {/* Database Inspector Direct Link */}
        <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-xs text-slate-500">
          <button
            onClick={() => navigate('/db-inspector')}
            className="text-indigo-400 hover:text-indigo-300 font-bold flex items-center gap-1.5"
          >
            <Database className="w-3.5 h-3.5" />
            <span>Open Database Inspector</span>
          </button>
          <span className="font-mono text-[10px]">PostgreSQL Pooler Synced</span>
        </div>

      </div>
    </div>
  )
}

export default DevelopmentAccessPage

