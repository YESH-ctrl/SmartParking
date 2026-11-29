import React, { useState } from 'react'
import {
  VEHICLE_CATEGORY_CONFIGS,
  VehicleCategory,
  VehicleDimensions,
  DetectionMethod,
} from '@/types/vehicle'
import { useParkingStore } from '@/store/parkingStore'
import {
  Car,
  Truck,
  Bike,
  Shield,
  Bus,
  Container,
  Camera,
  Cpu,
  Sliders,
  CheckCircle2,
  ScanLine,
  ArrowRight,
  Sparkles,
  Info,
  Edit2,
  Save
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'

export const VehicleManagement: React.FC = () => {
  const navigate = useNavigate()
  const { requestAllocation, sessions } = useParkingStore()

  const [selectedCategory, setSelectedCategory] = useState<VehicleCategory>('SEDAN')
  const [method, setMethod] = useState<DetectionMethod>('MANUAL')
  const [regPlate, setRegPlate] = useState<string>('KA-03-MG-7711')
  const [dimensions, setDimensions] = useState<VehicleDimensions>(
    VEHICLE_CATEGORY_CONFIGS.SEDAN.defaultDimensions
  )
  const [isScanning, setIsScanning] = useState<boolean>(false)
  const [aiConfidence, setAiConfidence] = useState<number | null>(null)
  const [allocatedSuccess, setAllocatedSuccess] = useState<string | null>(null)

  // Custom Category Rules State
  const [customConfigs, setCustomConfigs] = useState(VEHICLE_CATEGORY_CONFIGS)
  const [editingCategory, setEditingCategory] = useState<VehicleCategory | null>(null)
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null)

  const catConfig = customConfigs[selectedCategory] || VEHICLE_CATEGORY_CONFIGS[selectedCategory]

  const handleCategorySelect = (cat: VehicleCategory) => {
    setSelectedCategory(cat)
    setDimensions(customConfigs[cat]?.defaultDimensions || VEHICLE_CATEGORY_CONFIGS[cat].defaultDimensions)
    setAiConfidence(null)
  }

  const handleSimulateAnpr = () => {
    setIsScanning(true)
    setMethod('ANPR')
    setTimeout(() => {
      setIsScanning(false)
      const samplePlates = ['DL-01-AB-4500', 'KA-05-EV-1234', 'MH-12-RS-9988', 'HR-26-BQ-3301', 'TS-09-XY-8811']
      const randomPlate = samplePlates[Math.floor(Math.random() * samplePlates.length)]
      setRegPlate(randomPlate)
      setAiConfidence(98.4)
    }, 800)
  }

  const handleSimulateAi = () => {
    setIsScanning(true)
    setMethod('AI_CLASSIFICATION')
    setTimeout(() => {
      setIsScanning(false)
      const categories: VehicleCategory[] = ['SEDAN', 'COMPACT_SUV', 'MIDSIZE_SUV', 'FULLSIZE_SUV', 'HATCHBACK', 'TWO_WHEELER']
      const detected = categories[Math.floor(Math.random() * categories.length)]
      setSelectedCategory(detected)
      setDimensions(customConfigs[detected]?.defaultDimensions || VEHICLE_CATEGORY_CONFIGS[detected].defaultDimensions)
      setAiConfidence(Math.round((92 + Math.random() * 7) * 10) / 10)
    }, 900)
  }

  const handleTestAllocation = async () => {
    const result = await requestAllocation(selectedCategory, dimensions, regPlate)
    if (result.success && result.ticket) {
      setAllocatedSuccess(`Assigned ${result.ticket.slotId} on Floor ${result.ticket.floorId} (${result.ticket.allocationReason})`)
    } else {
      setAllocatedSuccess(null)
      alert(result.error || 'Allocation failed: No suitable parking space available.')
    }
  }

  const handleSaveCategoryConfig = (cat: VehicleCategory, newDims: VehicleDimensions) => {
    setCustomConfigs(prev => ({
      ...prev,
      [cat]: {
        ...prev[cat],
        defaultDimensions: newDims,
      }
    }))
    setEditingCategory(null)
    setSavedFeedback(`Updated standard dimensions for ${cat}!`)
    setTimeout(() => setSavedFeedback(null), 3000)
  }

  // The 10 primary categories required in Section 5.1
  const all10Categories: VehicleCategory[] = [
    'TWO_WHEELER',
    'HATCHBACK',
    'COMPACT_CAR',
    'SEDAN',
    'COMPACT_SUV',
    'MIDSIZE_SUV',
    'FULLSIZE_SUV',
    'MUV',
    'VAN',
    'OVERSIZED',
  ]

  return (
    <div className="space-y-6">
      {/* Page Title & Header */}
      <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 font-semibold text-xs tracking-wider uppercase">
            <Car className="w-4 h-4" />
            <span>Vehicle Classification & Physical Dimensions</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
            Vehicle Management & Compatibility Rules
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure vehicle category physical envelopes, safety clearances, and test simulated ANPR classification.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold border border-indigo-200">
            10 Vehicle Categories Supported
          </span>
        </div>
      </div>

      {savedFeedback && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-xl flex items-center justify-between animate-fade-in">
          <span>{savedFeedback}</span>
        </div>
      )}

      {/* Main Grid: Interactive Tester + 10 Categories Registry */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left: Interactive Classification Tester */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-5">
          <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ScanLine className="w-4 h-4 text-indigo-600" />
              <span>Simulated Vehicle Scanner</span>
            </h2>
            <span className="text-[11px] text-slate-400">ANPR / OCR</span>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Select Category</label>
              <select
                value={selectedCategory}
                onChange={e => handleCategorySelect(e.target.value as VehicleCategory)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-medium"
              >
                {all10Categories.map(cat => (
                  <option key={cat} value={cat}>
                    {customConfigs[cat]?.label || cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Registration Plate</label>
              <input
                type="text"
                value={regPlate}
                onChange={e => setRegPlate(e.target.value.toUpperCase())}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono font-bold"
              />
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={handleSimulateAnpr}
                disabled={isScanning}
                className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Camera className="w-3.5 h-3.5 text-indigo-600" />
                <span>Simulate ANPR</span>
              </button>

              <button
                onClick={handleSimulateAi}
                disabled={isScanning}
                className="py-2 px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Cpu className="w-3.5 h-3.5 text-indigo-600" />
                <span>AI Vision Classify</span>
              </button>
            </div>

            {aiConfidence && (
              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 text-emerald-800 text-xs flex items-center justify-between font-mono">
                <span>Detection Confidence:</span>
                <span className="font-bold text-sm">{aiConfidence}%</span>
              </div>
            )}

            {/* Dimensions */}
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
              <div className="flex justify-between font-semibold text-slate-800">
                <span>Physical Envelopes</span>
                <span className="font-mono text-indigo-600">
                  {dimensions.length}m L × {dimensions.width}m W × {dimensions.height}m H
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <span className="text-[10px] text-slate-400 block">Length</span>
                  <input
                    type="number"
                    step="0.05"
                    value={dimensions.length}
                    onChange={e => setDimensions({ ...dimensions, length: parseFloat(e.target.value) || 4 })}
                    className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Width</span>
                  <input
                    type="number"
                    step="0.05"
                    value={dimensions.width}
                    onChange={e => setDimensions({ ...dimensions, width: parseFloat(e.target.value) || 1.8 })}
                    className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1 font-mono"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 block">Height</span>
                  <input
                    type="number"
                    step="0.05"
                    value={dimensions.height}
                    onChange={e => setDimensions({ ...dimensions, height: parseFloat(e.target.value) || 1.5 })}
                    className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1 font-mono"
                  />
                </div>
              </div>
            </div>

            <button
              onClick={handleTestAllocation}
              className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold flex items-center justify-center gap-2 shadow-xs transition-all"
            >
              <Sparkles className="w-4 h-4" />
              <span>Test Slot Allocation</span>
            </button>

            {allocatedSuccess && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs font-semibold">
                {allocatedSuccess}
              </div>
            )}
          </div>
        </div>

        {/* Right: 10 Categories Registry Table (2 cols) */}
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                10 Master Vehicle Classes Registry
              </h2>
              <p className="text-xs text-slate-500">
                Official dimensional specifications, allowed bay types, and representative makes.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3">Category Class</th>
                  <th className="py-2.5 px-3">Standard Dimensions (L × W × H)</th>
                  <th className="py-2.5 px-3">Preferred Bay</th>
                  <th className="py-2.5 px-3">Allowed Bay Types</th>
                  <th className="py-2.5 px-3">Representative Examples</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {all10Categories.map(catKey => {
                  const cfg = customConfigs[catKey] || VEHICLE_CATEGORY_CONFIGS[catKey]
                  const isSelected = selectedCategory === catKey

                  return (
                    <tr
                      key={catKey}
                      onClick={() => handleCategorySelect(catKey)}
                      className={`cursor-pointer hover:bg-slate-50/80 transition-colors ${
                        isSelected ? 'bg-indigo-50/60 font-semibold' : ''
                      }`}
                    >
                      <td className="py-2.5 px-3 font-bold text-slate-900">
                        <div className="flex items-center gap-2">
                          <Car className="w-3.5 h-3.5 text-indigo-600" />
                          <span>{cfg.shortLabel}</span>
                        </div>
                      </td>

                      <td className="py-2.5 px-3 font-mono text-slate-700">
                        {cfg.defaultDimensions.length}m × {cfg.defaultDimensions.width}m × {cfg.defaultDimensions.height}m
                      </td>

                      <td className="py-2.5 px-3 font-mono font-bold text-indigo-600">
                        {cfg.preferredSlotType}
                      </td>

                      <td className="py-2.5 px-3 text-slate-600 text-[11px]">
                        {cfg.allowedSlotTypes.join(', ')}
                      </td>

                      <td className="py-2.5 px-3 text-slate-500 text-[11px] truncate max-w-xs font-sans">
                        {cfg.examples}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  )
}
