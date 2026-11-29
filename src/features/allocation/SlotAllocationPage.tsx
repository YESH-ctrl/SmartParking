import React, { useState } from 'react'
import { useParkingStore } from '@/store/parkingStore'
import { VehicleCategory, VEHICLE_CATEGORY_CONFIGS, VehicleDimensions } from '@/types/vehicle'
import { allocateParkingSlot } from '@/engines/allocation/allocationEngine'
import { checkSlotCompatibility, SLOT_SCARCITY_WEIGHTS } from '@/engines/allocation/compatibilityRules'
import {
  Sliders,
  Cpu,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Zap,
  Shield,
  ArrowRight,
  TrendingUp,
  Layers,
  Sparkles
} from 'lucide-react'

export const SlotAllocationPage: React.FC = () => {
  const { slots, floors, settings, updateSettings, requestAllocation } = useParkingStore()

  const [selectedCategory, setSelectedCategory] = useState<VehicleCategory>('SEDAN')
  const [dimensions, setDimensions] = useState<VehicleDimensions>(
    VEHICLE_CATEGORY_CONFIGS.SEDAN.defaultDimensions
  )
  const [testRegNumber, setTestRegNumber] = useState('TS-09-AB-1234')
  const [requireEv, setRequireEv] = useState(false)
  const [requireAccessible, setRequireAccessible] = useState(false)
  const [allocationMessage, setAllocationMessage] = useState<string | null>(null)

  // Handle category change
  const handleCategorySelect = (cat: VehicleCategory) => {
    setSelectedCategory(cat)
    setDimensions(VEHICLE_CATEGORY_CONFIGS[cat].defaultDimensions)
  }

  // Run dry-run allocation calculation
  const evaluationResult = allocateParkingSlot(
    selectedCategory,
    dimensions,
    slots,
    floors,
    settings.allocation,
    requireEv,
    requireAccessible
  )

  // Test live allocation
  const handleExecuteAllocation = async () => {
    setAllocationMessage('Evaluating compatible slots and acquiring concurrency mutex lock...')
    const res = await requestAllocation(selectedCategory, dimensions, testRegNumber, {
      hasEv: requireEv,
      isAccessible: requireAccessible,
    })

    if (res.success && res.ticket) {
      setAllocationMessage(
        `SUCCESS: Allocated Slot ${res.ticket.slotId} to ${res.ticket.registrationNumber}. Ticket #${res.ticket.ticketNumber} generated.`
      )
    } else {
      setAllocationMessage(`ALLOCATION FAILED: ${res.error}`)
    }
  }

  // Breakdown of free slots compatible vs incompatible
  const b1Slots = slots.filter(s => s.floorId === 'B1')
  const freeSlots = b1Slots.filter(s => s.status === 'FREE')
  const candidateScores = freeSlots.map(slot => {
    const floor = floors.find(f => f.id === slot.floorId)!
    const check = checkSlotCompatibility(selectedCategory, dimensions, slot, floor, settings.allocation)
    if (!check.isCompatible) {
      return { slot, isCompatible: false, reasons: check.failureReasons, score: 9999 }
    }

    const slotArea = slot.dimensions.length * slot.dimensions.width
    const vehicleArea = dimensions.length * dimensions.width
    const areaDiff = Math.max(0, slotArea - vehicleArea)
    const wasteScore = areaDiff * settings.allocation.weightDimensionalWaste

    const catConfig = VEHICLE_CATEGORY_CONFIGS[selectedCategory]
    const slotScarcity = SLOT_SCARCITY_WEIGHTS[slot.type] || 1
    const prefScarcity = SLOT_SCARCITY_WEIGHTS[catConfig.preferredSlotType] || 1
    const scarcityPenalty = Math.max(0, slotScarcity - prefScarcity) * settings.allocation.weightScarcity
    const distPenalty = (slot.entryDistanceMeters / 100) * settings.allocation.weightRouteDistance
    const total = wasteScore + scarcityPenalty + distPenalty

    return {
      slot,
      isCompatible: true,
      reasons: [],
      score: Math.round(total * 100) / 100,
      wasteScore: Math.round(wasteScore * 10) / 10,
      scarcityPenalty: Math.round(scarcityPenalty * 10) / 10,
      distPenalty: Math.round(distPenalty * 10) / 10,
      areaDiff: Math.round(areaDiff * 10) / 10,
    }
  }).sort((a, b) => a.score - b.score)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 font-semibold text-xs tracking-wider uppercase">
            <Cpu className="w-4 h-4" />
            <span>Multi-Factor Compatibility Engine</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
            Intelligent Slot Allocation Engine
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time physical dimensional fit, safety clearance verification, route proximity, and vacancy optimization.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-semibold border border-emerald-200">
            <Shield className="w-3.5 h-3.5" /> Concurrency Mutex Protected
          </span>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left Column: Vehicle & Constraints Input */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-5">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-indigo-500" /> Test Vehicle Profile
            </h2>
            <span className="text-[11px] text-slate-400">10 Vehicle Classes Supported</span>
          </div>

          {/* Vehicle Category Selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Vehicle Category</label>
            <select
              value={selectedCategory}
              onChange={e => handleCategorySelect(e.target.value as VehicleCategory)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-medium focus:ring-2 focus:ring-indigo-500 outline-hidden"
            >
              {Object.values(VEHICLE_CATEGORY_CONFIGS).map(cfg => (
                <option key={cfg.category} value={cfg.category}>
                  {cfg.label} (Default: {cfg.defaultDimensions.length}m × {cfg.defaultDimensions.width}m)
                </option>
              ))}
            </select>
          </div>

          {/* Registration Number */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-700">Registration Plate</label>
            <input
              type="text"
              value={testRegNumber}
              onChange={e => setTestRegNumber(e.target.value.toUpperCase())}
              className="w-full text-xs font-mono font-bold uppercase bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-hidden"
            />
          </div>

          {/* Dimensions Sliders */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>Vehicle Dimensions</span>
              <span className="text-indigo-600 font-mono">
                {dimensions.length}m L × {dimensions.width}m W × {dimensions.height}m H
              </span>
            </div>

            <div className="space-y-2">
              <div>
                <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                  <span>Length (m)</span>
                  <span className="font-mono font-semibold text-slate-800">{dimensions.length}m</span>
                </div>
                <input
                  type="range"
                  min="1.8"
                  max="6.8"
                  step="0.05"
                  value={dimensions.length}
                  onChange={e => setDimensions({ ...dimensions, length: parseFloat(e.target.value) })}
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                  <span>Width (m)</span>
                  <span className="font-mono font-semibold text-slate-800">{dimensions.width}m</span>
                </div>
                <input
                  type="range"
                  min="0.8"
                  max="2.6"
                  step="0.05"
                  value={dimensions.width}
                  onChange={e => setDimensions({ ...dimensions, width: parseFloat(e.target.value) })}
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                  <span>Height (m)</span>
                  <span className="font-mono font-semibold text-slate-800">{dimensions.height}m</span>
                </div>
                <input
                  type="range"
                  min="1.0"
                  max="2.8"
                  step="0.05"
                  value={dimensions.height}
                  onChange={e => setDimensions({ ...dimensions, height: parseFloat(e.target.value) })}
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                />
              </div>
            </div>
          </div>

          {/* Preferences */}
          <div className="space-y-2 pt-2 border-t border-slate-100 text-xs">
            <span className="font-semibold text-slate-700 block">Accessibility & Green Features</span>
            <div className="flex items-center gap-4">
              <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={requireEv}
                  onChange={e => setRequireEv(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>EV Charging (22kW)</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                <input
                  type="checkbox"
                  checked={requireAccessible}
                  onChange={e => setRequireAccessible(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>Wheelchair Bay</span>
              </label>
            </div>
          </div>

          {/* Execute Button */}
          <button
            onClick={handleExecuteAllocation}
            className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-md shadow-indigo-600/20 active:scale-98"
          >
            <Sparkles className="w-4 h-4" />
            <span>Allocate Parking Space</span>
          </button>

          {allocationMessage && (
            <div className={`p-3 rounded-xl text-xs font-medium ${
              allocationMessage.startsWith('SUCCESS') ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'
            }`}>
              {allocationMessage}
            </div>
          )}
        </div>

        {/* Middle & Right Column: Scoring Weights & Live Candidate Ranking */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* Engine Parameters & Weights Configuration */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-emerald-500" /> Multi-Objective Weight Parameters
              </h2>
              <span className="text-[11px] text-slate-400">Configurable Heuristics</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5">
                <div className="flex justify-between text-xs font-semibold text-slate-700">
                  <span>Dimensional Waste Weight</span>
                  <span className="font-mono text-indigo-600">{settings.allocation.weightDimensionalWaste}x</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="4.0"
                  step="0.1"
                  value={settings.allocation.weightDimensionalWaste}
                  onChange={e =>
                    updateSettings({
                      allocation: { ...settings.allocation, weightDimensionalWaste: parseFloat(e.target.value) }
                    })
                  }
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                />
                <p className="text-[10px] text-slate-400">Penalizes assigning small cars into oversized bays</p>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5">
                <div className="flex justify-between text-xs font-semibold text-slate-700">
                  <span>Scarcity Weight</span>
                  <span className="font-mono text-indigo-600">{settings.allocation.weightScarcity}x</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="5.0"
                  step="0.1"
                  value={settings.allocation.weightScarcity}
                  onChange={e =>
                    updateSettings({
                      allocation: { ...settings.allocation, weightScarcity: parseFloat(e.target.value) }
                    })
                  }
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                />
                <p className="text-[10px] text-slate-400">Preserves scarce Large & EV bays for priority vehicles</p>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-1.5">
                <div className="flex justify-between text-xs font-semibold text-slate-700">
                  <span>Route Distance Weight</span>
                  <span className="font-mono text-indigo-600">{settings.allocation.weightRouteDistance}x</span>
                </div>
                <input
                  type="range"
                  min="0.2"
                  max="3.0"
                  step="0.1"
                  value={settings.allocation.weightRouteDistance}
                  onChange={e =>
                    updateSettings({
                      allocation: { ...settings.allocation, weightRouteDistance: parseFloat(e.target.value) }
                    })
                  }
                  className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                />
                <p className="text-[10px] text-slate-400">Minimizes driving distance from INGRESO entrance gate</p>
              </div>
            </div>
          </div>

          {/* Candidate Bays Ranked List */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-sm font-bold text-slate-800">
                  Live Slot Evaluation & Ranking (Floor B1)
                </h2>
                <p className="text-[11px] text-slate-500">
                  Showing top candidate bays ranked by lowest penalty score (Best Match first).
                </p>
              </div>

              <div className="text-right">
                <span className="text-xs font-bold text-emerald-600">
                  {candidateScores.filter(c => c.isCompatible).length} Compatible
                </span>
                <span className="text-xs text-slate-400"> / {freeSlots.length} Free</span>
              </div>
            </div>

            {/* Candidate Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3">Rank / Bay #</th>
                    <th className="py-2.5 px-3">Zone / Type</th>
                    <th className="py-2.5 px-3">Slot Dimensions</th>
                    <th className="py-2.5 px-3">Distance</th>
                    <th className="py-2.5 px-3">Waste / Scarcity / Dist</th>
                    <th className="py-2.5 px-3 text-right">Total Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono">
                  {candidateScores.slice(0, 10).map((cand, idx) => (
                    <tr
                      key={cand.slot.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        idx === 0 && cand.isCompatible ? 'bg-indigo-50/50 font-semibold' : ''
                      }`}
                    >
                      <td className="py-2 px-3">
                        <div className="flex items-center gap-2">
                          <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] ${
                            idx === 0 && cand.isCompatible ? 'bg-indigo-600 text-white font-bold' : 'bg-slate-200 text-slate-700'
                          }`}>
                            {idx + 1}
                          </span>
                          <span className="font-bold text-slate-900">Bay #{cand.slot.slotNumber}</span>
                          <span className="text-[10px] text-slate-400">({cand.slot.id})</span>
                          {idx === 0 && cand.isCompatible && (
                            <span className="text-[9px] bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded font-sans font-bold">
                              BEST FIT
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-2 px-3">
                        <span className="font-sans text-slate-700">{cand.slot.zoneId}</span>
                        <span className="text-[10px] text-slate-400 ml-1">({cand.slot.type})</span>
                      </td>

                      <td className="py-2 px-3 text-slate-700">
                        {cand.slot.dimensions.length}m × {cand.slot.dimensions.width}m
                      </td>

                      <td className="py-2 px-3 text-slate-700">
                        {cand.slot.entryDistanceMeters}m
                      </td>

                      <td className="py-2 px-3 text-[11px] text-slate-500">
                        {cand.isCompatible ? (
                          <span>
                            {cand.wasteScore} + {cand.scarcityPenalty} + {cand.distPenalty}
                          </span>
                        ) : (
                          <span className="text-rose-600 font-sans">{cand.reasons[0]}</span>
                        )}
                      </td>

                      <td className="py-2 px-3 text-right">
                        {cand.isCompatible ? (
                          <span className="text-indigo-600 font-bold">{cand.score}</span>
                        ) : (
                          <span className="text-rose-500 font-sans text-[11px]">Incompatible</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

        </div>

      </div>
    </div>
  )
}

