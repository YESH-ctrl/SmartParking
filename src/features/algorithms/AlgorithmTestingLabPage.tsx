import React, { useState, useEffect, useMemo } from 'react'
import {
  Sliders,
  Play,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  ShieldAlert,
  Car,
  Layers,
  Sparkles,
  Compass,
  ArrowRight,
  TrendingDown,
  Clock,
  Gauge,
  Activity,
  BarChart3,
  Split,
  Building,
  Check,
  ChevronRight,
  RefreshCw,
  Search,
  Filter,
  Eye,
  Info,
} from 'lucide-react'
import { useParkingStore } from '@/store/parkingStore'
import { FloorMapSVG } from '@/components/navigation/FloorMapSVG'
import {
  algorithmApi,
  VehicleRequestPayload,
  AllocationDecisionPayload,
  ComparisonResultPayload,
  BatchSimulationResultPayload,
  AlgorithmMetadata,
} from '@/services/api/algorithmApi'
import { ParkingSlot, ParkingFloor } from '@/types/parking'
import { NavRouteResult } from '@/types/navigation'

// Standard Preset Hospital Vehicle Profiles
const VEHICLE_PRESETS: Array<{ label: string; icon: string; data: VehicleRequestPayload }> = [
  {
    label: 'Visitor SUV (RAV4)',
    icon: '🚙',
    data: {
      registration_number: 'VIS-SUV-401',
      category: 'SUV',
      length_mm: 4700,
      width_mm: 1880,
      height_mm: 1700,
      purpose: 'VISITOR',
      is_accessible: false,
      is_emergency: false,
      entry_point: 'ENTRY',
    },
  },
  {
    label: 'Emergency Ambulance',
    icon: '🚑',
    data: {
      registration_number: 'AMB-EMERG-99',
      category: 'AMBULANCE',
      length_mm: 5500,
      width_mm: 2150,
      height_mm: 2350,
      purpose: 'AMBULANCE',
      is_accessible: false,
      is_emergency: true,
      entry_point: 'ENTRY',
    },
  },
  {
    label: 'Doctor Sedan',
    icon: '🩺',
    data: {
      registration_number: 'DOC-MED-77',
      category: 'SEDAN',
      length_mm: 4800,
      width_mm: 1850,
      height_mm: 1480,
      purpose: 'DOCTOR',
      is_accessible: false,
      is_emergency: false,
      entry_point: 'ENTRY',
    },
  },
  {
    label: 'Compact City Car',
    icon: '🚗',
    data: {
      registration_number: 'COMP-CITY-12',
      category: 'COMPACT',
      length_mm: 3950,
      width_mm: 1720,
      height_mm: 1500,
      purpose: 'PATIENT',
      is_accessible: false,
      is_emergency: false,
      entry_point: 'ENTRY',
    },
  },
  {
    label: 'Accessible Mobility Permit',
    icon: '♿',
    data: {
      registration_number: 'ACC-PERMIT-05',
      category: 'SEDAN',
      length_mm: 4600,
      width_mm: 1820,
      height_mm: 1520,
      purpose: 'PATIENT',
      is_accessible: true,
      is_emergency: false,
      entry_point: 'ENTRY',
    },
  },
  {
    label: 'Oversized Delivery (Height Test)',
    icon: '🚚',
    data: {
      registration_number: 'OVER-HEIGHT-9',
      category: 'LARGE_VAN',
      length_mm: 6800,
      width_mm: 2300,
      height_mm: 2850,
      purpose: 'SERVICE',
      is_accessible: false,
      is_emergency: false,
      entry_point: 'ENTRY',
    },
  },
]

// Helper to construct NavRouteResult for CAD FloorMapSVG
function buildNavRouteResult(
  route: NonNullable<AllocationDecisionPayload['route']>,
  slotCode: string,
  execId: string
): NavRouteResult {
  const origin = route.path_nodes[0] || 'ENTRY'
  const dest = route.path_nodes[route.path_nodes.length - 1] || 'LIFT_CENTER'
  return {
    routeId: `route-${execId}`,
    originNodeId: origin,
    destinationNodeId: dest,
    destinationSlotCode: slotCode,
    pathNodeIds: route.path_nodes,
    nodes: [],
    totalDistanceMeters: route.total_distance_meters,
    estimatedDriveSeconds: route.estimated_time_seconds,
    steps: (route?.segments || []).map((s, idx) => ({
      stepNumber: idx + 1,
      instruction: s.instruction,
      icon: 'straight' as const,
      distanceMeters: s.distance_meters,
      nodeId: s.target_node,
    })),
    svgPathData: '',
  }
}

export const AlgorithmTestingLabPage: React.FC = () => {
  const { floors, slots: storeSlots, syncWithSupabase } = useParkingStore()

  // State Management
  const [activeTab, setActiveTab] = useState<'single' | 'compare' | 'batch'>('single')
  const [selectedAlgorithm, setSelectedAlgorithm] = useState<string>('weighted_multi_objective')
  const [vehicleForm, setVehicleForm] = useState<VehicleRequestPayload>(VEHICLE_PRESETS[0].data)
  const [loading, setLoading] = useState<boolean>(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  // Algorithm Data & Results
  const [algorithmsList, setAlgorithmsList] = useState<AlgorithmMetadata[]>([])
  const [singleDecision, setSingleDecision] = useState<AllocationDecisionPayload | null>(null)
  const [compareResult, setCompareResult] = useState<ComparisonResultPayload | null>(null)
  const [batchResult, setBatchResult] = useState<BatchSimulationResultPayload | null>(null)
  const [activeCompareAlgo, setActiveCompareAlgo] = useState<string>('weighted_multi_objective')

  // Candidate Table Filtering & Search
  const [candidateFilter, setCandidateFilter] = useState<'all' | 'eligible' | 'rejected'>('all')
  const [searchQuery, setSearchQuery] = useState<string>('')

  // Batch Simulation Settings
  const [batchPreset, setBatchPreset] = useState<string>('normal_hospital_day')
  const [batchVehicleCount, setBatchVehicleCount] = useState<number>(12)

  // Configurable Weights for Weighted Multi-Objective
  const [weights, setWeights] = useState<Record<string, number>>({
    route_distance: 0.25,
    walking_distance: 0.20,
    capacity_waste: 0.20,
    congestion: 0.15,
    zone_imbalance: 0.10,
    future_capacity: 0.10,
  })

  // Selected & Highlighted Slot on CAD Map
  const [highlightedSlotId, setHighlightedSlotId] = useState<string | null>(null)
  const [activeNavRoute, setActiveNavRoute] = useState<NavRouteResult | null>(null)
  const [reservationConfirmed, setReservationConfirmed] = useState<boolean>(false)

  // Current Floor
  const currentFloor = useMemo(() => {
    return floors[0] || {
      id: '00000000-0000-0000-0000-000000000003',
      name: 'Basement 1',
      code: 'B1',
      totalSlots: 111,
      availableSlots: 85,
    }
  }, [floors])

  // Normalized weights calculation for display
  const normalizedWeights = useMemo(() => {
    const total = Object.values(weights).reduce((a, b) => a + b, 0)
    if (total <= 0) return weights
    const res: Record<string, number> = {}
    for (const [k, v] of Object.entries(weights)) {
      res[k] = Math.round((v / total) * 100)
    }
    return res
  }, [weights])

  // Initial Load: Fetch algorithms list & ensure inventory is fresh
  useEffect(() => {
    const init = async () => {
      try {
        const algos = await algorithmApi.getAlgorithms()
        setAlgorithmsList(algos)
      } catch (err) {
        console.error('Failed to load algorithms list:', err)
      }
    }
    init()
  }, [])

  // 1. Run Single Simulation
  const handleRunSimulation = async () => {
    setLoading(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    setReservationConfirmed(false)
    try {
      const decision = await algorithmApi.simulateAllocation(
        vehicleForm,
        selectedAlgorithm,
        weights
      )
      setSingleDecision(decision)

      if (decision.success && decision.selected_slot) {
        setHighlightedSlotId(decision.selected_slot.id)
        if (decision.route) {
          setActiveNavRoute(buildNavRouteResult(decision.route, decision.selected_slot.slot_code, decision.execution_id))
        }
      } else {
        setHighlightedSlotId(null)
        setActiveNavRoute(null)
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Simulation execution failed.')
    } finally {
      setLoading(false)
    }
  }

  // 2. Run Comparison across all 5 algorithms
  const handleRunComparison = async () => {
    setLoading(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    setReservationConfirmed(false)
    try {
      const res = await algorithmApi.compareAlgorithms(
        vehicleForm,
        ['first_fit', 'best_fit', 'nearest_feasible', 'weighted_multi_objective', 'zone_balancing'],
        weights
      )
      setCompareResult(res)
      setActiveCompareAlgo('weighted_multi_objective')

      const defDecision = res.decisions['weighted_multi_objective']
      if (defDecision && defDecision.selected_slot) {
        setHighlightedSlotId(defDecision.selected_slot.id)
        if (defDecision.route) {
          setActiveNavRoute(buildNavRouteResult(defDecision.route, defDecision.selected_slot.slot_code, defDecision.execution_id))
        }
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Algorithm comparison failed.')
    } finally {
      setLoading(false)
    }
  }

  // Switch highlighted algorithm in comparison view
  const handleSelectCompareAlgo = (algoKey: string) => {
    setActiveCompareAlgo(algoKey)
    if (!compareResult) return
    const dec = compareResult.decisions[algoKey]
    if (dec && dec.selected_slot) {
      setHighlightedSlotId(dec.selected_slot.id)
      if (dec.route) {
        setActiveNavRoute(buildNavRouteResult(dec.route, dec.selected_slot.slot_code, dec.execution_id))
      }
    } else {
      setHighlightedSlotId(null)
      setActiveNavRoute(null)
    }
  }

  // 3. Run Batch Simulation
  const handleRunBatch = async () => {
    setLoading(true)
    setErrorMsg(null)
    setSuccessMsg(null)
    try {
      const res = await algorithmApi.runBatchSimulation(
        'batch_optimizer',
        batchVehicleCount,
        batchPreset,
        weights
      )
      setBatchResult(res)
    } catch (err: any) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Batch simulation failed.')
    } finally {
      setLoading(false)
    }
  }

  // 4. Confirm Real Database Allocation
  const handleConfirmReservation = async () => {
    if (!singleDecision || !singleDecision.selected_slot) return
    setLoading(true)
    setErrorMsg(null)
    setSuccessMsg(null)

    try {
      const res = await algorithmApi.confirmReservation(
        singleDecision.selected_slot.id,
        vehicleForm,
        singleDecision.algorithm_name,
        singleDecision.execution_id
      )

      if (res.success) {
        setReservationConfirmed(true)
        setSuccessMsg(
          `Reservation Confirmed: Bay ${res.slot_code} assigned to ${vehicleForm.registration_number}. Session Token: ${res.ticket_token}`
        )
        // Refresh store slots from database
        await syncWithSupabase()
      } else if (res.conflict_detected) {
        setErrorMsg(res.message)
        if (res.alternative_slot) {
          setHighlightedSlotId(res.alternative_slot.id)
        }
      } else {
        setErrorMsg(res.message)
      }
    } catch (err: any) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Database reservation failed.')
    } finally {
      setLoading(false)
    }
  }

  // Filtered Candidates List
  const candidateList = useMemo(() => {
    if (!singleDecision) return []
    return (singleDecision.candidate_evaluations || []).filter(c => {
      if (candidateFilter === 'eligible' && !c.is_compatible) return false
      if (candidateFilter === 'rejected' && c.is_compatible) return false
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        return (
          (c.slot_code || '').toLowerCase().includes(q) ||
          (c.zone_id || '').toLowerCase().includes(q) ||
          (c.parking_category || '').toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [singleDecision, candidateFilter, searchQuery])

  // Hospital Stats
  const totalSlotsCount = storeSlots.length || 111
  const availableSlotsCount = storeSlots.filter(s => s.status === 'FREE').length
  const occupiedSlotsCount = storeSlots.filter(s => s.status === 'OCCUPIED' || s.status === 'RESERVED').length
  const occupancyPct = Math.round((occupiedSlotsCount / totalSlotsCount) * 100)

  return (
    <div className="space-y-6 pb-12 font-sans">
      {/* Top Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-6 shadow-xl border border-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="bg-indigo-500/20 text-indigo-300 border border-indigo-400/30 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-indigo-400" />
                Python Allocation Engine v2.4
              </span>
              <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-bold px-2 py-0.5 rounded-full">
                Hospital Policy Compliant
              </span>
            </div>
            <h1 className="text-2xl font-black tracking-tight text-white">
              Algorithm Testing & Decision Lab
            </h1>
            <p className="text-slate-300 text-xs sm:text-sm mt-1 max-w-3xl">
              Execute, compare, and verify intelligent allocation strategies on the real 111-bay CAD inventory.
              Test emergency priority, accessible compliance, and multi-objective Pareto trade-offs.
            </p>
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl px-3 py-2 text-center">
              <span className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">Total Bays</span>
              <div className="text-lg font-black text-white">{totalSlotsCount}</div>
            </div>
            <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl px-3 py-2 text-center">
              <span className="text-[10px] text-emerald-400 uppercase font-bold tracking-wider">Available</span>
              <div className="text-lg font-black text-emerald-400">{availableSlotsCount}</div>
            </div>
            <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl px-3 py-2 text-center">
              <span className="text-[10px] text-amber-400 uppercase font-bold tracking-wider">Occupancy</span>
              <div className="text-lg font-black text-amber-400">{occupancyPct}%</div>
            </div>
            <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl px-3 py-2 text-center">
              <span className="text-[10px] text-indigo-400 uppercase font-bold tracking-wider">Ambulance</span>
              <div className="text-lg font-black text-indigo-300">3 Bays</div>
            </div>
          </div>
        </div>

        {/* Mode Selector Tabs */}
        <div className="flex items-center gap-2 mt-6 pt-4 border-t border-slate-800">
          <button
            onClick={() => setActiveTab('single')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${activeTab === 'single'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30 ring-1 ring-white/20'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
          >
            <Gauge className="w-4 h-4" />
            <span>Single Algorithm Run</span>
          </button>
          <button
            onClick={() => setActiveTab('compare')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${activeTab === 'compare'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30 ring-1 ring-white/20'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
          >
            <Split className="w-4 h-4" />
            <span>5-Algorithm Benchmark</span>
          </button>
          <button
            onClick={() => setActiveTab('batch')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${activeTab === 'batch'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30 ring-1 ring-white/20'
                : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
          >
            <Layers className="w-4 h-4" />
            <span>Batch Simulation Engine</span>
          </button>
        </div>
      </div>

      {/* Alerts & Notifications */}
      {errorMsg && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl flex items-center gap-3 animate-in fade-in">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0" />
          <div className="text-xs font-semibold">{errorMsg}</div>
        </div>
      )}
      {successMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl flex items-center gap-3 animate-in fade-in">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <div className="text-xs font-semibold">{successMsg}</div>
        </div>
      )}

      {/* Main Grid: Control Panel (Left) & Real CAD Map (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

        {/* Left Column: Form & Algorithm Configuration */}
        <div className="lg:col-span-5 space-y-5">

          {/* 1. Vehicle Presets */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                1. Select Vehicle Profile Preset
              </span>
              <span className="text-[11px] text-slate-400">Click to auto-populate</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {VEHICLE_PRESETS.map((p, idx) => (
                <button
                  key={idx}
                  onClick={() => setVehicleForm({ ...p.data })}
                  className={`flex items-center gap-2 p-2.5 rounded-xl border text-left transition-all ${vehicleForm.registration_number === p.data.registration_number
                      ? 'bg-indigo-50/80 border-indigo-400 text-indigo-900 shadow-xs ring-1 ring-indigo-400/30'
                      : 'bg-slate-50/60 border-slate-200 text-slate-700 hover:bg-slate-100 hover:border-slate-300'
                    }`}
                >
                  <span className="text-lg shrink-0">{p.icon}</span>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold truncate">{p.label}</div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      {p.data.length_mm}x{p.data.width_mm}mm
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* 2. Vehicle Parameters Form */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
              2. Vehicle Dimensions & Hospital Authorizations
            </span>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Plate Number</label>
                <input
                  type="text"
                  value={vehicleForm.registration_number}
                  onChange={e => setVehicleForm({ ...vehicleForm, registration_number: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Hospital Purpose</label>
                <select
                  value={vehicleForm.purpose}
                  onChange={e => setVehicleForm({ ...vehicleForm, purpose: e.target.value as any })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="VISITOR">VISITOR</option>
                  <option value="PATIENT">PATIENT</option>
                  <option value="DOCTOR">DOCTOR</option>
                  <option value="STAFF">STAFF</option>
                  <option value="AMBULANCE">AMBULANCE</option>
                  <option value="EMERGENCY">EMERGENCY</option>
                  <option value="SERVICE">SERVICE</option>
                </select>
              </div>
            </div>

            {/* Dimensional Inputs */}
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-[10px] font-bold text-slate-500 block mb-1">Length (mm)</label>
                <input
                  type="number"
                  value={vehicleForm.length_mm}
                  onChange={e => setVehicleForm({ ...vehicleForm, length_mm: parseInt(e.target.value) || 0 })}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-semibold"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 block mb-1">Width (mm)</label>
                <input
                  type="number"
                  value={vehicleForm.width_mm}
                  onChange={e => setVehicleForm({ ...vehicleForm, width_mm: parseInt(e.target.value) || 0 })}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-semibold"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-500 block mb-1">Height (mm)</label>
                <input
                  type="number"
                  value={vehicleForm.height_mm}
                  onChange={e => setVehicleForm({ ...vehicleForm, height_mm: parseInt(e.target.value) || 0 })}
                  className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono font-semibold"
                />
              </div>
            </div>

            {/* Hospital Checkboxes */}
            <div className="flex items-center gap-4 pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={vehicleForm.is_emergency}
                  onChange={e => setVehicleForm({ ...vehicleForm, is_emergency: e.target.checked })}
                  className="w-4 h-4 rounded text-rose-600 focus:ring-rose-500 border-slate-300"
                />
                <span className="text-xs font-bold text-rose-700">🚨 Emergency Priority</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={vehicleForm.is_accessible}
                  onChange={e => setVehicleForm({ ...vehicleForm, is_accessible: e.target.checked })}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300"
                />
                <span className="text-xs font-bold text-indigo-700">♿ Accessibility Permit</span>
              </label>
            </div>
          </div>

          {/* 3. Algorithm Strategy Configuration */}
          <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
              3. Strategy & Algorithm Configuration
            </span>

            {activeTab === 'single' && (
              <div>
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Target Algorithm</label>
                <select
                  value={selectedAlgorithm}
                  onChange={e => setSelectedAlgorithm(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="auto">✨ Automatic Strategy Selector (Situation Adaptive)</option>
                  <option value="first_fit">First Fit (Deterministic Canonical Ordering)</option>
                  <option value="best_fit">Best Fit (Footprint Conservation)</option>
                  <option value="nearest_feasible">Nearest Feasible (Dijkstra Driving Route)</option>
                  <option value="weighted_multi_objective">Weighted Multi-Objective (Pareto Balance)</option>
                  <option value="zone_balancing">Zone Balancing (Traffic Dispersion)</option>
                </select>
              </div>
            )}

            {/* Multi-Objective Weights Sliders */}
            {(selectedAlgorithm === 'weighted_multi_objective' || selectedAlgorithm === 'auto' || activeTab === 'compare') && (
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-700 flex items-center gap-1.5">
                    <Sliders className="w-3.5 h-3.5 text-indigo-600" />
                    Pareto Multi-Objective Weights
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">Normalized to 100%</span>
                </div>

                <div className="space-y-2.5">
                  <div>
                    <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
                      <span>Route Driving Distance</span>
                      <span className="font-mono text-indigo-600 font-bold">{normalizedWeights.route_distance}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={weights.route_distance}
                      onChange={e => setWeights({ ...weights, route_distance: parseFloat(e.target.value) })}
                      className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
                      <span>Walking Distance to Elevator</span>
                      <span className="font-mono text-indigo-600 font-bold">{normalizedWeights.walking_distance}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={weights.walking_distance}
                      onChange={e => setWeights({ ...weights, walking_distance: parseFloat(e.target.value) })}
                      className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
                      <span>Footprint Waste Conservation</span>
                      <span className="font-mono text-indigo-600 font-bold">{normalizedWeights.capacity_waste}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={weights.capacity_waste}
                      onChange={e => setWeights({ ...weights, capacity_waste: parseFloat(e.target.value) })}
                      className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
                      <span>Zone Imbalance Penalty</span>
                      <span className="font-mono text-indigo-600 font-bold">{normalizedWeights.zone_imbalance}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={weights.zone_imbalance}
                      onChange={e => setWeights({ ...weights, zone_imbalance: parseFloat(e.target.value) })}
                      className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Batch Controls */}
            {activeTab === 'batch' && (
              <div className="space-y-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
                <div>
                  <label className="text-[11px] font-bold text-slate-600 block mb-1">Hospital Scenario Preset</label>
                  <select
                    value={batchPreset}
                    onChange={e => setBatchPreset(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-bold"
                  >
                    <option value="normal_hospital_day">Normal Hospital Day</option>
                    <option value="morning_peak">Morning Peak Arrival (Outpatient Rush)</option>
                    <option value="staff_shift_change">Staff Shift Change</option>
                    <option value="ambulance_surge">Emergency Ambulance Surge</option>
                    <option value="accessible_mobility_surge">Accessibility Mobility Surge</option>
                  </select>
                </div>

                <div>
                  <div className="flex justify-between text-[11px] font-semibold text-slate-600 mb-1">
                    <span>Simultaneous Arrival Count</span>
                    <span className="font-mono font-bold text-indigo-600">{batchVehicleCount} vehicles</span>
                  </div>
                  <input
                    type="range"
                    min="2"
                    max="25"
                    value={batchVehicleCount}
                    onChange={e => setBatchVehicleCount(parseInt(e.target.value))}
                    className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                  />
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="space-y-2 pt-2">
              {activeTab === 'single' && (
                <button
                  onClick={handleRunSimulation}
                  disabled={loading}
                  className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-600/20 flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                >
                  {loading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4 fill-white" />
                  )}
                  <span>Run Algorithm Simulation</span>
                </button>
              )}

              {activeTab === 'compare' && (
                <button
                  onClick={handleRunComparison}
                  disabled={loading}
                  className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-600/20 flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                >
                  {loading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Split className="w-4 h-4" />
                  )}
                  <span>Compare All 5 Algorithms Simultaneously</span>
                </button>
              )}

              {activeTab === 'batch' && (
                <button
                  onClick={handleRunBatch}
                  disabled={loading}
                  className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold shadow-md shadow-indigo-600/20 flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                >
                  {loading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Layers className="w-4 h-4" />
                  )}
                  <span>Execute Hungarian Batch Optimization</span>
                </button>
              )}

              {/* Confirm Database Allocation Button */}
              {singleDecision && singleDecision.success && singleDecision.selected_slot && (
                <button
                  onClick={handleConfirmReservation}
                  disabled={loading || reservationConfirmed}
                  className={`w-full py-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-md ${reservationConfirmed
                      ? 'bg-emerald-600 text-white cursor-default'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20'
                    }`}
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {reservationConfirmed
                      ? 'Reservation Confirmed & Committed to PostgreSQL'
                      : `Confirm Real Allocation: Bay ${singleDecision.selected_slot.slot_code}`}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Existing CAD Map & Decision Visualization */}
        <div className="lg:col-span-7 space-y-5">

          {/* CAD Blueprint Live Map Display */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2">
                <Building className="w-4 h-4 text-slate-500" />
                <span className="text-xs font-bold text-slate-800">
                  Architectural CAD Map • Basement 1 (111 Bays)
                </span>
              </div>
              <div className="flex items-center gap-2">
                {highlightedSlotId && (
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${reservationConfirmed
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                      : 'bg-indigo-50 text-indigo-700 border-indigo-300 animate-pulse'
                    }`}>
                    {reservationConfirmed ? 'CONFIRMED ALLOCATION' : 'ALGORITHM RECOMMENDATION'}
                  </span>
                )}
                <span className="text-[10px] font-mono bg-slate-200 text-slate-700 px-2 py-0.5 rounded">
                  Floor: B1
                </span>
              </div>
            </div>

            {/* Vector Floor Map SVG */}
            <div className="p-3 bg-slate-900 rounded-b-2xl">
              <FloorMapSVG
                floor={currentFloor}
                slots={storeSlots}
                selectedSlotId={highlightedSlotId}
                highlightedSlotId={highlightedSlotId}
                activeRoute={activeNavRoute}
                height="440px"
                showDrivingLanes={true}
                showBlueprintOverlayDefault={false}
              />
            </div>
          </div>

          {/* Decision & Explainability Card (Section 8.G) */}
          {singleDecision && singleDecision.explanation && (
            <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3 animate-in fade-in">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 rounded-lg bg-indigo-50 text-indigo-600">
                    <Activity className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900">
                      Operational Decision Explanation
                    </h3>
                    <span className="text-[11px] text-slate-400">
                      Algorithm: {singleDecision.algorithm_name} (Evaluated in {singleDecision.execution_duration_ms}ms)
                    </span>
                  </div>
                </div>

                {singleDecision.selected_slot && (
                  <div className="text-right">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Chosen Bay</span>
                    <span className="text-sm font-black text-indigo-600 font-mono">
                      {singleDecision.selected_slot.slot_code} ({singleDecision.selected_slot.zone_id})
                    </span>
                  </div>
                )}
              </div>

              {/* Winning Factors */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">
                  Winning Selection Factors
                </span>
                <ul className="space-y-1">
                  {(singleDecision.explanation?.winning_factors || []).map((f, i) => (
                    <li key={i} className="text-xs text-slate-700 flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Tradeoffs Considered */}
              {((singleDecision.explanation?.tradeoffs_considered?.length ?? 0) > 0) && (
                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    Tradeoffs & Balancing Considered
                  </span>
                  <ul className="space-y-1">
                    {(singleDecision.explanation?.tradeoffs_considered || []).map((t, i) => (
                      <li key={i} className="text-xs text-slate-600 flex items-start gap-2">
                        <Info className="w-3.5 h-3.5 text-indigo-500 shrink-0 mt-0.5" />
                        <span>{t}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Hospital Policy Notes */}
              <div className="bg-indigo-50/60 rounded-xl p-3 border border-indigo-100 text-[11px] text-indigo-900 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Hospital Policy Compliance: </span>
                  {singleDecision.explanation.hospital_policy_notes.join(' • ')}
                </div>
              </div>
            </div>
          )}

        </div>
      </div>

      {/* Comparison View Table & Performance Charts (Section 9) */}
      {activeTab === 'compare' && compareResult && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-6 animate-in fade-in">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Side-by-Side 5-Algorithm Comparison Matrix
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Identical vehicle request evaluated on the exact same inventory snapshot.
              Click any algorithm row to highlight its recommended bay on the CAD map.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-slate-500 uppercase font-bold text-[10px]">
                  <th className="py-3 px-3">Algorithm</th>
                  <th className="py-3 px-3">Selected Bay</th>
                  <th className="py-3 px-3">Zone</th>
                  <th className="py-3 px-3">Driving Dist</th>
                  <th className="py-3 px-3">Walking Dist</th>
                  <th className="py-3 px-3">Waste Area</th>
                  <th className="py-3 px-3">Latency</th>
                  <th className="py-3 px-3">Eligible</th>
                  <th className="py-3 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {(compareResult.comparison_table || []).map((row) => {
                  const isSelected = activeCompareAlgo === row.algorithm_key
                  return (
                    <tr
                      key={row.algorithm_key}
                      onClick={() => handleSelectCompareAlgo(row.algorithm_key)}
                      className={`cursor-pointer transition-colors ${isSelected ? 'bg-indigo-50/80 font-bold' : 'hover:bg-slate-50'
                        }`}
                    >
                      <td className="py-3 px-3 text-slate-900 flex items-center gap-2">
                        {isSelected && <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />}
                        <span>{row.algorithm_name}</span>
                      </td>
                      <td className="py-3 px-3 font-mono font-bold text-indigo-600">
                        {row.selected_slot_code}
                      </td>
                      <td className="py-3 px-3 text-slate-500 font-mono text-[11px]">
                        {row.zone_id || 'N/A'}
                      </td>
                      <td className="py-3 px-3 font-mono">{row.route_distance_meters.toFixed(1)} m</td>
                      <td className="py-3 px-3 font-mono">{row.walking_distance_meters.toFixed(1)} m</td>
                      <td className="py-3 px-3 font-mono">{row.capacity_waste_sqm.toFixed(2)} m²</td>
                      <td className="py-3 px-3 font-mono">{row.execution_duration_ms.toFixed(1)} ms</td>
                      <td className="py-3 px-3 text-slate-600">
                        {row.eligible_candidates} / {row.total_candidates}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            handleSelectCompareAlgo(row.algorithm_key)
                          }}
                          className={`text-[10px] px-2 py-1 rounded font-bold transition-all ${isSelected
                              ? 'bg-indigo-600 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                            }`}
                        >
                          {isSelected ? 'Viewing on Map' : 'Preview on Map'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Comparative Metrics Visual Bar Charts */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-slate-100">
            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
                Route Driving Distance (Lower is Better)
              </span>
              <div className="space-y-2">
                {(compareResult.comparison_table || []).map(r => (
                  <div key={r.algorithm_key} className="text-[11px]">
                    <div className="flex justify-between mb-0.5">
                      <span className="font-semibold text-slate-700">{r.algorithm_name}</span>
                      <span className="font-mono text-slate-500">{r.route_distance_meters.toFixed(1)}m</span>
                    </div>
                    <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-indigo-600 h-full rounded-full"
                        style={{ width: `${Math.min(100, (r.route_distance_meters / 100) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
                Footprint Waste (Lower is Better)
              </span>
              <div className="space-y-2">
                {(compareResult.comparison_table || []).map(r => (
                  <div key={r.algorithm_key} className="text-[11px]">
                    <div className="flex justify-between mb-0.5">
                      <span className="font-semibold text-slate-700">{r.algorithm_name}</span>
                      <span className="font-mono text-slate-500">{r.capacity_waste_sqm.toFixed(2)}m²</span>
                    </div>
                    <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-emerald-600 h-full rounded-full"
                        style={{ width: `${Math.min(100, (r.capacity_waste_sqm / 8) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-2">
                Execution Latency (Lower is Better)
              </span>
              <div className="space-y-2">
                {(compareResult.comparison_table || []).map(r => (
                  <div key={r.algorithm_key} className="text-[11px]">
                    <div className="flex justify-between mb-0.5">
                      <span className="font-semibold text-slate-700">{r.algorithm_name}</span>
                      <span className="font-mono text-slate-500">{r.execution_duration_ms.toFixed(1)}ms</span>
                    </div>
                    <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
                      <div
                        className="bg-amber-500 h-full rounded-full"
                        style={{ width: `${Math.min(100, (r.execution_duration_ms / 20) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Batch Simulation Results (Section 10) */}
      {activeTab === 'batch' && batchResult && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-5 animate-in fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Batch Optimization Results: {batchResult.scenario_preset ? batchResult.scenario_preset.replace(/_/g, ' ').toUpperCase() : 'HOSPITAL BATCH'}
              </h2>
              <p className="text-xs text-slate-500">
                Hungarian algorithm solved global multi-vehicle bipartite assignment problem in {batchResult.execution_duration_ms || batchResult.duration_ms || 0}ms.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="bg-emerald-50 text-emerald-800 border border-emerald-200 px-3 py-1.5 rounded-xl text-center">
                <span className="text-[10px] font-bold uppercase block">Success Rate</span>
                <span className="text-base font-black">
                  {batchResult.success_rate_pct !== undefined
                    ? batchResult.success_rate_pct
                    : (batchResult.total_vehicles ? Math.round(((batchResult.assigned_count || 0) / batchResult.total_vehicles) * 100) : 0)}%
                </span>
              </div>
              <div className="bg-indigo-50 text-indigo-800 border border-indigo-200 px-3 py-1.5 rounded-xl text-center">
                <span className="text-[10px] font-bold uppercase block">Assigned / Total</span>
                <span className="text-base font-black">{batchResult.assigned_count || 0} / {batchResult.total_vehicles || 0}</span>
              </div>
            </div>
          </div>

          {/* Assignments Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-500 text-[10px] uppercase font-bold border-b border-slate-200">
                  <th className="py-2.5 px-3">Plate</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Purpose</th>
                  <th className="py-2.5 px-3">Assigned Bay</th>
                  <th className="py-2.5 px-3">Zone</th>
                  <th className="py-2.5 px-3">Driving Dist</th>
                  <th className="py-2.5 px-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {((batchResult.decisions || batchResult.batch_result?.assignments) || []).map((dec, i) => (
                  <tr key={i} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-800">
                      {dec.vehicle_request?.registration_number || 'N/A'}
                    </td>
                    <td className="py-2.5 px-3">{dec.vehicle_request?.category || 'N/A'}</td>
                    <td className="py-2.5 px-3">
                      <span className={`text-[10px] px-2 py-0.5 rounded font-bold ${dec.vehicle_request?.purpose === 'AMBULANCE'
                          ? 'bg-rose-100 text-rose-800'
                          : dec.vehicle_request?.purpose === 'DOCTOR'
                            ? 'bg-purple-100 text-purple-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}>
                        {dec.vehicle_request?.purpose || 'GENERAL'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-indigo-600">
                      {dec.selected_slot ? dec.selected_slot.slot_code : 'UNASSIGNED'}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-500">
                      {dec.selected_slot?.zone_id || 'N/A'}
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      {dec.route ? `${dec.route.total_distance_meters.toFixed(1)}m` : 'N/A'}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {dec.success ? (
                        <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded">
                          Matched
                        </span>
                      ) : (
                        <span className="bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-bold px-2 py-0.5 rounded">
                          Unassigned
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Candidate Evaluation Table (Section 8.F) */}
      {singleDecision && (
        <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm space-y-4 animate-in fade-in">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Candidate Evaluation Matrix ({candidateList.length} Bays)
              </h2>
              <p className="text-xs text-slate-500">
                Inspect every evaluated bay, dimensional fit, and hospital policy rejection reasons.
              </p>
            </div>

            {/* Filter Tabs & Search */}
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  placeholder="Filter by slot/zone..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </div>

              <div className="flex bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                <button
                  onClick={() => setCandidateFilter('all')}
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-md transition-all ${candidateFilter === 'all' ? 'bg-white shadow-xs text-slate-900' : 'text-slate-500'
                    }`}
                >
                  All ({singleDecision.candidate_evaluations.length})
                </button>
                <button
                  onClick={() => setCandidateFilter('eligible')}
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-md transition-all ${candidateFilter === 'eligible' ? 'bg-white shadow-xs text-emerald-700' : 'text-slate-500'
                    }`}
                >
                  Eligible ({singleDecision.eligible_candidates})
                </button>
                <button
                  onClick={() => setCandidateFilter('rejected')}
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-md transition-all ${candidateFilter === 'rejected' ? 'bg-white shadow-xs text-rose-700' : 'text-slate-500'
                    }`}
                >
                  Rejected ({singleDecision.rejected_candidates})
                </button>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 bg-slate-50/95 backdrop-blur-sm z-10">
                <tr className="text-slate-500 text-[10px] uppercase font-bold border-b border-slate-200">
                  <th className="py-2.5 px-3">Rank</th>
                  <th className="py-2.5 px-3">Slot Code</th>
                  <th className="py-2.5 px-3">Zone</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Driving Dist</th>
                  <th className="py-2.5 px-3">Walking Dist</th>
                  <th className="py-2.5 px-3">Waste Area</th>
                  <th className="py-2.5 px-3">Total Score</th>
                  <th className="py-2.5 px-3">Compatibility & Reasons</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {candidateList.map((cand) => (
                  <tr
                    key={cand.slot_id}
                    onClick={() => setHighlightedSlotId(cand.slot_id)}
                    className={`cursor-pointer transition-colors ${cand.is_selected
                        ? 'bg-indigo-50/90 font-bold'
                        : 'hover:bg-slate-50'
                      }`}
                  >
                    <td className="py-2.5 px-3">
                      {cand.rank ? (
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${cand.rank === 1 ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-600'
                          }`}>
                          #{cand.rank}
                        </span>
                      ) : (
                        <span className="text-slate-400">-</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-900">
                      {cand.slot_code}
                      {cand.is_selected && (
                        <span className="ml-1.5 text-[9px] bg-indigo-600 text-white px-1.5 py-0.5 rounded">
                          SELECTED
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-slate-500 font-mono text-[11px]">{cand.zone_id}</td>
                    <td className="py-2.5 px-3">
                      <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                        {cand.parking_category}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono">{cand.route_distance_meters.toFixed(1)}m</td>
                    <td className="py-2.5 px-3 font-mono">{cand.walking_distance_meters.toFixed(1)}m</td>
                    <td className="py-2.5 px-3 font-mono">{cand.capacity_waste_sqm.toFixed(2)}m²</td>
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-700">
                      {cand.is_compatible ? cand.total_score.toFixed(2) : '-'}
                    </td>
                    <td className="py-2.5 px-3">
                      {cand.is_compatible ? (
                        <span className="text-emerald-700 font-semibold text-[11px] flex items-center gap-1">
                          <Check className="w-3.5 h-3.5 text-emerald-500" /> Compatible
                        </span>
                      ) : (
                        <div className="space-y-0.5">
                          {(cand?.rejection_reasons || []).map((r, idx) => (
                            <span
                              key={idx}
                              className="inline-block bg-rose-50 text-rose-700 border border-rose-200 text-[10px] font-semibold px-1.5 py-0.5 rounded mr-1"
                            >
                              {r ? r.split(':')[0] : 'Incompatible'}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

    </div>
  )
}
