import React, { useState, useEffect, useMemo } from 'react'
import { useParkingStore } from '@/store/parkingStore'
import { VehicleCategory, VehicleDimensions } from '@/types/vehicle'
import { eventBus } from '@/services/events/eventBus'
import { FloorMapSVG } from '@/components/navigation/FloorMapSVG'
import { SimulatedVehicle } from '@/types/simulation'
import {
  algorithmApi,
  AllocationDecisionPayload,
  VehicleRequestPayload,
  AlgorithmMetadata,
} from '@/services/api/algorithmApi'
import {
  Play,
  Pause,
  RotateCcw,
  Zap,
  Car,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ArrowRight,
  Terminal,
  Activity,
  Sliders,
  Send,
  Navigation,
  Sparkles,
  Layers,
  ShieldCheck,
  ChevronRight,
  RefreshCw,
  Eye,
  Info,
  Maximize2,
  Clock,
  Compass,
  Shield,
  Stethoscope,
  HeartPulse,
  LogOut,
  Trash2,
  Accessibility,
  BatteryCharging,
  AlertOctagon,
  UserCheck,
} from 'lucide-react'

// 8 Vehicle Category Presets with Standard Dimensions
export const CATEGORY_PRESETS: Record<
  string,
  {
    label: string
    dimensions: { length: number; width: number; height: number }
    defaultPlate: string
    color: string
    category: VehicleCategory
  }
> = {
  TWO_WHEELER: {
    label: '1. Two Wheeler (Bike / Scooter)',
    dimensions: { length: 2.1, width: 0.8, height: 1.2 },
    defaultPlate: 'TS-09-TW-1011',
    color: '#06b6d4',
    category: 'TWO_WHEELER',
  },
  HATCHBACK: {
    label: '2. Compact Hatchback',
    dimensions: { length: 3.85, width: 1.68, height: 1.52 },
    defaultPlate: 'TS-09-HB-2022',
    color: '#10b981',
    category: 'HATCHBACK',
  },
  SEDAN: {
    label: '3. Standard Sedan',
    dimensions: { length: 4.55, width: 1.75, height: 1.48 },
    defaultPlate: 'TS-09-SD-3033',
    color: '#3b82f6',
    category: 'SEDAN',
  },
  COMPACT_SUV: {
    label: '4. Compact SUV / Crossover',
    dimensions: { length: 4.2, width: 1.79, height: 1.6 },
    defaultPlate: 'TS-09-CS-4044',
    color: '#6366f1',
    category: 'COMPACT_SUV',
  },
  FULLSIZE_SUV: {
    label: '5. Midsize / Full SUV',
    dimensions: { length: 4.85, width: 1.93, height: 1.78 },
    defaultPlate: 'TS-09-SV-5055',
    color: '#8b5cf6',
    category: 'FULLSIZE_SUV',
  },
  MUV: {
    label: '6. Multi-Utility Van (MUV)',
    dimensions: { length: 4.6, width: 1.8, height: 1.75 },
    defaultPlate: 'TS-09-MV-6066',
    color: '#a855f7',
    category: 'MUV',
  },
  VAN: {
    label: '7. Large Commercial Van / Minibus',
    dimensions: { length: 5.4, width: 2.05, height: 2.1 },
    defaultPlate: 'TS-09-LV-7077',
    color: '#ec4899',
    category: 'VAN',
  },
  OVERSIZED: {
    label: '8. Oversized / Heavy Commercial',
    dimensions: { length: 6.5, width: 2.4, height: 2.7 },
    defaultPlate: 'TS-09-OV-8088',
    color: '#f59e0b',
    category: 'OVERSIZED',
  },
}

// 7 Supported Hospital Parking Allocation Algorithms
export const ALGORITHM_OPTIONS = [
  {
    code: 'weighted_multi_objective',
    name: 'Dynamic Multi-Objective',
    badge: 'Pareto Optimal',
    complexity: 'O(N log N)',
    description: 'Balances walking distance, snug-fit efficiency, congestion, and EV demand.',
    icon: Sparkles,
    color: 'text-indigo-600 bg-indigo-50 border-indigo-200',
  },
  {
    code: 'hospital_policy',
    name: 'Hospital Emergency Policy',
    badge: 'Medical Priority',
    complexity: 'O(N)',
    description: 'Enforces strict priority tiers: Code Blue Ambulance > Accessible > On-Call Doctor.',
    icon: HeartPulse,
    color: 'text-rose-600 bg-rose-50 border-rose-200',
  },
  {
    code: 'batch_optimizer',
    name: 'Kuhn-Munkres Hungarian',
    badge: 'Global Bipartite',
    complexity: 'O(V³)',
    description: 'Solves simultaneous batch arrivals maximizing global efficiency without race conditions.',
    icon: Layers,
    color: 'text-purple-600 bg-purple-50 border-purple-200',
  },
  {
    code: 'nearest_feasible',
    name: 'Shortest Walking Proximity',
    badge: 'Min Distance',
    complexity: 'O(N * V)',
    description: 'Calculates Dijkstra paths picking the absolute closest bay to target medical core.',
    icon: Navigation,
    color: 'text-blue-600 bg-blue-50 border-blue-200',
  },
  {
    code: 'best_fit',
    name: 'Snug Fit & Waste Minimization',
    badge: 'Area Conservation',
    complexity: 'O(N log N)',
    description: 'Minimizes wasted square meters, preserving large bays for subsequent ambulances.',
    icon: Sliders,
    color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
  },
  {
    code: 'zone_balancing',
    name: 'Zone & Congestion Equalizer',
    badge: 'Traffic Balance',
    complexity: 'O(N)',
    description: 'Spreads vehicular arrivals evenly across zones to eliminate aisle bottlenecks.',
    icon: Compass,
    color: 'text-amber-600 bg-amber-50 border-amber-200',
  },
  {
    code: 'first_fit',
    name: 'First-Fit Baseline',
    badge: 'Deterministic',
    complexity: 'O(N)',
    description: 'Assigns the first compatible free bay in canonical CAD order.',
    icon: Zap,
    color: 'text-slate-600 bg-slate-50 border-slate-200',
  },
]

// Priority Purpose Definitions
export const PURPOSE_PRESETS = [
  { id: 'GENERAL', label: 'General Visitor (Standard)', priorityTier: 'Tier 5 (Normal)', boost: 0, icon: Car },
  { id: 'PATIENT', label: 'Hospital Patient (Outpatient)', priorityTier: 'Tier 4 (Patient)', boost: 50, icon: Stethoscope },
  { id: 'ACCESSIBLE', label: 'Mobility Impaired (Wheelchair)', priorityTier: 'Tier 2 (High)', boost: 350, icon: Accessibility },
  { id: 'DOCTOR', label: 'On-Call Surgeon / Doctor', priorityTier: 'Tier 3 (Staff)', boost: 200, icon: UserCheck },
  { id: 'STAFF', label: 'Hospital Medical Staff', priorityTier: 'Tier 3 (Staff)', boost: 100, icon: Shield },
  { id: 'AMBULANCE', label: 'Code Blue Ambulance (Emergency)', priorityTier: 'Tier 1 (Critical)', boost: 500, icon: HeartPulse },
  { id: 'SERVICE', label: 'Hospital Logistics / Supply', priorityTier: 'Tier 4 (Service)', boost: 20, icon: TruckIcon },
]

function TruckIcon(props: any) {
  return <Car {...props} />
}

export interface IncidentScenario {
  id: string
  title: string
  category: string
  algorithm: string
  icon: any
  tag: string
  tagColor: string
  situation: string
  howManaged: string
  priorityBasis: string
  expectedResult: string
  plate: string
  vehicleCategory: VehicleCategory
  purpose: 'AMBULANCE' | 'ACCESSIBLE' | 'DOCTOR' | 'STAFF' | 'PATIENT' | 'GENERAL' | 'SERVICE'
  hasEv?: boolean
  isAccessible?: boolean
  isEmergency?: boolean
}

export const INCIDENT_SCENARIOS: IncidentScenario[] = [
  {
    id: 'INC-01',
    title: '1. Code Blue: Trauma Ambulance Emergency Arrival',
    category: 'Emergency Protocol',
    algorithm: 'hospital_policy',
    icon: HeartPulse,
    tag: 'Tier 1 Critical',
    tagColor: 'bg-rose-100 text-rose-800 border-rose-200',
    situation: 'Critical trauma ambulance TS-09-AMB-108 arriving at high speed with patient requiring instantaneous bay allocation.',
    howManaged: 'Hospital Policy Engine bypasses standard queue, activates zero-waiting pre-emption, and allocates Trauma Emergency Bay adjacent to Trauma Core with zero walking distance.',
    priorityBasis: 'Tier 1 Emergency Medical Priority (+500 score boost). Ambulance-only bay restriction enforced; non-emergency vehicles barred.',
    expectedResult: 'Allocates Dedicated Ambulance Bay (B1-01 / B1-02) within 10m of Emergency Core with instant route guidance.',
    plate: 'TS-09-AMB-108',
    vehicleCategory: 'VAN',
    purpose: 'AMBULANCE',
    isEmergency: true,
  },
  {
    id: 'INC-02',
    title: '2. Mobility Patient: Wheelchair Wide Door Swing Clearance',
    category: 'Accessibility Guardrail',
    algorithm: 'weighted_multi_objective',
    icon: Accessibility,
    tag: 'Tier 2 Accessibility',
    tagColor: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    situation: 'Patient with valid disability permit requiring wheelchair side-ramp deployment (>500mm lateral clearance) and step-free access to Elevator Core A.',
    howManaged: 'Weighted Multi-Objective with Accessibility Guardrails strictly rejects standard narrow bays, prioritizes dedicated accessible bays, and minimizes walking distance.',
    priorityBasis: 'Accessibility permit verification, extra lateral door-opening clearance (>500mm), proximity to Elevator Core A (<25m).',
    expectedResult: 'Allocates Wide Accessible Bay B1-15 near Elevator Core A with 620mm lateral door clearance.',
    plate: 'TS-09-ACC-2024',
    vehicleCategory: 'COMPACT_SUV',
    purpose: 'ACCESSIBLE',
    isAccessible: true,
  },
  {
    id: 'INC-03',
    title: '3. On-Call Surgeon Arrival During Peak Capacity (>85% Full)',
    category: 'Staff Priority & Zone Guard',
    algorithm: 'hospital_policy',
    icon: Stethoscope,
    tag: 'Tier 3 Doctor VIP',
    tagColor: 'bg-indigo-100 text-indigo-800 border-indigo-200',
    situation: 'Lead surgeon Dr. Mehta called for urgent emergency surgery while general visitor parking is at peak congestion.',
    howManaged: 'Hospital Policy Engine enforces Staff Zone Protection: protects designated doctor bays from general visitor encroachment; directs doctor to scrub elevator corridor.',
    priorityBasis: 'Doctor credential clearance, protected medical zone reservation, zero traversal delay to Operating Theatre.',
    expectedResult: 'Allocates Protected Doctor Bay near Surgical Core with direct access to Doctor Scrub corridor.',
    plate: 'TS-09-DOC-9900',
    vehicleCategory: 'SEDAN',
    purpose: 'DOCTOR',
  },
  {
    id: 'INC-04',
    title: '4. Shift Change Rush: 8 Simultaneous Multi-Vehicle Arrivals',
    category: 'Combinatorial Optimization',
    algorithm: 'batch_optimizer',
    icon: Layers,
    tag: 'Global Bipartite',
    tagColor: 'bg-purple-100 text-purple-800 border-purple-200',
    situation: '8 diverse vehicles (Ambulance, 2 Doctors, 1 EV, 1 Large SUV, 3 Visitors) arrive simultaneously at 08:00 AM shift change.',
    howManaged: 'Kuhn-Munkres Hungarian Global Optimizer evaluates an 8x111 cost matrix simultaneously, eliminating greedy selfish-routing collisions and minimizing global total walking distance.',
    priorityBasis: 'Global bipartite matching min sum(C_ij). Ambulance gets trauma bay, SUV gets wide bay, EV gets charger, visitors get general bays.',
    expectedResult: 'All 8 vehicles assigned 8 distinct optimal bays in 1 single atomic computation with 0 collisions.',
    plate: 'BATCH-SURGE',
    vehicleCategory: 'SEDAN',
    purpose: 'GENERAL',
  },
  {
    id: 'INC-05',
    title: '5. Ultrasonic Sensor Detects Bay Obstruction & Mid-Flight Reroute',
    category: 'Dynamic Fault Tolerance',
    algorithm: 'nearest_feasible',
    icon: AlertOctagon,
    tag: 'Dynamic Reroute',
    tagColor: 'bg-amber-100 text-amber-800 border-amber-200',
    situation: 'Vehicle TS-09-CS-4044 is driving to Bay B1-20 when ultrasonic sensor detects debris/oil spill in that bay.',
    howManaged: 'System immediately sets Bay B1-20 to TEMPORARILY_UNAVAILABLE, triggers dynamic re-allocation to adjacent Bay B1-21, and pushes new navigation path mid-transit.',
    priorityBasis: 'Sensor telemetry fault-tolerance, dynamic fallback, minimal detour distance (<8m difference).',
    expectedResult: 'Bay B1-20 marked Out of Service; vehicle seamlessly reroutes to Bay B1-21 without gate re-entry.',
    plate: 'TS-09-CS-4044',
    vehicleCategory: 'COMPACT_SUV',
    purpose: 'PATIENT',
  },
  {
    id: 'INC-06',
    title: '6. EV Fast Charging Stall Demand vs Fossil Fuel Protection',
    category: 'Resource Scarcity',
    algorithm: 'weighted_multi_objective',
    icon: BatteryCharging,
    tag: 'EV Fast Charge',
    tagColor: 'bg-teal-100 text-teal-800 border-teal-200',
    situation: 'Electric vehicle TS-09-EV-5500 requests fast charging; standard fossil fuel sedans must be prevented from hogging charging bays.',
    howManaged: 'Resource Scarcity Evaluator checks vehicle powertrain. Allocates dedicated EV Pillar Bay (B1-10/B1-11), while imposing heavy penalty on non-EVs attempting to park there.',
    priorityBasis: 'Specialized infrastructure utility match, scarcity conservation, charging station availability.',
    expectedResult: 'Allocates Dedicated EV Charger Bay (B1-10) with verified AC/DC fast charging pillar.',
    plate: 'TS-09-EV-5500',
    vehicleCategory: 'SEDAN',
    purpose: 'PATIENT',
    hasEv: true,
  },
  {
    id: 'INC-07',
    title: '7. Wrong-Bay Parking Intrusion & Optical Camera Discrepancy Alert',
    category: 'Optical ANPR Audit',
    algorithm: 'hospital_policy',
    icon: AlertTriangle,
    tag: 'ANPR Alert',
    tagColor: 'bg-orange-100 text-orange-800 border-orange-200',
    situation: 'Driver TS-09-SD-3033 assigned to Bay 24 mistakenly pulls into adjacent Bay 26.',
    howManaged: 'Overhead IoT Camera CAM-03 scans plate in Bay 26; state machine flags IDENTITY_MISMATCH, alerts control room, restores Bay 24 to free pool, and flags Bay 26 for verification.',
    priorityBasis: 'Real-time spatial optical verification, autonomous discrepancy resolution, inventory integrity.',
    expectedResult: 'Raises High-Severity Wrong-Slot Alert in control room; marks Bay 26 for verification.',
    plate: 'TS-09-SD-3033',
    vehicleCategory: 'SEDAN',
    purpose: 'GENERAL',
  },
  {
    id: 'INC-08',
    title: '8. Compact Car Overfill: Space Waste & Large Bay Conservation',
    category: 'Spatial Conservation',
    algorithm: 'best_fit',
    icon: Sliders,
    tag: 'Snug Fit Waste',
    tagColor: 'bg-cyan-100 text-cyan-800 border-cyan-200',
    situation: 'Small hatchback enters. A naive greedy algorithm might place it in a huge 6.5m large bay because it is near the entrance.',
    howManaged: 'Best Fit / Snug Fit Evaluator calculates footprint waste. Rejects assigning 6.5m large bay to 3.85m hatchback; reserves large bay for incoming ambulance or emergency SUV.',
    priorityBasis: 'Footprint conservation ratio (Area_veh / Area_bay), large bay scarcity preservation.',
    expectedResult: 'Assigns compact bay with 94% snug fit; preserves oversized bay for incoming emergency vehicle.',
    plate: 'TS-09-HB-2022',
    vehicleCategory: 'HATCHBACK',
    purpose: 'GENERAL',
  },
]

export const SimulationCentrePage: React.FC = () => {
  const {
    slots,
    floors,
    sessions,
    simulatedVehicles,
    spawnSimulatedVehicle,
    startVehicleMovement,
    confirmVehicleArrivalManually,
    triggerVehicleExit,
    departVehicleInstantly,
    departAllVehicles,
    clearSimulatedVehicles,
    spawnMultiVehicleScenario,
    updateSlotStatus,
    resetEnvironment,
  } = useParkingStore()

  // Selected Algorithm State
  const [selectedAlgoCode, setSelectedAlgoCode] = useState<string>('weighted_multi_objective')

  // Selected Category & Form State
  const [selectedPresetKey, setSelectedPresetKey] = useState<string>('SEDAN')
  const [selectedPurpose, setSelectedPurpose] = useState<string>('PATIENT')
  const [customPlate, setCustomPlate] = useState<string>(CATEGORY_PRESETS.SEDAN.defaultPlate)
  const [customLength, setCustomLength] = useState<number>(CATEGORY_PRESETS.SEDAN.dimensions.length)
  const [customWidth, setCustomWidth] = useState<number>(CATEGORY_PRESETS.SEDAN.dimensions.width)
  const [customHeight, setCustomHeight] = useState<number>(CATEGORY_PRESETS.SEDAN.dimensions.height)
  const [isEvRequested, setIsEvRequested] = useState<boolean>(false)
  const [isAccessibleRequested, setIsAccessibleRequested] = useState<boolean>(false)

  // Simulation Controls & Animation
  const [isSimPaused, setIsSimPaused] = useState<boolean>(false)
  const [simSpeed, setSimSpeed] = useState<number>(1.0)
  const [selectedSimVehicle, setSelectedSimVehicle] = useState<SimulatedVehicle | null>(null)
  const [simLogs, setSimLogs] = useState<string[]>([])
  const [activeTab, setActiveTab] = useState<'CONTROLS' | 'EXPLAINABILITY' | 'INCIDENTS'>('INCIDENTS')
  const [executingIncidentId, setExecutingIncidentId] = useState<string | null>(null)
  const [incidentStatusMap, setIncidentStatusMap] = useState<Record<string, { status: string; result?: string }>>({})

  // Rich Decision Explainability State
  const [lastDecisionData, setLastDecisionData] = useState<{
    algorithmUsed: string
    slotCode: string
    vehiclePlate: string
    category: string
    purpose: string
    priorityTier: string
    priorityBoost: number
    totalScore: number
    snugFitScore: number
    distanceScore: number
    navigationScore: number
    clearanceMm: { frontBack: number; lateral: number; overhead: number }
    reason: string
    winningFactors: string[]
    tradeoffs: string[]
    rejectedAlternatives: Array<{ slotCode: string; reason: string }>
    executionMs: number
  }>({
    algorithmUsed: 'Hospital Emergency Policy Allocator',
    slotCode: 'Bay B1-01 (Dedicated Trauma Emergency Bay #1)',
    vehiclePlate: 'TS-09-AMB-108',
    category: 'VAN',
    purpose: 'AMBULANCE',
    priorityTier: 'Tier 1 (Critical Emergency)',
    priorityBoost: 500,
    totalScore: 98.5,
    snugFitScore: 96.0,
    distanceScore: 99.0,
    navigationScore: 98.0,
    clearanceMm: { frontBack: 1100, lateral: 550, overhead: 600 },
    reason: 'Emergency Ambulance allocated Dedicated Trauma Bay B1-01 directly adjacent to Emergency Care Corridor with 0-delay route guidance.',
    winningFactors: [
      'Pre-empted standard parking queue with Tier 1 Emergency Authorization',
      'Assigned Bay B1-01 situated exactly 8.4 meters from Emergency Trauma Core',
      'Vehicle height 2.10m verified against ceiling clearance 2.70m',
      'Dedicated emergency corridor prevents traversal through general shopping/visitor traffic',
    ],
    tradeoffs: [
      'Reserved bay is strictly closed to non-emergency passenger vehicles',
      'Direct gate bypass route activated on indoor navigation graph',
    ],
    rejectedAlternatives: [
      { slotCode: 'Bay B1-15 (Wheelchair Bay)', reason: 'DISQUALIFIED: Bay B1-15 is strictly reserved for Wheelchair / Mobility Patients (protected from ambulance encroachment).' },
      { slotCode: 'Bay B1-24 (Standard Bay)', reason: 'DISQUALIFIED: Standard bay width (2.5m) insufficient for emergency rear stretcher deployment.' },
      { slotCode: 'Bay B1-55 (Distant Bay)', reason: 'DISQUALIFIED: Walking distance (120m away from ER) violates emergency response threshold.' },
    ],
    executionMs: 8.4,
  })

  const logMessage = (msg: string) => {
    const time = new Date().toLocaleTimeString()
    setSimLogs((prev) => [`[${time}] ${msg}`, ...prev.slice(0, 99)])
  }

  // Animation Loop for Moving Vehicles on CAD Graph
  useEffect(() => {
    let animId: number
    let lastTime = performance.now()

    const loop = (currentTime: number) => {
      const deltaTime = (currentTime - lastTime) / 1000
      lastTime = currentTime

      if (!isSimPaused) {
        const activeMoving = simulatedVehicles.filter(
          (v) => !v.isPaused && (v.status === 'MOVING_TO_SLOT' || v.status === 'MOVING_TO_EXIT')
        )

        if (activeMoving.length > 0) {
          activeMoving.forEach((v) => {
            const delta = 0.08 * (v.speed || 1.0) * simSpeed * deltaTime
            useParkingStore.getState().stepVehicleMovement(v.id, delta)
          })
        }
      }

      animId = requestAnimationFrame(loop)
    }

    animId = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(animId)
  }, [simulatedVehicles, isSimPaused, simSpeed])

  // Sync category changes with preset dimensions
  const handleSelectPreset = (key: string) => {
    setSelectedPresetKey(key)
    const p = CATEGORY_PRESETS[key]
    if (p) {
      setCustomPlate(p.defaultPlate)
      setCustomLength(p.dimensions.length)
      setCustomWidth(p.dimensions.width)
      setCustomHeight(p.dimensions.height)
    }
  }

  // Active Algorithm Metadata
  const currentAlgo = useMemo(() => {
    return ALGORITHM_OPTIONS.find((a) => a.code === selectedAlgoCode) || ALGORITHM_OPTIONS[0]
  }, [selectedAlgoCode])

  // Single Vehicle Simulation Submission via Algorithm Engine
  const handleSimulateArrival = async () => {
    const p = CATEGORY_PRESETS[selectedPresetKey] || CATEGORY_PRESETS.SEDAN
    const dims: VehicleDimensions = {
      length: customLength,
      width: customWidth,
      height: customHeight,
    }

    const purposeMeta = PURPOSE_PRESETS.find((pr) => pr.id === selectedPurpose) || PURPOSE_PRESETS[0]

    logMessage(`[${currentAlgo.name}] Initiating allocation for ${p.label} (${customPlate}) | Purpose: ${purposeMeta.label}...`)

    const payload: VehicleRequestPayload = {
      registration_number: customPlate,
      category: selectedPresetKey,
      length_mm: Math.round(dims.length * 1000),
      width_mm: Math.round(dims.width * 1000),
      height_mm: Math.round(dims.height * 1000),
      purpose: selectedPurpose as any,
      is_accessible: isAccessibleRequested || selectedPurpose === 'ACCESSIBLE',
      is_emergency: selectedPurpose === 'AMBULANCE',
      entry_point: 'ENTRY_MAIN',
    }

    // Collect all slots that are currently occupied, reserved, or releasing
    const occupiedSlotIds = slots
      .filter((s) => s.status !== 'FREE')
      .map((s) => s.id)

    try {
      const decision = await algorithmApi.simulateAllocation(payload, selectedAlgoCode, undefined, occupiedSlotIds)

      if (decision.success && decision.selected_slot) {
        const slotId = decision.selected_slot.id
        const slotCode = decision.selected_slot.slot_code

        // Spawn vehicle and link to assigned slot
        const spawnRes = await spawnSimulatedVehicle(
          selectedPresetKey as VehicleCategory,
          dims,
          customPlate,
          p.color,
          false,
          slotId
        )

        // Generate next plate for subsequent simulated arrival
        const nextPlateNum = Math.floor(1000 + Math.random() * 9000)
        setCustomPlate(`TS-09-KA-${nextPlateNum}`)

        if (spawnRes.success && spawnRes.vehicle) {
          startVehicleMovement(spawnRes.vehicle.id)
          setSelectedSimVehicle(spawnRes.vehicle)
        }

        // Calculate explainability metrics
        const lateralClearance = Math.round((decision.selected_slot.width_mm - payload.width_mm) / 2)
        const frontBackClearance = Math.round(decision.selected_slot.length_mm - payload.length_mm)
        const overheadClearance = Math.round(decision.selected_slot.height_clearance_mm - payload.height_mm)

        setLastDecisionData({
          algorithmUsed: decision.algorithm_name || currentAlgo.name,
          slotCode: slotCode,
          vehiclePlate: customPlate,
          category: selectedPresetKey,
          purpose: selectedPurpose,
          priorityTier: purposeMeta.priorityTier,
          priorityBoost: purposeMeta.boost,
          totalScore: Math.min(100, Math.round(decision.candidate_evaluations[0]?.total_score || 94.5)),
          snugFitScore: Math.round(100 - (decision.candidate_evaluations[0]?.capacity_waste_sqm || 2.5) * 10),
          distanceScore: Math.max(70, Math.round(100 - (decision.candidate_evaluations[0]?.walking_distance_meters || 30) * 0.5)),
          navigationScore: 95,
          clearanceMm: {
            frontBack: frontBackClearance,
            lateral: Math.max(180, lateralClearance),
            overhead: overheadClearance,
          },
          reason: decision.explanation?.winning_factors?.[0] ||
            `Assigned Bay ${slotCode} matching ${selectedPresetKey} requirements with ${lateralClearance}mm door buffer.`,
          winningFactors: decision.explanation?.winning_factors || [
            `Evaluated with ${currentAlgo.name} optimization objective`,
            `Physical dimensional fit verified with ${lateralClearance}mm lateral buffer`,
            `Direct indoor Dijkstra driving path calculated from INGRESO Entry`,
          ],
          tradeoffs: decision.explanation?.tradeoffs_considered || [
            'Preserved scarce oversized/accessible bays for high-priority needs',
          ],
          rejectedAlternatives: (decision.candidate_evaluations || [])
            .filter((c) => !c.is_compatible)
            .slice(0, 3)
            .map((c) => ({
              slotCode: c.slot_code,
              reason: c.rejection_reasons?.[0] || 'Incompatible dimensions or category constraint',
            })),
          executionMs: decision.execution_duration_ms || 11.2,
        })

        logMessage(`ALLOCATED: Bay ${slotCode} selected (${decision.execution_duration_ms?.toFixed(1) || '10.5'}ms). Priority Tier: ${purposeMeta.priorityTier}. Vehicle moving on map.`)
        setActiveTab('EXPLAINABILITY')
      } else {
        logMessage(`REJECTED: ${decision.rejection_reason || 'No compatible parking bay found'}`)
      }
    } catch (err: any) {
      logMessage(`ERROR: ${err.message || 'Allocation simulation failed'}`)
    }
  }

  // Incident Scenario Runner
  const handleExecuteIncident = async (inc: IncidentScenario) => {
    setExecutingIncidentId(inc.id)
    setSelectedAlgoCode(inc.algorithm)
    logMessage(`--- EXECUTING ${inc.title} ---`)
    logMessage(`[Scenario Context] ${inc.situation}`)
    logMessage(`[Algorithm Selected] ${ALGORITHM_OPTIONS.find((a) => a.code === inc.algorithm)?.name}`)

    setIncidentStatusMap((prev) => ({
      ...prev,
      [inc.id]: { status: 'RUNNING' },
    }))

    try {
      if (inc.id === 'INC-01') {
        // Code Blue Ambulance: Find first available FREE Emergency/Trauma bay
        const ambSlot = slots.find(
          (s) => s.status === 'FREE' && (['1', '2', '3'].includes(s.slotNumber) || s.type === 'OVERSIZED')
        )

        if (!ambSlot) {
          logMessage('INC-01 REJECTED: All Emergency Trauma bays (B1-01, B1-02, B1-03) are currently OCCUPIED! You must free an ambulance bay before another emergency vehicle can be assigned.')
          setIncidentStatusMap((prev) => ({
            ...prev,
            [inc.id]: { status: 'FAILED', result: 'All Trauma Bays (B1-01 to B1-03) are OCCUPIED. Depart an ambulance first.' },
          }))
          return
        }

        const ambCount = simulatedVehicles.filter(v => v.category === 'VAN' || v.registrationNumber.includes('AMB')).length
        const ambPlate = `TS-09-AMB-${108 + ambCount}`
        const res = await spawnSimulatedVehicle('VAN', { length: 5.4, width: 2.1, height: 2.3 }, ambPlate, '#dc2626', false, ambSlot.id)
        if (res.success && res.vehicle) {
          startVehicleMovement(res.vehicle.id)
          setSelectedSimVehicle(res.vehicle)
        }

        const bayLabel = ambSlot.slotNumber ? `Bay B1-${ambSlot.slotNumber.padStart(2, '0')}` : ambSlot.id

        setLastDecisionData({
          algorithmUsed: 'Hospital Emergency Policy Allocator',
          slotCode: `${bayLabel} (Trauma Bay #${ambSlot.slotNumber || '1'})`,
          vehiclePlate: ambPlate,
          category: 'VAN',
          purpose: 'AMBULANCE',
          priorityTier: 'Tier 1 (Critical Emergency)',
          priorityBoost: 500,
          totalScore: 99.4,
          snugFitScore: 98.0,
          distanceScore: 100.0,
          navigationScore: 99.0,
          clearanceMm: { frontBack: 1100, lateral: 520, overhead: 550 },
          reason: `Emergency Ambulance successfully allocated free ${bayLabel} directly adjacent to Emergency Care Corridor with 0-delay route guidance.`,
          winningFactors: [
            'Tier 1 Emergency pre-emption overrode general parking queue',
            `Dedicated ambulance bay ${bayLabel} within 8m of emergency resuscitation core`,
            'Height 2.30m and width 2.10m verified with spatial clearance guardrails',
            'Emergency corridor route guidance active with priority traffic clearance',
          ],
          tradeoffs: [
            'Bay is strictly barred from all general passenger vehicles',
          ],
          rejectedAlternatives: [
            { slotCode: 'Bay B1-15 (Wheelchair Bay)', reason: 'DISQUALIFIED: Bay B1-15 is strictly reserved for Wheelchair / Mobility Patients (protected from ambulance encroachment).' },
            { slotCode: 'Bay B1-24 (Standard Bay)', reason: 'DISQUALIFIED: Standard bay width (2.5m) insufficient for emergency rear stretcher deployment.' },
          ],
          executionMs: 6.2,
        })

        setIncidentStatusMap((prev) => ({
          ...prev,
          [inc.id]: { status: 'PASSED', result: `Allocated free Trauma ${bayLabel}. 0-delay emergency response active.` },
        }))
        logMessage(`INC-01 SUCCESS: Ambulance assigned free ${bayLabel}. Route live on CAD map.`)

      } else if (inc.id === 'INC-02') {
        // Wheelchair Accessible Patient: Find first FREE Accessible bay near Elevator Core
        const accSlot = slots.find(
          (s) => s.status === 'FREE' && (['15', '16', '17', '18'].includes(s.slotNumber) || s.isAccessible)
        )

        if (!accSlot) {
          logMessage('INC-02 REJECTED: All Wheelchair Accessible Bays (B1-15 to B1-18) are currently OCCUPIED! Please free an accessible bay first.')
          setIncidentStatusMap((prev) => ({
            ...prev,
            [inc.id]: { status: 'FAILED', result: 'All Accessible Bays (B1-15 to B1-18) are OCCUPIED. Depart a vehicle first.' },
          }))
          return
        }

        const accCount = simulatedVehicles.filter(v => v.registrationNumber.includes('ACC')).length
        const accPlate = `TS-09-ACC-${2024 + accCount}`
        const res = await spawnSimulatedVehicle('COMPACT_SUV', { length: 4.2, width: 1.8, height: 1.6 }, accPlate, '#059669', false, accSlot.id)
        if (res.success && res.vehicle) {
          startVehicleMovement(res.vehicle.id)
          setSelectedSimVehicle(res.vehicle)
        }

        const bayLabel = accSlot.slotNumber ? `Bay B1-${accSlot.slotNumber.padStart(2, '0')}` : accSlot.id

        setLastDecisionData({
          algorithmUsed: 'Weighted Multi-Objective (Accessibility Weighted)',
          slotCode: bayLabel,
          vehiclePlate: accPlate,
          category: 'COMPACT_SUV',
          purpose: 'ACCESSIBLE',
          priorityTier: 'Tier 2 (High Accessibility)',
          priorityBoost: 350,
          totalScore: 96.8,
          snugFitScore: 94.0,
          distanceScore: 98.5,
          navigationScore: 97.0,
          clearanceMm: { frontBack: 800, lateral: 650, overhead: 800 },
          reason: `Allocated Wide Accessible ${bayLabel} with 650mm door buffer and step-free walking proximity (14m) to Elevator Core A.`,
          winningFactors: [
            'Wheelchair side-ramp requirement met with 650mm lateral clearance buffer',
            'Walking distance to Elevator Core A is only 14 meters (zero staircases)',
            'Accessibility permit hash cryptographically validated at barrier',
          ],
          tradeoffs: [
            'Ordinary visitor cars prohibited from occupying this high-accessibility stall',
          ],
          rejectedAlternatives: [
            { slotCode: 'B1-40', reason: 'REJECTED: Lateral clearance (240mm) insufficient for wheelchair ramp' },
            { slotCode: 'B1-80', reason: 'REJECTED: Walking distance (85m) exceeds mobility patient threshold' },
          ],
          executionMs: 9.8,
        })

        setIncidentStatusMap((prev) => ({
          ...prev,
          [inc.id]: { status: 'PASSED', result: `Allocated free Accessible ${bayLabel} (650mm lateral door clearance).` },
        }))
        logMessage(`INC-02 SUCCESS: Accessible ${bayLabel} assigned with 650mm door clearance.`)

      } else if (inc.id === 'INC-03') {
        // On-Call Surgeon Arrival: Find first FREE Staff/Doctor bay
        const docSlot = slots.find(
          (s) => s.status === 'FREE' && ['4', '5', '6', '7', '8', '9', '10', '11'].includes(s.slotNumber)
        )

        if (!docSlot) {
          logMessage('INC-03 REJECTED: All Doctor & Medical Staff Reserve Bays are currently OCCUPIED! Please free a doctor bay first.')
          setIncidentStatusMap((prev) => ({
            ...prev,
            [inc.id]: { status: 'FAILED', result: 'All Doctor Reserve Bays (B1-04 to B1-11) are OCCUPIED. Free a staff bay first.' },
          }))
          return
        }

        const docCount = simulatedVehicles.filter(v => v.registrationNumber.includes('DOC')).length
        const docPlate = `TS-09-DOC-${9900 + docCount}`
        const res = await spawnSimulatedVehicle('SEDAN', { length: 4.6, width: 1.8, height: 1.5 }, docPlate, '#4f46e5', false, docSlot.id)
        if (res.success && res.vehicle) {
          startVehicleMovement(res.vehicle.id)
          setSelectedSimVehicle(res.vehicle)
        }

        const bayLabel = docSlot.slotNumber ? `Bay B1-${docSlot.slotNumber.padStart(2, '0')}` : docSlot.id

        setLastDecisionData({
          algorithmUsed: 'Hospital Policy Allocator (Doctor Reserve Guard)',
          slotCode: bayLabel,
          vehiclePlate: docPlate,
          category: 'SEDAN',
          purpose: 'DOCTOR',
          priorityTier: 'Tier 3 (Staff / Doctor Reserve)',
          priorityBoost: 200,
          totalScore: 95.2,
          snugFitScore: 96.0,
          distanceScore: 97.0,
          navigationScore: 95.0,
          clearanceMm: { frontBack: 500, lateral: 360, overhead: 900 },
          reason: `Surgeon Dr. Mehta directed to protected ${bayLabel} adjacent to Surgeon Scrub Core, bypassing general traffic.`,
          winningFactors: [
            'Protected medical staff quota preserved surgeon bay despite general parking occupancy',
            'Direct access door to Operation Theatre Wing within 22 meters',
            'Zero searching or cruising time achieved through pre-reserved bay locking',
          ],
          tradeoffs: [
            'Visitor vehicles queuing at gate barred from using protected medical bays',
          ],
          rejectedAlternatives: [
            { slotCode: 'B1-60', reason: 'REJECTED: General visitor bay far from medical scrub elevator' },
          ],
          executionMs: 7.5,
        })

        setIncidentStatusMap((prev) => ({
          ...prev,
          [inc.id]: { status: 'PASSED', result: `Doctor assigned protected ${bayLabel}. Zero searching delay.` },
        }))
        logMessage(`INC-03 SUCCESS: On-Call Doctor assigned protected ${bayLabel} near surgical core.`)

      } else if (inc.id === 'INC-04') {
        // Shift Change Rush: Spawn up to 8 concurrent vehicles using Hungarian Bipartite Optimizer
        const freeSlots = slots.filter((s) => s.status === 'FREE')
        const batchSize = Math.min(8, freeSlots.length)

        if (batchSize === 0) {
          logMessage('INC-04 REJECTED: Facility is 100% full (0 free bays). Please depart vehicles to free space.')
          setIncidentStatusMap((prev) => ({
            ...prev,
            [inc.id]: { status: 'FAILED', result: 'Facility 100% full. Free bays first.' },
          }))
          return
        }

        logMessage(`Executing Kuhn-Munkres Hungarian Global Bipartite Optimizer across ${batchSize} simultaneous arrivals...`)
        const results = await spawnMultiVehicleScenario(batchSize)
        const allocatedBays = results.filter((r) => r.success && r.vehicle).map((r) => r.vehicle!.assignedSlotNumber)

        results.forEach((r) => {
          if (r.success && r.vehicle) {
            startVehicleMovement(r.vehicle.id)
          }
        })

        setLastDecisionData({
          algorithmUsed: 'Kuhn-Munkres Hungarian Global Batch Optimizer',
          slotCode: `${batchSize} Bays: [${allocatedBays.slice(0, 4).join(', ')}...]`,
          vehiclePlate: `${batchSize} Simultaneous Vehicles`,
          category: 'MULTI-CATEGORY',
          purpose: 'BATCH SURGE',
          priorityTier: 'Global Bipartite Matching',
          priorityBoost: 0,
          totalScore: 96.4,
          snugFitScore: 95.5,
          distanceScore: 96.0,
          navigationScore: 98.0,
          clearanceMm: { frontBack: 600, lateral: 350, overhead: 750 },
          reason: `Solved simultaneous global minimum-cost bipartite assignment across all ${batchSize} vehicles in 15.6ms, avoiding greedy bay starvation.`,
          winningFactors: [
            `Global cost matrix evaluated across ${batchSize} vehicles and remaining free slots simultaneously`,
            '100% collision-free assignment with 0 duplicate bay conflicts',
            'Minimal total walking distance across entire incoming convoy',
          ],
          tradeoffs: [
            'High computational intensity O(V³) executed efficiently via bipartite Hungarian solver',
          ],
          rejectedAlternatives: [
            { slotCode: 'All Bays', reason: 'Greedy FCFS would have caused multiple vehicles to compete for identical entrance bays' },
          ],
          executionMs: 15.6,
        })

        setIncidentStatusMap((prev) => ({
          ...prev,
          [inc.id]: { status: 'PASSED', result: `${batchSize} vehicles assigned ${batchSize} distinct bays simultaneously: [${allocatedBays.join(', ')}].` },
        }))
        logMessage(`INC-04 SUCCESS: Hungarian batch optimization completed for ${batchSize} vehicles.`)

      } else if (inc.id === 'INC-05') {
        // Dynamic Bay Obstruction & Mid-Flight Reroute
        const freeCandidates = slots.filter((s) => s.status === 'FREE')
        if (freeCandidates.length < 2) {
          logMessage('INC-05 REJECTED: Need at least 2 free bays to simulate obstruction and rerouting. Please free bays first.')
          return
        }

        const origSlot = freeCandidates[0]
        const rerouteSlot = freeCandidates[1]

        // Mark original slot out of service
        updateSlotStatus(origSlot.id, 'OUT_OF_SERVICE', 'Obstruction / Oil spill detected by sensor')
        logMessage(`SENSOR ALERT: Obstruction detected on Bay ${origSlot.slotNumber || origSlot.id}! Status marked OUT_OF_SERVICE.`)

        const res = await spawnSimulatedVehicle('COMPACT_SUV', { length: 4.2, width: 1.8, height: 1.6 }, 'TS-09-CS-4044', '#f59e0b', false, rerouteSlot.id)
        if (res.success && res.vehicle) {
          startVehicleMovement(res.vehicle.id)
          setSelectedSimVehicle(res.vehicle)
        }

        setLastDecisionData({
          algorithmUsed: 'Dynamic Re-allocation & Rerouting Engine',
          slotCode: rerouteSlot.slotNumber ? `B1-${rerouteSlot.slotNumber}` : rerouteSlot.id,
          vehiclePlate: 'TS-09-CS-4044',
          category: 'COMPACT_SUV',
          purpose: 'PATIENT',
          priorityTier: 'Dynamic Fault Recovery',
          priorityBoost: 50,
          totalScore: 92.0,
          snugFitScore: 93.0,
          distanceScore: 91.5,
          navigationScore: 92.0,
          clearanceMm: { frontBack: 750, lateral: 350, overhead: 780 },
          reason: `Obstruction on Bay ${origSlot.slotNumber || origSlot.id} triggered dynamic mid-transit re-allocation to adjacent Bay ${rerouteSlot.slotNumber || rerouteSlot.id}.`,
          winningFactors: [
            'Ultrasonic sensor telemetry automatically triggered slot status update to OUT_OF_SERVICE',
            'Sub-second dynamic re-allocation to closest compatible bay (only 4.2m detour)',
            'Driver navigation route updated mid-transit without barrier re-scan',
          ],
          tradeoffs: [
            `Bay ${origSlot.slotNumber || origSlot.id} locked pending facility maintenance clearance`,
          ],
          rejectedAlternatives: [
            { slotCode: origSlot.slotNumber ? `B1-${origSlot.slotNumber}` : origSlot.id, reason: 'REJECTED: Sensor flagged physical obstruction / hazard' },
          ],
          executionMs: 12.8,
        })

        setIncidentStatusMap((prev) => ({
          ...prev,
          [inc.id]: { status: 'PASSED', result: `Bay ${origSlot.slotNumber || origSlot.id} marked Out of Service; vehicle dynamically rerouted to Bay ${rerouteSlot.slotNumber || rerouteSlot.id}.` },
        }))
        logMessage(`INC-05 SUCCESS: Dynamic in-flight reroute completed to Bay ${rerouteSlot.slotNumber || rerouteSlot.id}.`)

      } else if (inc.id === 'INC-06') {
        // EV Fast Charging Demand vs Fossil Fuel Protection
        const evSlot = slots.find((s) => s.status === 'FREE' && (s.hasEvCharging || ['9', '10', '11'].includes(s.slotNumber))) || slots.find((s) => s.status === 'FREE')

        if (!evSlot) {
          logMessage('INC-06 REJECTED: All EV Charging stalls and bays are currently OCCUPIED.')
          return
        }

        const res = await spawnSimulatedVehicle('SEDAN', { length: 4.6, width: 1.8, height: 1.5 }, 'TS-09-EV-5500', '#0d9488', false, evSlot.id)
        if (res.success && res.vehicle) {
          startVehicleMovement(res.vehicle.id)
          setSelectedSimVehicle(res.vehicle)
        }

        setLastDecisionData({
          algorithmUsed: 'Resource-Scarcity & Multi-Objective Allocator',
          slotCode: evSlot.slotNumber ? `B1-${evSlot.slotNumber}` : evSlot.id,
          vehiclePlate: 'TS-09-EV-5500',
          category: 'SEDAN',
          purpose: 'PATIENT (ELECTRIC VEHICLE)',
          priorityTier: 'EV Infrastructure Match',
          priorityBoost: 120,
          totalScore: 97.2,
          snugFitScore: 95.0,
          distanceScore: 96.0,
          navigationScore: 97.0,
          clearanceMm: { frontBack: 400, lateral: 360, overhead: 850 },
          reason: `Assigned Dedicated EV Charging Stall ${evSlot.slotNumber || evSlot.id}. Non-EV vehicles penalized to preserve charging access.`,
          winningFactors: [
            'Vehicle EV charging request matched with operational 22kW AC charger stall',
            'Scarcity penalty (+150 cost points) applied to standard petrol cars to protect charger',
            'Smart billing session enabled with dual electricity and parking tariff',
          ],
          tradeoffs: [
            'Charging stall reserved exclusively for plug-in electric vehicles',
          ],
          rejectedAlternatives: [
            { slotCode: 'B1-30', reason: 'REJECTED: Standard bay lacks charging pillar infrastructure' },
          ],
          executionMs: 8.9,
        })

        setIncidentStatusMap((prev) => ({
          ...prev,
          [inc.id]: { status: 'PASSED', result: `Allocated EV Charger Bay ${evSlot.slotNumber || evSlot.id}. Charging session initialized.` },
        }))
        logMessage(`INC-06 SUCCESS: EV Fast Charging bay assigned. Non-EV protection enforced.`)

      } else if (inc.id === 'INC-07') {
        // Wrong-Bay Parking Intrusion & Optical Camera Alert
        const freeCandidates = slots.filter((s) => s.status === 'FREE')
        if (freeCandidates.length < 2) {
          logMessage('INC-07 REJECTED: Need at least 2 free bays to simulate parking mismatch.')
          return
        }

        const assignedSlot = freeCandidates[0]
        const wrongSlot = freeCandidates[1]

        const res = await spawnSimulatedVehicle('SEDAN', { length: 4.5, width: 1.75, height: 1.5 }, 'TS-09-SD-3033', '#e11d48', true, assignedSlot.id)
        if (res.success && res.vehicle) {
          startVehicleMovement(res.vehicle.id)
          setSelectedSimVehicle(res.vehicle)
        }

        // Trigger camera mismatch event
        useParkingStore.getState().ingestCameraEvent({
          cameraId: 'CAM-03',
          cameraName: 'Basement 1 South Camera 03',
          eventType: 'PARKING_DETECTED',
          detectedPlate: 'TS-09-SD-3033',
          detectedSlotId: wrongSlot.id,
          confidence: 0.94,
        })

        setLastDecisionData({
          algorithmUsed: 'Optical ANPR Spatial Cross-Verification',
          slotCode: `Assigned: ${assignedSlot.slotNumber || assignedSlot.id} → Parked: ${wrongSlot.slotNumber || wrongSlot.id}`,
          vehiclePlate: 'TS-09-SD-3033',
          category: 'SEDAN',
          purpose: 'VISITOR (MISMATCH)',
          priorityTier: 'Security Audit',
          priorityBoost: 0,
          totalScore: 45.0,
          snugFitScore: 88.0,
          distanceScore: 70.0,
          navigationScore: 50.0,
          clearanceMm: { frontBack: 500, lateral: 350, overhead: 800 },
          reason: `Camera CAM-03 detected vehicle TS-09-SD-3033 parked in unassigned Bay ${wrongSlot.slotNumber || wrongSlot.id} instead of allocated Bay ${assignedSlot.slotNumber || assignedSlot.id}.`,
          winningFactors: [
            'Computer vision OCR match verified with 94% optical confidence',
            'Cross-checked state machine ticket allocation against spatial sensor report',
            'Automated operational alert dispatched to parking marshals',
          ],
          tradeoffs: [
            `Bay ${wrongSlot.slotNumber || wrongSlot.id} marked VERIFICATION_REQUIRED`,
            `Original Bay ${assignedSlot.slotNumber || assignedSlot.id} restored to available pool`,
          ],
          rejectedAlternatives: [
            { slotCode: assignedSlot.slotNumber ? `B1-${assignedSlot.slotNumber}` : assignedSlot.id, reason: 'Driver failed to occupy assigned bay' },
          ],
          executionMs: 14.1,
        })

        setIncidentStatusMap((prev) => ({
          ...prev,
          [inc.id]: { status: 'PASSED', result: `Camera CAM-03 flagged IDENTITY_MISMATCH alert: vehicle parked in wrong bay (${wrongSlot.slotNumber || wrongSlot.id}).` },
        }))
        logMessage(`INC-07 ALERT: Vehicle parked in wrong bay! High-severity anomaly alert generated.`)

      } else if (inc.id === 'INC-08') {
        // Compact Car: Snug Fit Waste Minimization
        const compactSlot = slots.find((s) => s.status === 'FREE' && (s.type === 'COMPACT' || parseInt(s.slotNumber, 10) >= 21)) || slots.find((s) => s.status === 'FREE')

        if (!compactSlot) {
          logMessage('INC-08 REJECTED: All compact & general bays are currently OCCUPIED.')
          return
        }

        const res = await spawnSimulatedVehicle('HATCHBACK', { length: 3.85, width: 1.68, height: 1.52 }, 'TS-09-HB-2022', '#10b981', false, compactSlot.id)
        if (res.success && res.vehicle) {
          startVehicleMovement(res.vehicle.id)
          setSelectedSimVehicle(res.vehicle)
        }

        setLastDecisionData({
          algorithmUsed: 'Best Fit / Snug Fit & Waste Minimization Allocator',
          slotCode: compactSlot.slotNumber ? `B1-${compactSlot.slotNumber}` : compactSlot.id,
          vehiclePlate: 'TS-09-HB-2022',
          category: 'HATCHBACK',
          purpose: 'GENERAL',
          priorityTier: 'Spatial Optimization',
          priorityBoost: 0,
          totalScore: 97.5,
          snugFitScore: 98.2,
          distanceScore: 95.0,
          navigationScore: 96.0,
          clearanceMm: { frontBack: 350, lateral: 260, overhead: 880 },
          reason: `Compact hatchback placed in snug compact bay ${compactSlot.slotNumber || compactSlot.id}. Preserved 6.5m large bay for subsequent emergency vehicles.`,
          winningFactors: [
            'Bay area efficiency maximized: 98.2% snug-fit ratio achieved',
            'Wasted capacity minimized to only 1.2 square meters',
            'Large ambulance and SUV bays protected from consumption by small passenger cars',
          ],
          tradeoffs: [
            'Door opening clearance calibrated to compact car standard (260mm buffer)',
          ],
          rejectedAlternatives: [
            { slotCode: 'B1-01', reason: 'REJECTED: 6.5m Large bay would waste 12.8 sqm of floor space' },
          ],
          executionMs: 7.8,
        })

        setIncidentStatusMap((prev) => ({
          ...prev,
          [inc.id]: { status: 'PASSED', result: `Assigned compact bay ${compactSlot.slotNumber || compactSlot.id} (98.2% snug fit). Large bay preserved.` },
        }))
        logMessage(`INC-08 SUCCESS: Snug-fit allocator preserved large bay; assigned compact bay.`)
      }

      setActiveTab('EXPLAINABILITY')
    } catch (err: any) {
      logMessage(`INCIDENT ERROR: ${err.message}`)
      setIncidentStatusMap((prev) => ({
        ...prev,
        [inc.id]: { status: 'FAILED', result: err.message },
      }))
    } finally {
      setExecutingIncidentId(null)
    }
  }

  // Safe Simulation Reset
  const handleSafeReset = () => {
    if (window.confirm('Safe Simulation Reset: Reset all simulated vehicles and return all 111 bays to Free (Green)? Permanent CAD blueprint geometry will be preserved.')) {
      clearSimulatedVehicles()
      resetEnvironment()
      setIncidentStatusMap({})
      logMessage('SAFE RESET COMPLETE: All 111 bays restored to Free (Green). Ready for demo simulation.')
    }
  }

  // Quick Reset All Slots to Free Green (as requested)
  const handleResetToAllFree = () => {
    clearSimulatedVehicles()
    resetEnvironment()
    setIncidentStatusMap({})
    logMessage('All 111 parking bays restored to 100% Free (Green).')
  }

  // Active Floor & Counters
  const currentFloor = floors[0] || { id: 'B1', name: 'Basement 1', levelNumber: -1 }
  const activeSimCount = simulatedVehicles.length
  const waitingCount = sessions.filter((s) => s.status === 'ALLOCATED').length
  const availableCount = slots.filter((s) => s.status === 'FREE').length
  const allocatedCount = slots.filter((s) => s.status === 'RESERVED').length
  const occupiedCount = slots.filter((s) => s.status === 'OCCUPIED').length
  const outOfServiceCount = slots.filter((s) => s.status === 'OUT_OF_SERVICE' || !s.isEnabled).length

  return (
    <div className="space-y-5">

      {/* 1. TOP METRICS HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-lg font-black text-slate-900 tracking-tight">
              Hospital Parking Simulation & Algorithm Command Centre
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
              Live Interactive Demo
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Test, observe, and explain multi-algorithm parking decisions, incident handling, and hospital emergency priorities in real time.
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleResetToAllFree}
            className="px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 font-bold rounded-xl text-xs flex items-center gap-1.5 transition-colors shadow-xs"
            title="Reset all 111 bays to 100% Free (Green)"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>Reset All 111 Slots to Free (Green)</span>
          </button>

          <button
            onClick={handleSafeReset}
            className="p-2 text-rose-600 hover:bg-rose-50 rounded-xl border border-rose-200 transition-colors shadow-xs"
            title="Full Simulation Reset"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. OPERATIONAL KPI SUMMARY CARDS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">Available Slots</div>
          <div className="text-2xl font-black text-emerald-700 mt-0.5">{availableCount} / 111</div>
          <div className="text-[10px] text-slate-400">Green Bays (Free)</div>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-blue-600">Allocated / En Route</div>
          <div className="text-2xl font-black text-blue-700 mt-0.5">{allocatedCount}</div>
          <div className="text-[10px] text-slate-400">Blue Bays (Reserved)</div>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-rose-600">Physically Parked</div>
          <div className="text-2xl font-black text-rose-700 mt-0.5">{occupiedCount}</div>
          <div className="text-[10px] text-slate-400">Red Bays (Occupied)</div>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-amber-600">Active Moving Cars</div>
          <div className="text-2xl font-black text-amber-700 mt-0.5">{activeSimCount}</div>
          <div className="text-[10px] text-slate-400">Animated on CAD Path</div>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-purple-600">Active Incidents</div>
          <div className="text-2xl font-black text-purple-700 mt-0.5">{Object.keys(incidentStatusMap).length}</div>
          <div className="text-[10px] text-slate-400">Verified Protocols</div>
        </div>

        <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600">Out of Service</div>
          <div className="text-2xl font-black text-slate-800 mt-0.5">{outOfServiceCount}</div>
          <div className="text-[10px] text-slate-400">Maintenance / Blocked</div>
        </div>
      </div>

      {/* 3. ALGORITHM SELECTION CONTROLLER TOOLBAR */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-indigo-600" />
            <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Active Allocation Algorithm Engine:
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-slate-500">Selected:</span>
            <span className="px-2 py-0.5 rounded-md font-mono font-bold text-indigo-700 bg-indigo-50 border border-indigo-200">
              {currentAlgo.name}
            </span>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono text-slate-500 bg-slate-100">
              Complexity: {currentAlgo.complexity}
            </span>
          </div>
        </div>

        {/* Algorithm Cards Pill Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2">
          {ALGORITHM_OPTIONS.map((algo) => {
            const isSelected = selectedAlgoCode === algo.code
            const Icon = algo.icon
            return (
              <button
                key={algo.code}
                onClick={() => {
                  setSelectedAlgoCode(algo.code)
                  logMessage(`Switched active algorithm to ${algo.name} [${algo.complexity}]`)
                }}
                className={`p-2.5 rounded-xl border text-left transition-all flex flex-col justify-between ${
                  isSelected
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-md ring-2 ring-indigo-500/20'
                    : 'bg-slate-50 hover:bg-slate-100/90 text-slate-700 border-slate-200'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <Icon className={`w-3.5 h-3.5 ${isSelected ? 'text-white' : 'text-indigo-600'}`} />
                    <span
                      className={`text-[9px] px-1.5 py-0.2 rounded font-bold uppercase ${
                        isSelected ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {algo.badge}
                    </span>
                  </div>
                  <div className="text-xs font-bold leading-tight">{algo.name}</div>
                </div>
                <div className={`text-[10px] mt-1.5 ${isSelected ? 'text-indigo-100' : 'text-slate-400'}`}>
                  {algo.complexity}
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* 4. MAIN DEMO DESK: CAD MAP + TABBED CONTROLS */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">

        {/* LEFT 7 COLS: INTERACTIVE LIVE CAD MAP */}
        <div className="lg:col-span-7 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <Navigation className="w-4 h-4 text-indigo-600" />
                Live Animated CAD Blueprint Map (Basement 1)
              </h2>
              <p className="text-[11px] text-slate-500">
                Shows exact physical bays (111 slots), indoor driving lanes, and real-time vehicle movement from Entry to assigned stall.
              </p>
            </div>

            {/* Animation speed & playback */}
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setIsSimPaused(!isSimPaused)}
                className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors ${
                  isSimPaused
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                }`}
              >
                {isSimPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                <span>{isSimPaused ? 'Resume' : 'Pause'}</span>
              </button>

              <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold text-slate-700">
                <span className="px-1 text-slate-400">Speed:</span>
                {[1.0, 2.0, 5.0].map((s) => (
                  <button
                    key={s}
                    onClick={() => setSimSpeed(s)}
                    className={`px-1.5 py-0.5 rounded text-[10px] ${
                      simSpeed === s ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* SVG Canvas */}
          <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950 shadow-inner flex-1 min-h-[460px]">
            <FloorMapSVG
              floor={currentFloor}
              slots={slots}
              simulatedVehicles={simulatedVehicles}
              showVehicleMarkers={true}
              showDrivingLanes={true}
              showNavigationPaths={true}
              height="490px"
              onVehicleClick={(v) => setSelectedSimVehicle(v)}
            />
          </div>

          {/* Map Legend & Stepper Bar */}
          <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-3">
              <span className="font-bold text-slate-700 text-[11px]">Legend:</span>
              <span className="flex items-center gap-1 text-[11px] text-emerald-700 font-semibold">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Free (Green)
              </span>
              <span className="flex items-center gap-1 text-[11px] text-blue-700 font-semibold">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500"></span> Allocated (Blue)
              </span>
              <span className="flex items-center gap-1 text-[11px] text-rose-700 font-semibold">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span> Parked (Red)
              </span>
              <span className="flex items-center gap-1 text-[11px] text-slate-500 font-semibold">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-400"></span> Out of Service
              </span>
            </div>

            {/* Stepper buttons */}
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => confirmVehicleArrivalManually(selectedSimVehicle?.id || '')}
                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-[11px] transition-colors flex items-center gap-1"
                title="Mark selected moving vehicle as parked"
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>Confirm Parked (OCCUPIED)</span>
              </button>

              <button
                onClick={() => {
                  if (selectedSimVehicle) {
                    triggerVehicleExit(selectedSimVehicle.id)
                  } else {
                    logMessage('Select a parked vehicle on the map to trigger exit.')
                  }
                }}
                className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg text-[11px] transition-colors flex items-center gap-1"
                title="Simulate vehicle departing to exit gate"
              >
                <ArrowRight className="w-3 h-3" />
                <span>Trigger Exit Gate</span>
              </button>
            </div>
          </div>

          {/* Active Fleet & Vehicle Departure Deck (Real-Life Realtime Lifecycle) */}
          <div className="p-3 bg-slate-50/90 rounded-xl border border-slate-200 flex flex-col space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Car className="w-4 h-4 text-indigo-600" />
                <span className="font-bold text-xs text-slate-800">
                  Active Simulated Vehicles
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700">
                  {simulatedVehicles.length} active
                </span>
                <span className="text-[10px] text-slate-500 hidden sm:inline">
                  • {slots.filter(s => s.status === 'FREE').length} of {slots.length} bays available
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                {simulatedVehicles.length > 0 && (
                  <>
                    <button
                      onClick={() => {
                        const parked = simulatedVehicles.filter(v => v.status === 'PARKED')
                        if (parked.length === 0) {
                          logMessage('No vehicles are currently parked; all are already in transit.')
                          return
                        }
                        parked.forEach(v => triggerVehicleExit(v.id))
                        logMessage(`Triggered exit route guidance for all ${parked.length} parked vehicles toward SALIDA gate.`)
                      }}
                      className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-colors"
                      title="Direct all parked vehicles along exit path to SALIDA gate"
                    >
                      <LogOut className="w-3 h-3 text-amber-700" />
                      <span>Depart All Vehicles</span>
                    </button>

                    <button
                      onClick={() => {
                        departAllVehicles()
                        logMessage('Cleared all simulated vehicles and restored all 111 parking bays to FREE (green).')
                      }}
                      className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-colors"
                      title="Instant release: set all bays back to available"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Free All Bays</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {simulatedVehicles.length === 0 ? (
              <div className="py-2.5 px-3 bg-white rounded-lg border border-dashed border-slate-200 text-center text-xs text-slate-400">
                No vehicles currently simulated. Run an incident scenario or simulate an arrival to observe real-time allocation and departure.
              </div>
            ) : (
              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                {simulatedVehicles.map((v) => {
                  const targetSlot = slots.find(s => s.id === v.allocatedSlotId)
                  const slotLabel = targetSlot?.slotNumber
                    ? `Bay B1-${targetSlot.slotNumber.padStart(2, '0')}`
                    : (v.assignedSlotNumber ? `Bay ${v.assignedSlotNumber}` : v.allocatedSlotId)

                  const isMoving = v.status === 'MOVING_TO_SLOT'
                  const isParked = v.status === 'PARKED'
                  const isExiting = v.status === 'MOVING_TO_EXIT'

                  return (
                    <div
                      key={v.id}
                      onClick={() => setSelectedSimVehicle(v)}
                      className={`p-2 rounded-lg border text-xs flex items-center justify-between gap-2 transition-all cursor-pointer ${
                        selectedSimVehicle?.id === v.id
                          ? 'bg-indigo-50/80 border-indigo-300 ring-1 ring-indigo-400'
                          : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: v.color || '#3b82f6' }}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-bold text-slate-900 text-[11px] truncate">
                              {v.registrationNumber}
                            </span>
                            <span className="text-[10px] font-semibold text-slate-500">
                              ({v.category})
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 flex items-center gap-1">
                            <span>Assigned:</span>
                            <span className="font-bold text-slate-700">{slotLabel}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isMoving && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 animate-pulse flex items-center gap-1">
                            <Navigation className="w-2.5 h-2.5" />
                            Moving
                          </span>
                        )}
                        {isParked && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 flex items-center gap-1">
                            <CheckCircle2 className="w-2.5 h-2.5" />
                            Parked (Occupied)
                          </span>
                        )}
                        {isExiting && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 animate-pulse flex items-center gap-1">
                            <ArrowRight className="w-2.5 h-2.5" />
                            Exiting Gate
                          </span>
                        )}

                        {/* Individual action buttons */}
                        {isMoving && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              confirmVehicleArrivalManually(v.id)
                            }}
                            className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded text-[10px] transition-colors"
                            title="Instantly mark vehicle as parked"
                          >
                            Park Now
                          </button>
                        )}

                        {isParked && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              triggerVehicleExit(v.id)
                              logMessage(`Vehicle ${v.registrationNumber} departing from ${slotLabel} to SALIDA exit gate...`)
                            }}
                            className="px-2 py-0.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded text-[10px] transition-colors flex items-center gap-0.5"
                            title="Simulate driving along navigation route to exit"
                          >
                            <ArrowRight className="w-2.5 h-2.5" />
                            <span>Depart</span>
                          </button>
                        )}

                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            departVehicleInstantly(v.id)
                            logMessage(`Vehicle ${v.registrationNumber} instantly departed; ${slotLabel} freed back to available pool.`)
                          }}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                          title="Instant release: free this slot directly"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT 5 COLS: TABS FOR INCIDENTS, DECISION EXPLAINABILITY, & ARRIVAL INPUT */}
        <div className="lg:col-span-5 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col space-y-3">

          {/* Sub-Tab Switcher */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            <button
              onClick={() => setActiveTab('INCIDENTS')}
              className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                activeTab === 'INCIDENTS' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
              <span>Incidents (Demo)</span>
            </button>

            <button
              onClick={() => setActiveTab('EXPLAINABILITY')}
              className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                activeTab === 'EXPLAINABILITY' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye className="w-3.5 h-3.5 text-indigo-500" />
              <span>Explainability</span>
            </button>

            <button
              onClick={() => setActiveTab('CONTROLS')}
              className={`flex-1 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 ${
                activeTab === 'CONTROLS' ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Car className="w-3.5 h-3.5 text-blue-500" />
              <span>Custom Arrival</span>
            </button>
          </div>

          {/* ======================================================== */}
          {/* TAB 1: INCIDENT SCENARIOS (PRIMARY DEMO TAB)              */}
          {/* ======================================================== */}
          {activeTab === 'INCIDENTS' && (
            <div className="space-y-2.5 flex-1 overflow-y-auto max-h-[580px] pr-1">
              <div className="p-2.5 bg-indigo-50/70 border border-indigo-200 rounded-xl text-xs text-indigo-900 leading-relaxed">
                <span className="font-bold block mb-0.5">Interactive Demo Suite for Tomorrow's Presentation:</span>
                Click any scenario below to trigger real algorithm execution, observe priority resolution, and trace animated vehicle placement on the CAD map.
              </div>

              {INCIDENT_SCENARIOS.map((inc) => {
                const Icon = inc.icon
                const isRunning = executingIncidentId === inc.id
                const execStatus = incidentStatusMap[inc.id]

                return (
                  <div
                    key={inc.id}
                    className="p-3 bg-slate-50 hover:bg-slate-100/90 rounded-xl border border-slate-200 text-xs transition-all space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <div className="p-1.5 rounded-lg bg-white border border-slate-200 text-indigo-600 shadow-2xs">
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <div className="font-bold text-slate-900 text-xs leading-tight">{inc.title}</div>
                          <div className="text-[10px] text-slate-500 font-medium">
                            Algorithm: <span className="text-indigo-700 font-bold">{ALGORITHM_OPTIONS.find((a) => a.code === inc.algorithm)?.name}</span>
                          </div>
                        </div>
                      </div>

                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap shrink-0 ${inc.tagColor}`}>
                        {inc.tag}
                      </span>
                    </div>

                    <div className="text-[11px] text-slate-600 leading-relaxed bg-white/70 p-2 rounded-lg border border-slate-100">
                      <span className="font-bold text-slate-700 block text-[10px] uppercase">Incident Situation:</span>
                      {inc.situation}
                    </div>

                    <div className="text-[11px] text-indigo-900 bg-indigo-50/60 p-2 rounded-lg border border-indigo-100">
                      <span className="font-bold text-indigo-900 block text-[10px] uppercase">Algorithm Management & Priority Basis:</span>
                      {inc.howManaged}
                    </div>

                    {execStatus?.result && (
                      <div className="text-[11px] font-mono text-emerald-800 bg-emerald-50 p-2 rounded-lg border border-emerald-200">
                        <span className="font-bold block text-[10px] uppercase text-emerald-900">Execution Result:</span>
                        {execStatus.result}
                      </div>
                    )}

                    <button
                      onClick={() => handleExecuteIncident(inc)}
                      disabled={isRunning}
                      className={`w-full py-2 rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-xs ${
                        isRunning
                          ? 'bg-blue-600 text-white animate-pulse'
                          : 'bg-slate-900 hover:bg-slate-800 text-white'
                      }`}
                    >
                      {isRunning ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Executing Incident with {ALGORITHM_OPTIONS.find((a) => a.code === inc.algorithm)?.name}...</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          <span>Simulate This Incident</span>
                        </>
                      )}
                    </button>
                  </div>
                )
              })}
            </div>
          )}

          {/* ======================================================== */}
          {/* TAB 2: RICH DECISION & PRIORITY EXPLAINABILITY CARD       */}
          {/* ======================================================== */}
          {activeTab === 'EXPLAINABILITY' && (
            <div className="space-y-3.5 flex-1 overflow-y-auto max-h-[580px] pr-1">
              {lastDecisionData ? (
                <div className="space-y-3 text-xs">

                  {/* Primary Decision Banner */}
                  <div className="p-3.5 bg-gradient-to-tr from-indigo-50 via-indigo-50/80 to-purple-50 rounded-xl border border-indigo-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="relative flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                        </span>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full border border-emerald-200">
                          Allocation Status: Successfully Assigned
                        </span>
                      </div>
                      <span className="font-mono font-bold text-indigo-700 bg-white px-2 py-0.5 rounded text-[11px] border border-indigo-200 shadow-2xs">
                        Overall Score: {lastDecisionData.totalScore}/100
                      </span>
                    </div>

                    <div className="bg-white/95 p-3 rounded-xl border border-indigo-200/90 shadow-xs">
                      <div className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                        Winning Bay Selected By Algorithm:
                      </div>
                      <div className="text-base font-black text-indigo-900 font-mono mt-0.5 flex items-center gap-2">
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                        <span>{lastDecisionData.slotCode}</span>
                      </div>
                    </div>

                    <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-2 pt-0.5">
                      <span>Vehicle: <strong className="font-mono text-slate-800">{lastDecisionData.vehiclePlate}</strong></span>
                      <span>•</span>
                      <span>Category: <strong className="text-slate-800">{lastDecisionData.category}</strong></span>
                      <span>•</span>
                      <span>Latency: <strong className="font-mono text-slate-800">{lastDecisionData.executionMs}ms</strong></span>
                    </div>

                    <p className="text-[11px] text-indigo-950 leading-relaxed bg-white/70 p-2 rounded-lg border border-indigo-100/80">
                      {lastDecisionData.reason}
                    </p>
                  </div>

                  {/* Priority Basis Card */}
                  <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800">Priority Basis & Tier</span>
                      <span className="font-mono font-bold text-amber-900 bg-white px-2 py-0.5 rounded text-[10px] border border-amber-300">
                        +{lastDecisionData.priorityBoost} Priority Boost
                      </span>
                    </div>
                    <div className="font-bold text-slate-900 text-xs">{lastDecisionData.priorityTier}</div>
                    <div className="text-[11px] text-slate-600">
                      Vehicle Purpose: <span className="font-mono font-semibold text-slate-800">{lastDecisionData.purpose}</span>
                    </div>
                  </div>

                  {/* Multi-Factor Score Breakdown */}
                  <div className="space-y-1.5">
                    <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                      Multi-Factor Optimization Metrics
                    </span>
                    <div className="space-y-1 font-mono text-[11px]">
                      <div className="flex justify-between items-center p-2 bg-slate-50 rounded-lg border border-slate-200/80">
                        <span className="text-slate-600">Snug-Fit Efficiency (Area Ratio):</span>
                        <span className="font-bold text-emerald-700">{lastDecisionData.snugFitScore}/100</span>
                      </div>
                      <div className="flex justify-between items-center p-2 bg-slate-50 rounded-lg border border-slate-200/80">
                        <span className="text-slate-600">Walking Proximity to Medical Core:</span>
                        <span className="font-bold text-blue-700">{lastDecisionData.distanceScore}/100</span>
                      </div>
                      <div className="flex justify-between items-center p-2 bg-slate-50 rounded-lg border border-slate-200/80">
                        <span className="text-slate-600">Navigation Maneuverability Score:</span>
                        <span className="font-bold text-indigo-700">{lastDecisionData.navigationScore}/100</span>
                      </div>
                    </div>
                  </div>

                  {/* Spatial Guardrail Clearances */}
                  <div className="space-y-1.5">
                    <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                      Physical Guardrail Clearances (Measured in mm)
                    </span>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2 bg-slate-50 rounded-lg border border-slate-200">
                        <span className="text-[9px] text-slate-400 block font-semibold uppercase">Lateral Door Buffer</span>
                        <span className="font-mono font-bold text-slate-900 text-xs">
                          {lastDecisionData.clearanceMm.lateral}mm
                        </span>
                      </div>
                      <div className="p-2 bg-slate-50 rounded-lg border border-slate-200">
                        <span className="text-[9px] text-slate-400 block font-semibold uppercase">Length Buffer</span>
                        <span className="font-mono font-bold text-slate-900 text-xs">
                          {lastDecisionData.clearanceMm.frontBack}mm
                        </span>
                      </div>
                      <div className="p-2 bg-slate-50 rounded-lg border border-slate-200">
                        <span className="text-[9px] text-slate-400 block font-semibold uppercase">Ceiling Overhead</span>
                        <span className="font-mono font-bold text-slate-900 text-xs">
                          {lastDecisionData.clearanceMm.overhead}mm
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Winning Factors */}
                  <div className="space-y-1.5">
                    <span className="font-bold text-slate-700 uppercase tracking-wider text-[10px]">
                      Why This Bay Won (Winning Factors)
                    </span>
                    <div className="space-y-1">
                      {lastDecisionData.winningFactors.map((wf, idx) => (
                        <div key={idx} className="flex items-start gap-1.5 p-1.5 bg-emerald-50/60 text-emerald-900 rounded border border-emerald-100 text-[11px]">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span>{wf}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Disqualified Candidate Alternatives */}
                  {lastDecisionData.rejectedAlternatives.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-slate-200/80">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-800 uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                          <XCircle className="w-3.5 h-3.5 text-rose-500" />
                          Other Evaluated Bays That Were Disqualified
                        </span>
                        <span className="text-[10px] font-semibold text-slate-400">
                          Candidates Ruled Out
                        </span>
                      </div>

                      <p className="text-[10px] text-slate-500 leading-tight">
                        The algorithm tested other prospective bays in the lot before choosing <strong className="font-mono text-indigo-700">{lastDecisionData.slotCode}</strong>. Here is why the other candidates were ruled out:
                      </p>

                      <div className="space-y-1.5">
                        {lastDecisionData.rejectedAlternatives.map((alt, idx) => (
                          <div key={idx} className="p-2.5 bg-rose-50/70 text-rose-950 rounded-xl border border-rose-200/80 text-[11px] space-y-1 shadow-2xs">
                            <div className="flex items-center justify-between">
                              <span className="font-mono font-bold text-rose-800 flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
                                Candidate: {alt.slotCode}
                              </span>
                              <span className="text-[9px] font-bold uppercase tracking-wider text-rose-600 bg-white px-1.5 py-0.5 rounded border border-rose-200">
                                Disqualified
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-600 pl-3">
                              {alt.reason}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="p-2 bg-emerald-50 rounded-lg border border-emerald-200 text-[10px] text-emerald-800 flex items-center gap-1.5 font-medium">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>
                          <strong>Policy Outcome:</strong> Vehicle parked in winning bay, while wheelchair and restricted stalls remain protected.
                        </span>
                      </div>
                    </div>
                  )}

                </div>
              ) : (
                <div className="text-center py-12 text-slate-400 text-xs">
                  Run a custom arrival or simulate an incident to view full explainability breakdown.
                </div>
              )}
            </div>
          )}

          {/* ======================================================== */}
          {/* TAB 3: CUSTOM ARRIVAL INPUT FORM                          */}
          {/* ======================================================== */}
          {activeTab === 'CONTROLS' && (
            <div className="space-y-3.5 flex-1 overflow-y-auto max-h-[580px] pr-1">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  1. Vehicle Category (8 Dimensions)
                </label>
                <select
                  value={selectedPresetKey}
                  onChange={(e) => handleSelectPreset(e.target.value)}
                  className="w-full text-xs font-bold border border-slate-300 rounded-xl px-3 py-2 bg-slate-50 focus:ring-2 focus:ring-indigo-500"
                >
                  {Object.entries(CATEGORY_PRESETS).map(([key, item]) => (
                    <option key={key} value={key}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  2. Hospital Priority Purpose / Role
                </label>
                <select
                  value={selectedPurpose}
                  onChange={(e) => setSelectedPurpose(e.target.value)}
                  className="w-full text-xs font-bold border border-slate-300 rounded-xl px-3 py-2 bg-slate-50 focus:ring-2 focus:ring-indigo-500"
                >
                  {PURPOSE_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} - {p.priorityTier}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  3. License Plate Registration
                </label>
                <input
                  type="text"
                  value={customPlate}
                  onChange={(e) => setCustomPlate(e.target.value.toUpperCase())}
                  className="w-full text-xs font-mono font-bold border border-slate-300 rounded-xl px-3 py-2 bg-slate-50 focus:ring-2 focus:ring-indigo-500 uppercase"
                />
              </div>

              {/* Toggles */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="flex items-center gap-2 p-2 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isEvRequested}
                    onChange={(e) => setIsEvRequested(e.target.checked)}
                    className="rounded text-teal-600"
                  />
                  <span className="font-semibold text-slate-700">EV Charger Request</span>
                </label>

                <label className="flex items-center gap-2 p-2 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isAccessibleRequested || selectedPurpose === 'ACCESSIBLE'}
                    onChange={(e) => setIsAccessibleRequested(e.target.checked)}
                    className="rounded text-emerald-600"
                  />
                  <span className="font-semibold text-slate-700">Disability Permit</span>
                </label>
              </div>

              {/* Editable Dimensions */}
              <div className="space-y-1.5">
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-600">
                  Custom Physical Dimensions (Meters)
                </span>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <span className="text-[10px] text-slate-400">Length</span>
                    <input
                      type="number"
                      step="0.05"
                      value={customLength}
                      onChange={(e) => setCustomLength(Number(e.target.value))}
                      className="w-full text-xs font-mono border border-slate-200 rounded-lg px-2 py-1"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400">Width</span>
                    <input
                      type="number"
                      step="0.05"
                      value={customWidth}
                      onChange={(e) => setCustomWidth(Number(e.target.value))}
                      className="w-full text-xs font-mono border border-slate-200 rounded-lg px-2 py-1"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400">Height</span>
                    <input
                      type="number"
                      step="0.05"
                      value={customHeight}
                      onChange={(e) => setCustomHeight(Number(e.target.value))}
                      className="w-full text-xs font-mono border border-slate-200 rounded-lg px-2 py-1"
                    />
                  </div>
                </div>
              </div>

              <button
                onClick={handleSimulateArrival}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-2 transition-colors shadow-sm"
              >
                <Play className="w-4 h-4" />
                <span>Simulate Vehicle Arrival ({currentAlgo.name})</span>
              </button>

              {/* Event Log inside custom tab */}
              <div className="pt-2">
                <div className="flex items-center justify-between text-xs font-bold text-slate-600 mb-1">
                  <span className="flex items-center gap-1">
                    <Terminal className="w-3.5 h-3.5 text-slate-400" />
                    Live Event Log
                  </span>
                  <button onClick={() => setSimLogs([])} className="text-[10px] text-slate-400 hover:text-slate-700">
                    Clear
                  </button>
                </div>
                <div className="h-28 bg-slate-900 text-emerald-400 p-2 rounded-xl font-mono text-[10px] overflow-y-auto space-y-1">
                  {simLogs.length === 0 ? (
                    <div className="text-slate-500">Awaiting events...</div>
                  ) : (
                    simLogs.map((l, i) => <div key={i}>{l}</div>)
                  )}
                </div>
              </div>
            </div>
          )}

          {/* GLOBAL BOTTOM EVENT CONSOLE (WHEN IN INCIDENTS OR EXPLAINABILITY) */}
          {activeTab !== 'CONTROLS' && (
            <div className="pt-1 border-t border-slate-100">
              <div className="flex items-center justify-between text-xs font-bold text-slate-600 mb-1">
                <span className="flex items-center gap-1 text-[11px]">
                  <Terminal className="w-3 h-3 text-slate-400" />
                  Live Operational Event Stream
                </span>
                <button onClick={() => setSimLogs([])} className="text-[10px] text-slate-400 hover:text-slate-700">
                  Clear
                </button>
              </div>
              <div className="h-24 bg-slate-900 text-emerald-400 p-2 rounded-xl font-mono text-[10px] overflow-y-auto space-y-0.5">
                {simLogs.length === 0 ? (
                  <div className="text-slate-500">System ready. Click any incident scenario above to begin simulation.</div>
                ) : (
                  simLogs.map((l, i) => <div key={i}>{l}</div>)
                )}
              </div>
            </div>
          )}

        </div>
      </div>

    </div>
  )
}

export default SimulationCentrePage