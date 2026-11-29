import React, { useState } from 'react'
import { useParkingStore } from '@/store/parkingStore'
import { SystemSettings } from '@/types/settings'
import {
  Settings,
  DollarSign,
  ShieldAlert,
  Compass,
  CheckCircle2,
  Save,
  RotateCcw,
  Sliders,
  Building2,
} from 'lucide-react'

export const SystemSettingsPage: React.FC = () => {
  const currentSettings = useParkingStore(s => s.settings)
  const updateSettings = useParkingStore(s => s.updateSettings)

  const [formData, setFormData] = useState<SystemSettings>({ ...currentSettings })
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false)

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    updateSettings(formData)
    setSavedSuccess(true)
    setTimeout(() => setSavedSuccess(false), 2500)
  }

  return (
    <div className="space-y-6 max-w-4xl">
      
      {/* Header */}
      <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-brand-600" />
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">System & Engine Settings</h1>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure dynamic parking fee tariffs, grace periods, and physical dimension safety tolerances.
          </p>
        </div>

        {savedSuccess && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200">
            <CheckCircle2 className="w-4 h-4" />
            <span>Settings Saved!</span>
          </div>
        )}
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        
        {/* Mall Profile */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 font-bold text-slate-900 text-sm">
            <Building2 className="w-4 h-4 text-brand-600" />
            <span>Mall Facility Identification</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="font-bold text-slate-700 block mb-1">Mall Facility Name</label>
              <input
                type="text"
                value={formData.mallName}
                onChange={(e) => setFormData({ ...formData, mallName: e.target.value })}
                className="w-full p-2.5 rounded-xl border border-slate-300 font-medium text-slate-900"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Assistance Hotline</label>
              <input
                type="text"
                value={formData.contactPhone}
                onChange={(e) => setFormData({ ...formData, contactPhone: e.target.value })}
                className="w-full p-2.5 rounded-xl border border-slate-300 font-medium text-slate-900"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Primary Kiosk Station ID</label>
              <input
                type="text"
                value={formData.kioskId}
                onChange={(e) => setFormData({ ...formData, kioskId: e.target.value })}
                className="w-full p-2.5 rounded-xl border border-slate-300 font-medium text-slate-900 font-mono"
              />
            </div>
          </div>
        </div>

        {/* Pricing & Fee Tariffs */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 font-bold text-slate-900 text-sm">
            <DollarSign className="w-4 h-4 text-emerald-600" />
            <span>Pricing & Billing Tariffs</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <label className="font-bold text-slate-700 block mb-1">Base Hourly Rate ($)</label>
              <input
                type="number"
                step="0.5"
                value={formData.pricing.baseHourlyRate}
                onChange={(e) => setFormData({
                  ...formData,
                  pricing: { ...formData.pricing, baseHourlyRate: parseFloat(e.target.value) || 0 }
                })}
                className="w-full p-2.5 rounded-xl border border-slate-300 font-mono text-slate-900"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Grace Period (Minutes)</label>
              <input
                type="number"
                value={formData.pricing.gracePeriodMinutes}
                onChange={(e) => setFormData({
                  ...formData,
                  pricing: { ...formData.pricing, gracePeriodMinutes: parseInt(e.target.value) || 0 }
                })}
                className="w-full p-2.5 rounded-xl border border-slate-300 font-mono text-slate-900"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Max Daily Cap ($)</label>
              <input
                type="number"
                value={formData.pricing.maxDailyCap}
                onChange={(e) => setFormData({
                  ...formData,
                  pricing: { ...formData.pricing, maxDailyCap: parseFloat(e.target.value) || 0 }
                })}
                className="w-full p-2.5 rounded-xl border border-slate-300 font-mono text-slate-900"
              />
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Weekend Surcharge Multiplier</label>
              <input
                type="number"
                step="0.05"
                value={formData.pricing.weekendMultiplier}
                onChange={(e) => setFormData({
                  ...formData,
                  pricing: { ...formData.pricing, weekendMultiplier: parseFloat(e.target.value) || 1 }
                })}
                className="w-full p-2.5 rounded-xl border border-slate-300 font-mono text-slate-900"
              />
            </div>
          </div>
        </div>

        {/* Allocation Engine Rules & Tolerances */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 font-bold text-slate-900 text-sm">
            <Sliders className="w-4 h-4 text-purple-600" />
            <span>Allocation Engine Tolerances & Penalties</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="font-bold text-slate-700 block mb-1">Length Safety Margin (m)</label>
              <input
                type="number"
                step="0.05"
                value={formData.allocation.safetyMarginLength}
                onChange={(e) => setFormData({
                  ...formData,
                  allocation: { ...formData.allocation, safetyMarginLength: parseFloat(e.target.value) || 0 }
                })}
                className="w-full p-2.5 rounded-xl border border-slate-300 font-mono text-slate-900"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">Default: +0.20m buffer</span>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Width Safety Margin (m)</label>
              <input
                type="number"
                step="0.05"
                value={formData.allocation.safetyMarginWidth}
                onChange={(e) => setFormData({
                  ...formData,
                  allocation: { ...formData.allocation, safetyMarginWidth: parseFloat(e.target.value) || 0 }
                })}
                className="w-full p-2.5 rounded-xl border border-slate-300 font-mono text-slate-900"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">Default: +0.15m buffer</span>
            </div>

            <div>
              <label className="font-bold text-slate-700 block mb-1">Height Clearance Margin (m)</label>
              <input
                type="number"
                step="0.05"
                value={formData.allocation.safetyMarginHeight}
                onChange={(e) => setFormData({
                  ...formData,
                  allocation: { ...formData.allocation, safetyMarginHeight: parseFloat(e.target.value) || 0 }
                })}
                className="w-full p-2.5 rounded-xl border border-slate-300 font-mono text-slate-900"
              />
              <span className="text-[10px] text-slate-400 mt-1 block">Ceiling tolerance: +0.10m</span>
            </div>
          </div>
        </div>

        {/* Submit */}
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="submit"
            className="flex items-center gap-2 px-6 py-3 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-bold text-xs shadow-md transition-all active:scale-95"
          >
            <Save className="w-4 h-4" />
            <span>Save Settings Changes</span>
          </button>
        </div>

      </form>

    </div>
  )
}
