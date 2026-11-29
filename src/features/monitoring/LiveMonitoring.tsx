import React, { useState, useEffect, useRef } from 'react'
import { useParkingStore } from '@/store/parkingStore'
import { ParkingSlot, ParkingSlotStatus } from '@/types/parking'
import { FloorMapSVG } from '@/components/navigation/FloorMapSVG'
import { eventBus, ParkingEvent } from '@/services/events/eventBus'
import { parkingWebSocket } from '@/services/websocket/parkingWebSocket'
import { VehicleCategory, VEHICLE_CATEGORY_CONFIGS } from '@/types/vehicle'
import { SimulatedVehicle } from '@/types/simulation'
import { supabaseParkingService, SlotDetailedInfo } from '@/services/supabase/supabaseParkingService'
import {
  Activity,
  Layers,
  Radio,
  RefreshCw,
  Zap,
  Filter,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Car,
  Camera,
  Edit2,
  XCircle,
  Eye,
  Sliders,
  Maximize2,
  Play,
  Pause,
  RotateCcw,
  FastForward,
  List,
  Save,
  Trash2,
  ArrowRight,
  ShieldAlert,
  Send,
  Navigation
} from 'lucide-react'

export const LiveMonitoring: React.FC = () => {
  const {
    floors,
    slots,
    sessions,
    simulatedVehicles,
    spawnSimulatedVehicle,
    startVehicleMovement,
    pauseVehicleMovement,
    resumeVehicleMovement,
    resetVehicleMovement,
    stepVehicleMovement,
    confirmVehicleArrivalManually,
    triggerVehicleExit,
    clearSimulatedVehicles,
    spawnMultiVehicleScenario,
    updateSlotStatus,
    addOrUpdateSlot,
    resetToBlueprint,
    verifySessionManually,
    isSupabaseConnected,
    syncWithSupabase,
    subscribeToRealtimeChannel
  } = useParkingStore()

  const [selectedFloorId, setSelectedFloorId] = useState<'B1' | 'B2' | 'B3'>('B1')
  const [selectedSlot, setSelectedSlot] = useState<ParkingSlot | null>(null)
  const [selectedSimVehicle, setSelectedSimVehicle] = useState<SimulatedVehicle | null>(null)
  const [activeRightTab, setActiveRightTab] = useState<'INSPECTOR' | 'INVENTORY' | 'VEHICLES'>('INSPECTOR')
  const [recentEvents, setRecentEvents] = useState<ParkingEvent[]>([])
  const [wsState, setWsState] = useState<string>('CONNECTED')

  // Filters
  const [zoneFilter, setZoneFilter] = useState<string>('ALL')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL')
  const [searchSlot, setSearchSlot] = useState<string>('')

  // Map Editor State
  const [isEditingSlot, setIsEditingSlot] = useState(false)
  const [editForm, setEditForm] = useState<Partial<ParkingSlot>>({})
  const [editorNotice, setEditorNotice] = useState<string | null>(null)
  const [slotDetailedInfo, setSlotDetailedInfo] = useState<SlotDetailedInfo | null>(null)
  const [loadingSlotDetails, setLoadingSlotDetails] = useState(false)

  // Simulation Controls Form State
  const [simCategory, setSimCategory] = useState<VehicleCategory>('SEDAN')
  const [simPlate, setSimPlate] = useState<string>('KA-04-MB-1001')
  const [simMismatchToggle, setSimMismatchToggle] = useState<boolean>(false)
  const [simSpeed, setSimSpeed] = useState<number>(1.0)
  const [isSimulationRunning, setIsSimulationRunning] = useState<boolean>(true)

  const currentFloor = floors.find(f => f.id === selectedFloorId) || floors[0]

  // Continuous 60fps Animation Loop for Moving Vehicles
  useEffect(() => {
    let animId: number
    let lastTime = performance.now()

    const loop = (currentTime: number) => {
      const deltaTime = (currentTime - lastTime) / 1000
      lastTime = currentTime

      if (isSimulationRunning) {
        const activeMoving = simulatedVehicles.filter(
          v => !v.isPaused && (v.status === 'MOVING_TO_SLOT' || v.status === 'MOVING_TO_EXIT')
        )

        if (activeMoving.length > 0) {
          activeMoving.forEach(v => {
            // ~0.08 progress/sec = ~12s per route at 1x speed
            const delta = 0.08 * (v.speed || 1.0) * simSpeed * deltaTime
            stepVehicleMovement(v.id, delta)
          })
        }
      }

      animId = requestAnimationFrame(loop)
    }

    animId = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(animId)
  }, [simulatedVehicles, isSimulationRunning, simSpeed, stepVehicleMovement])

  // Filter slots for this floor based on active criteria
  const floorSlots = slots.filter(s => {
    if (s.floorId !== selectedFloorId) return false
    if (zoneFilter !== 'ALL' && s.zoneId !== zoneFilter) return false
    if (statusFilter !== 'ALL' && s.status !== statusFilter) return false
    if (categoryFilter !== 'ALL' && !s.supportedCategories.includes(categoryFilter as VehicleCategory)) return false
    if (searchSlot.trim()) {
      const q = searchSlot.trim().toLowerCase()
      const matchId = s.id.toLowerCase().includes(q)
      const matchNum = s.slotNumber.toLowerCase().includes(q)
      const matchReg = s.currentVehicleReg?.toLowerCase().includes(q)
      if (!matchId && !matchNum && !matchReg) return false
    }
    return true
  })

  // Listen to live events and WebSocket state
  useEffect(() => {
    const unsubEvents = eventBus.subscribe('*', (event) => {
      setRecentEvents(prev => [event, ...prev.slice(0, 19)])
    })
    const unsubWs = parkingWebSocket.onStateChange((state) => {
      setWsState(state)
    })
    return () => {
      unsubEvents()
      unsubWs()
    }
  }, [])

  // Sync initial state and subscribe to Supabase Realtime Broadcast channel
  useEffect(() => {
    syncWithSupabase()
    const unsubRealtime = subscribeToRealtimeChannel()
    return () => {
      unsubRealtime?.()
    }
  }, [syncWithSupabase, subscribeToRealtimeChannel])

  const rawFloorSlots = slots.filter(s => s.floorId === selectedFloorId)
  const freeCount = rawFloorSlots.filter(s => s.status === 'FREE').length
  const occupiedCount = rawFloorSlots.filter(s => s.status === 'OCCUPIED').length
  const reservedCount = rawFloorSlots.filter(s => s.status === 'RESERVED').length
  const releasingCount = rawFloorSlots.filter(s => s.status === 'RELEASING').length
  const pendingCount = rawFloorSlots.filter(s => s.status === 'PENDING_VERIFICATION').length
  const outOfServiceCount = rawFloorSlots.filter(s => s.status === 'OUT_OF_SERVICE').length
  const floorOccupancyRate = rawFloorSlots.length > 0 ? Math.round(((occupiedCount + reservedCount) / rawFloorSlots.length) * 100) : 0

  // Active session for selected slot
  const activeSessionForSelectedSlot = selectedSlot
    ? sessions.find(sess => sess.allocatedSlotId === selectedSlot.id && sess.status !== 'SESSION_COMPLETED')
    : null

  // Slot Selection & Map Editor Handlers
  const handleSelectSlot = (slot: ParkingSlot) => {
    setSelectedSlot(slot)
    setSelectedSimVehicle(null)
    setActiveRightTab('INSPECTOR')
    setEditForm({
      id: slot.id,
      uuid: slot.uuid,
      slotNumber: slot.slotNumber,
      zoneId: slot.zoneId,
      rowId: slot.rowId,
      dimensions: { ...slot.dimensions },
      coordinates: { ...slot.coordinates },
      supportedCategories: [...slot.supportedCategories],
      isEnabled: slot.isEnabled,
    })
    setIsEditingSlot(false)

    // Fetch dynamic slot info & usage history from Supabase (Phase 9)
    setLoadingSlotDetails(true)
    supabaseParkingService.getSlotDetails(slot.uuid || slot.id).then(res => {
      if (res.data) {
        setSlotDetailedInfo(res.data)
      } else {
        setSlotDetailedInfo(null)
      }
      setLoadingSlotDetails(false)
    }).catch(() => setLoadingSlotDetails(false))
  }

  const handleSaveSlotEdits = () => {
    if (!selectedSlot || !editForm.id) return

    addOrUpdateSlot({
      ...selectedSlot,
      ...editForm,
      id: editForm.id,
      dimensions: editForm.dimensions || selectedSlot.dimensions,
      coordinates: editForm.coordinates || selectedSlot.coordinates,
    } as ParkingSlot)

    setSelectedSlot(prev => (prev ? ({ ...prev, ...editForm } as ParkingSlot) : null))
    setIsEditingSlot(false)
    setEditorNotice(`Saved Bay #${editForm.slotNumber || selectedSlot.slotNumber} changes to database!`)
    setTimeout(() => setEditorNotice(null), 3500)
  }

  const handleToggleSlotEnabled = (slot: ParkingSlot) => {
    const nextStatus: ParkingSlotStatus = slot.status === 'OUT_OF_SERVICE' ? 'FREE' : 'OUT_OF_SERVICE'
    updateSlotStatus(slot.id, nextStatus, nextStatus === 'OUT_OF_SERVICE' ? 'Maintenance Disabled by Admin' : undefined)
    setSelectedSlot(prev => prev ? { ...prev, status: nextStatus, isEnabled: nextStatus !== 'OUT_OF_SERVICE' } : null)
  }

  const handleForceStatusChange = (newStatus: ParkingSlotStatus) => {
    if (!selectedSlot) return
    updateSlotStatus(selectedSlot.id, newStatus, 'Operator override from Live Map')
    setSelectedSlot(prev => prev ? { ...prev, status: newStatus } : null)
  }

  // Simulation Handlers
  const handleSpawnSingleVehicle = async () => {
    const plate = simPlate.trim() || `KA-04-SIM-${Math.floor(1000 + Math.random() * 9000)}`
    const res = await spawnSimulatedVehicle(simCategory, undefined, plate, undefined, simMismatchToggle)
    if (res.success && res.vehicle) {
      startVehicleMovement(res.vehicle.id)
      setSelectedSimVehicle(res.vehicle)
      setActiveRightTab('VEHICLES')
      setSimPlate(`KA-04-SIM-${Math.floor(1000 + Math.random() * 9000)}`)
    }
  }

  const handleSpawnMultiScenario = async () => {
    const results = await spawnMultiVehicleScenario(5)
    results.forEach(r => {
      if (r.success && r.vehicle) {
        startVehicleMovement(r.vehicle.id)
      }
    })
    setActiveRightTab('VEHICLES')
  }

  const handlePauseResumeAll = () => {
    setIsSimulationRunning(!isSimulationRunning)
  }

  return (
    <div className="space-y-4">
      {/* 1. Top Telemetry Header */}
      <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-emerald-600 animate-pulse" />
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Live Parking Map & Blueprint Digital Twin
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
              CAD 111 Bays Exact Trace
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Original architectural CAD replication with real-time multi-agent vehicle simulation, camera ANPR verification, and Dijkstra routing.
          </p>
        </div>

        {/* Floor Selection & Connection Status */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
            </span>
            <span className="font-mono text-[11px] text-slate-700">Supabase: {isSupabaseConnected ? 'Live Broadcast' : 'Local Standby'}</span>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold">
            {floors.map(f => (
              <button
                key={f.id}
                onClick={() => {
                  setSelectedFloorId(f.id)
                  setSelectedSlot(null)
                  setSelectedSimVehicle(null)
                }}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  selectedFloorId === f.id
                    ? 'bg-white text-indigo-700 shadow-xs font-bold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.id} (111 Bays)
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 2. Top Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
        <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Total Bays</span>
          <span className="text-xl font-bold text-slate-900 font-mono">{rawFloorSlots.length}</span>
        </div>
        <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200 shadow-2xs">
          <span className="text-[10px] text-emerald-700 font-bold uppercase tracking-wider block">Available (Green)</span>
          <span className="text-xl font-bold text-emerald-600 font-mono">{freeCount}</span>
        </div>
        <div className="p-3 bg-rose-50/60 rounded-xl border border-rose-200 shadow-2xs">
          <span className="text-[10px] text-rose-700 font-bold uppercase tracking-wider block">Occupied (Red)</span>
          <span className="text-xl font-bold text-rose-600 font-mono">{occupiedCount}</span>
        </div>
        <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-200 shadow-2xs">
          <span className="text-[10px] text-blue-700 font-bold uppercase tracking-wider block">Allocated (Blue)</span>
          <span className="text-xl font-bold text-blue-600 font-mono">{reservedCount}</span>
        </div>
        <div className="p-3 bg-purple-50/60 rounded-xl border border-purple-200 shadow-2xs">
          <span className="text-[10px] text-purple-700 font-bold uppercase tracking-wider block">Pending Verif.</span>
          <span className="text-xl font-bold text-purple-600 font-mono">{pendingCount}</span>
        </div>
        <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 shadow-2xs">
          <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">Occupancy Rate</span>
          <span className="text-xl font-bold text-slate-800 font-mono">{floorOccupancyRate}%</span>
        </div>
      </div>

      {/* 3. Interactive Simulation Quick-Bar */}
      <div className="bg-slate-900 text-white p-3.5 rounded-2xl border border-slate-800 shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2 pr-3 border-r border-slate-700">
            <span className="w-2.5 h-2.5 rounded-full bg-indigo-400 animate-pulse"></span>
            <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <Car className="w-4 h-4 text-indigo-400" /> Live Simulation Bar
            </span>
          </div>

          {/* Category Dropdown */}
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-400">Class:</span>
            <select
              value={simCategory}
              onChange={e => setSimCategory(e.target.value as VehicleCategory)}
              className="bg-slate-800 border border-slate-700 text-white text-xs rounded-lg px-2.5 py-1 font-medium focus:ring-1 focus:ring-indigo-500 outline-hidden"
            >
              <option value="SEDAN">Sedan</option>
              <option value="HATCHBACK">Hatchback</option>
              <option value="COMPACT_CAR">Compact Car</option>
              <option value="COMPACT_SUV">Compact SUV</option>
              <option value="MIDSIZE_SUV">Mid-size SUV</option>
              <option value="FULLSIZE_SUV">Full-size SUV</option>
              <option value="MUV">MUV</option>
              <option value="VAN">Van</option>
              <option value="TWO_WHEELER">Two-Wheeler</option>
              <option value="OVERSIZED">Oversized</option>
            </select>
          </div>

          {/* License Plate Input */}
          <input
            type="text"
            value={simPlate}
            onChange={e => setSimPlate(e.target.value)}
            placeholder="Plate e.g. KA-04-MB-1001"
            className="w-36 bg-slate-800 border border-slate-700 text-amber-300 font-mono text-xs rounded-lg px-2.5 py-1 focus:ring-1 focus:ring-indigo-500 outline-hidden"
          />

          {/* Mismatch Alert Test Toggle */}
          <label className="flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={simMismatchToggle}
              onChange={e => setSimMismatchToggle(e.target.checked)}
              className="rounded-sm bg-slate-800 border-slate-700 text-purple-600 focus:ring-0"
            />
            <span className="text-[11px] text-purple-300 font-semibold">Test Mismatch Alert</span>
          </label>

          {/* Spawn & Navigate Single Vehicle Button */}
          <button
            onClick={handleSpawnSingleVehicle}
            className="px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Spawn & Navigate</span>
          </button>

          {/* Multi-Vehicle 5-Car Race/Simulation */}
          <button
            onClick={handleSpawnMultiScenario}
            className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all"
            title="Simulate 5 vehicles arriving simultaneously with parallel mutex lock"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Multi-Vehicle Sim (5 Cars)</span>
          </button>
        </div>

        {/* Playback Global Controls */}
        <div className="flex items-center gap-2">
          {/* Pause / Resume */}
          <button
            onClick={handlePauseResumeAll}
            className={`p-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-all ${
              isSimulationRunning
                ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30'
                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30'
            }`}
            title={isSimulationRunning ? 'Pause all vehicle movements' : 'Resume all vehicle movements'}
          >
            {isSimulationRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isSimulationRunning ? 'Pause' : 'Resume'}</span>
          </button>

          {/* Speed Multiplier */}
          <select
            value={simSpeed}
            onChange={e => setSimSpeed(parseFloat(e.target.value))}
            className="bg-slate-800 border border-slate-700 text-slate-300 text-xs rounded-lg px-2 py-1 outline-hidden"
          >
            <option value="0.5">0.5x Speed</option>
            <option value="1.0">1.0x Speed</option>
            <option value="2.0">2.0x Speed</option>
            <option value="4.0">4.0x Speed</option>
          </select>

          {/* Clear Vehicles */}
          <button
            onClick={clearSimulatedVehicles}
            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-all"
            title="Clear all active simulated vehicles"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 4. Filter Toolbar */}
      <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3 flex-wrap">
          {/* Search slot by number or reg */}
          <input
            type="text"
            placeholder="Search Bay # or Reg..."
            value={searchSlot}
            onChange={e => setSearchSlot(e.target.value)}
            className="w-40 sm:w-48 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono text-xs focus:ring-2 focus:ring-indigo-500 outline-hidden"
          />

          {/* Zone / Row Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">Row / Zone:</span>
            <select
              value={zoneFilter}
              onChange={e => setZoneFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium text-slate-800"
            >
              <option value="ALL">All Rows (1-111)</option>
              <option value="EAST">Row East (1-8)</option>
              <option value="NORTH">Row North (9-37)</option>
              <option value="WEST">Row West (38-47)</option>
              <option value="SOUTH">Row South (48-67)</option>
              <option value="CS">Row Center South (68-89)</option>
              <option value="CN">Row Center North (90-111)</option>
            </select>
          </div>

          {/* Status Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">Status:</span>
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium text-slate-800"
            >
              <option value="ALL">All Statuses</option>
              <option value="FREE">Available (Green)</option>
              <option value="OCCUPIED">Occupied (Red)</option>
              <option value="RESERVED">Allocated (Blue)</option>
              <option value="RELEASING">Releasing (Yellow)</option>
              <option value="PENDING_VERIFICATION">Pending Verification (Purple)</option>
              <option value="OUT_OF_SERVICE">Disabled (Grey)</option>
            </select>
          </div>

          {/* Category Filter */}
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 font-medium">Vehicle:</span>
            <select
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium text-slate-800"
            >
              <option value="ALL">All Categories</option>
              <option value="SEDAN">Sedan</option>
              <option value="HATCHBACK">Hatchback</option>
              <option value="COMPACT_CAR">Compact Car</option>
              <option value="COMPACT_SUV">Compact SUV</option>
              <option value="MIDSIZE_SUV">Mid-size SUV</option>
              <option value="FULLSIZE_SUV">Full-size SUV</option>
              <option value="MUV">MUV</option>
              <option value="VAN">Van</option>
              <option value="TWO_WHEELER">Two-Wheeler</option>
              <option value="OVERSIZED">Oversized</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-slate-500 font-mono text-[11px]">
            Showing <span className="font-bold text-slate-800">{floorSlots.length}</span> of {rawFloorSlots.length} Bays
          </div>
          <button
            onClick={resetToBlueprint}
            className="text-[11px] text-slate-500 hover:text-indigo-600 font-semibold flex items-center gap-1"
            title="Restore exact original AutoCAD blueprint bays"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Restore CAD Geometry</span>
          </button>
        </div>
      </div>

      {/* 5. Main Canvas + Multi-Tab Right Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
        {/* Main Map (3 cols) */}
        <div className="lg:col-span-3">
          <FloorMapSVG
            floor={currentFloor}
            slots={floorSlots}
            selectedSlotId={selectedSlot?.id || selectedSimVehicle?.allocatedSlotId}
            activeRoute={selectedSimVehicle?.route}
            onSlotClick={handleSelectSlot}
            onVehicleClick={veh => {
              setSelectedSimVehicle(veh)
              const sl = slots.find(s => s.id === veh.allocatedSlotId)
              if (sl) setSelectedSlot(sl)
              setActiveRightTab('VEHICLES')
            }}
            simulatedVehicles={simulatedVehicles}
            showVehicleMarkers={true}
            showNavigationPaths={true}
            showCameraCoverage={true}
            height="640px"
          />
        </div>

        {/* Right Panel with 3 Tabs (1 col) */}
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden flex flex-col h-[640px]">
            {/* Tab Headers */}
            <div className="flex border-b border-slate-200 bg-slate-50/80 p-1 gap-1 text-xs font-bold text-slate-600">
              <button
                onClick={() => setActiveRightTab('INSPECTOR')}
                className={`flex-1 py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                  activeRightTab === 'INSPECTOR'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span>Inspector</span>
              </button>

              <button
                onClick={() => setActiveRightTab('INVENTORY')}
                className={`flex-1 py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                  activeRightTab === 'INVENTORY'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Inventory ({floorSlots.length})</span>
              </button>

              <button
                onClick={() => setActiveRightTab('VEHICLES')}
                className={`flex-1 py-2 rounded-xl transition-all flex items-center justify-center gap-1.5 ${
                  activeRightTab === 'VEHICLES'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Car className="w-3.5 h-3.5" />
                <span>Cars ({simulatedVehicles.filter(v => v.status !== 'EXITED').length})</span>
              </button>
            </div>

            {/* Tab Contents */}
            <div className="p-4 flex-1 overflow-y-auto text-xs space-y-4">
              {editorNotice && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{editorNotice}</span>
                </div>
              )}

              {/* TAB 1: INSPECTOR & IN-PLACE MAP EDITOR */}
              {activeRightTab === 'INSPECTOR' && (
                selectedSlot ? (
                  <div className="space-y-3.5">
                    {/* Header with Slot Identity */}
                    <div className="flex items-center justify-between bg-slate-50 p-3 rounded-xl border border-slate-200">
                      <div>
                        <span className="text-[10px] text-slate-400 uppercase tracking-wider block">CAD Blueprint Bay</span>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono font-bold text-base text-indigo-700">
                            Bay #{selectedSlot.slotNumber}
                          </span>
                          <span className="text-[10px] text-slate-500 font-mono">({selectedSlot.id})</span>
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                          selectedSlot.status === 'FREE'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : selectedSlot.status === 'OCCUPIED'
                            ? 'bg-rose-50 text-rose-800 border-rose-200'
                            : selectedSlot.status === 'RESERVED'
                            ? 'bg-blue-50 text-blue-800 border-blue-200'
                            : selectedSlot.status === 'PENDING_VERIFICATION'
                            ? 'bg-purple-50 text-purple-800 border-purple-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {selectedSlot.status}
                      </span>
                    </div>

                    {/* Mode Toggle: View Properties vs Edit Map Geometry */}
                    <div className="flex justify-end">
                      <button
                        onClick={() => setIsEditingSlot(!isEditingSlot)}
                        className="text-xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>{isEditingSlot ? 'Cancel Editing' : 'Edit Bay Geometry'}</span>
                      </button>
                    </div>

                    {isEditingSlot ? (
                      /* Map Editor Form */
                      <div className="space-y-3 bg-slate-50 p-3 rounded-xl border border-indigo-100">
                        <span className="text-[11px] font-bold text-indigo-900 block">Edit Bay Coordinates & Dimensions</span>

                        <div>
                          <label className="text-[10px] text-slate-500 font-bold block mb-1">Slot Identifier</label>
                          <input
                            type="text"
                            value={editForm.slotNumber || ''}
                            onChange={e => setEditForm({ ...editForm, slotNumber: e.target.value })}
                            className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1 font-mono text-xs"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] text-slate-500 font-bold block mb-1">Length (meters)</label>
                            <input
                              type="number"
                              step="0.1"
                              value={editForm.dimensions?.length || 5.0}
                              onChange={e =>
                                setEditForm({
                                  ...editForm,
                                  dimensions: {
                                    ...selectedSlot.dimensions,
                                    length: parseFloat(e.target.value) || 5.0,
                                  },
                                })
                              }
                              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1 font-mono text-xs"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-slate-500 font-bold block mb-1">Width (meters)</label>
                            <input
                              type="number"
                              step="0.1"
                              value={editForm.dimensions?.width || 2.5}
                              onChange={e =>
                                setEditForm({
                                  ...editForm,
                                  dimensions: {
                                    ...selectedSlot.dimensions,
                                    width: parseFloat(e.target.value) || 2.5,
                                  },
                                })
                              }
                              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1 font-mono text-xs"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] text-slate-500 font-bold block mb-1">SVG Canvas X</label>
                            <input
                              type="number"
                              value={editForm.coordinates?.x || 0}
                              onChange={e =>
                                setEditForm({
                                  ...editForm,
                                  coordinates: {
                                    ...selectedSlot.coordinates,
                                    x: parseInt(e.target.value) || 0,
                                  },
                                })
                              }
                              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1 font-mono text-xs"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-slate-500 font-bold block mb-1">SVG Canvas Y</label>
                            <input
                              type="number"
                              value={editForm.coordinates?.y || 0}
                              onChange={e =>
                                setEditForm({
                                  ...editForm,
                                  coordinates: {
                                    ...selectedSlot.coordinates,
                                    y: parseInt(e.target.value) || 0,
                                  },
                                })
                              }
                              className="w-full bg-white border border-slate-300 rounded-lg px-2.5 py-1 font-mono text-xs"
                            />
                          </div>
                        </div>

                        <button
                          onClick={handleSaveSlotEdits}
                          className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-bold flex items-center justify-center gap-1.5 shadow-sm"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>Save & Persist Changes</span>
                        </button>
                      </div>
                    ) : (
                      /* Read-Only Property List */
                      <div className="space-y-2 text-slate-600">
                        <div className="flex justify-between py-1 border-b border-slate-100">
                          <span>Row & Zone:</span>
                          <span className="font-bold text-slate-800">{selectedSlot.zoneId} ({selectedSlot.rowId})</span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100">
                          <span>Physical Dimensions:</span>
                          <span className="font-mono text-slate-800 font-semibold">
                            {selectedSlot.dimensions.length}m L × {selectedSlot.dimensions.width}m W
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100">
                          <span>SVG Coordinates:</span>
                          <span className="font-mono text-slate-800">
                            X: {selectedSlot.coordinates.x}, Y: {selectedSlot.coordinates.y}
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100">
                          <span>Associated Camera:</span>
                          <span className="font-mono text-indigo-600 font-semibold">
                            {selectedSlot.associatedCameraId || 'CAM-01'}
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100">
                          <span>Supported Vehicle Types:</span>
                          <span className="font-medium text-slate-800 text-[11px]">
                            {selectedSlot.supportedCategories.slice(0, 4).join(', ')}...
                          </span>
                        </div>
                        <div className="flex justify-between py-1 border-b border-slate-100">
                          <span>Permanent UUID:</span>
                          <span className="font-mono text-indigo-700 text-[10px] truncate max-w-[140px]" title={selectedSlot.uuid || '00000000-0000-0000-0002-...'}>
                            {selectedSlot.uuid || '00000000-0000-0000-0002-...'}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Dynamic Supabase Slot History & Associated Camera (Phase 9) */}
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-slate-800 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-indigo-600" /> Recent Usage History
                        </span>
                        {loadingSlotDetails && (
                          <span className="text-[10px] text-slate-400 animate-pulse">Syncing...</span>
                        )}
                      </div>

                      {slotDetailedInfo?.history && slotDetailedInfo.history.length > 0 ? (
                        <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                          {slotDetailedInfo.history.map(evt => (
                            <div key={evt.id} className="text-[10px] p-1.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between">
                              <div>
                                <span className="font-bold text-slate-800 uppercase">{evt.new_status}</span>
                                <span className="text-slate-400 block text-[9px]">{evt.change_source} ({evt.changed_by})</span>
                              </div>
                              <span className="text-slate-400 font-mono text-[9px]">
                                {new Date(evt.event_timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[10px] text-slate-400 font-mono italic">
                          Baseline record: Slot initialized from AutoCAD CAD blueprint.
                        </div>
                      )}

                      {slotDetailedInfo?.associatedCamera && (
                        <div className="pt-1.5 border-t border-slate-200 flex items-center justify-between text-[11px]">
                          <span className="text-slate-500">Camera Feed:</span>
                          <span className="font-bold text-indigo-600 flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                            {slotDetailedInfo.associatedCamera.camera_code} ({slotDetailedInfo.associatedCamera.connection_status})
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Parked Vehicle Information if Present */}
                    {selectedSlot.currentVehicleReg && (
                      <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 space-y-1">
                        <span className="font-bold text-amber-900 flex items-center gap-1.5">
                          <Car className="w-4 h-4" /> Parked Vehicle Details
                        </span>
                        <div className="font-mono font-bold text-slate-900 text-sm">
                          {selectedSlot.currentVehicleReg}
                        </div>
                        <div className="text-[11px] text-amber-800">
                          Category: {selectedSlot.currentVehicleCategory || 'Standard'}
                        </div>
                      </div>
                    )}

                    {/* Pending Verification Notice */}
                    {selectedSlot.status === 'PENDING_VERIFICATION' && activeSessionForSelectedSlot && (
                      <div className="p-3 bg-purple-50 rounded-xl border border-purple-200 space-y-2">
                        <div className="font-bold text-purple-900 flex items-center gap-1.5">
                          <AlertTriangle className="w-4 h-4 text-purple-600" />
                          <span>Identity Verification Flagged</span>
                        </div>
                        <p className="text-[11px] text-purple-800">
                          Camera detected license discrepancy. Assigned: {activeSessionForSelectedSlot.registrationNumber}.
                        </p>
                        <button
                          onClick={() => {
                            verifySessionManually(activeSessionForSelectedSlot.id, selectedSlot.id, 'Operator')
                            setSelectedSlot({ ...selectedSlot, status: 'OCCUPIED' })
                          }}
                          className="w-full py-1.5 rounded-lg bg-purple-600 hover:bg-purple-700 text-white font-bold"
                        >
                          Confirm & Override Vehicle
                        </button>
                      </div>
                    )}

                    {/* Quick Admin Overrides */}
                    <div className="pt-2 border-t border-slate-100 space-y-2">
                      <button
                        onClick={() => handleToggleSlotEnabled(selectedSlot)}
                        className={`w-full py-1.5 px-3 rounded-lg font-bold transition-all ${
                          selectedSlot.status === 'OUT_OF_SERVICE'
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
                        }`}
                      >
                        {selectedSlot.status === 'OUT_OF_SERVICE' ? 'Enable Parking Space' : 'Mark Out of Service'}
                      </button>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => handleForceStatusChange('FREE')}
                          disabled={selectedSlot.status === 'FREE'}
                          className="py-1 px-2 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-40 font-bold text-[11px]"
                        >
                          Force Free
                        </button>
                        <button
                          onClick={() => handleForceStatusChange('OCCUPIED')}
                          disabled={selectedSlot.status === 'OCCUPIED'}
                          className="py-1 px-2 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 hover:bg-rose-100 disabled:opacity-40 font-bold text-[11px]"
                        >
                          Force Occupied
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="py-20 text-center text-slate-400 space-y-2">
                    <Car className="w-8 h-8 mx-auto text-slate-300" />
                    <p className="font-medium text-slate-500">Select any bay on the parking map</p>
                    <p className="text-[11px] text-slate-400">Clicking a bay displays its geometry, live status, camera link, and map editor.</p>
                  </div>
                )
              )}

              {/* TAB 2: COMPLETE TRACED SLOT INVENTORY TABLE */}
              {activeRightTab === 'INVENTORY' && (
                <div className="space-y-2">
                  <div className="text-[11px] text-slate-500 font-medium">
                    Traced CAD Blueprint Bays (1-111). Click to highlight on map:
                  </div>
                  <div className="border border-slate-200 rounded-xl overflow-hidden max-h-[520px] overflow-y-auto">
                    <table className="w-full text-[11px] text-left">
                      <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 sticky top-0">
                        <tr>
                          <th className="py-2 px-2">Bay #</th>
                          <th className="py-2 px-1">Row</th>
                          <th className="py-2 px-1">Size</th>
                          <th className="py-2 px-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {floorSlots.map(slot => (
                          <tr
                            key={slot.id}
                            onClick={() => handleSelectSlot(slot)}
                            className={`cursor-pointer transition-colors ${
                              selectedSlot?.id === slot.id ? 'bg-indigo-50 font-bold text-indigo-700' : 'hover:bg-slate-50'
                            }`}
                          >
                            <td className="py-1.5 px-2 font-mono">#{slot.slotNumber}</td>
                            <td className="py-1.5 px-1">{slot.rowId.replace('ROW_', '')}</td>
                            <td className="py-1.5 px-1 font-mono text-slate-500">{slot.dimensions.length}×{slot.dimensions.width}</td>
                            <td className="py-1.5 px-2">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                  slot.status === 'FREE'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : slot.status === 'OCCUPIED'
                                    ? 'bg-rose-100 text-rose-800'
                                    : slot.status === 'RESERVED'
                                    ? 'bg-blue-100 text-blue-800'
                                    : slot.status === 'PENDING_VERIFICATION'
                                    ? 'bg-purple-100 text-purple-800'
                                    : 'bg-slate-200 text-slate-700'
                                }`}
                              >
                                {slot.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* TAB 3: ACTIVE SIMULATED VEHICLES & INDIVIDUAL CONTROLS */}
              {activeRightTab === 'VEHICLES' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                    <span>Active Vehicles: {simulatedVehicles.filter(v => v.status !== 'EXITED').length}</span>
                    <button
                      onClick={clearSimulatedVehicles}
                      className="text-rose-600 hover:text-rose-800 font-bold text-[10px]"
                    >
                      Clear All
                    </button>
                  </div>

                  {simulatedVehicles.filter(v => v.status !== 'EXITED').length === 0 ? (
                    <div className="py-20 text-center text-slate-400 space-y-2">
                      <Car className="w-8 h-8 mx-auto text-slate-300" />
                      <p className="font-medium text-slate-500">No active vehicles</p>
                      <p className="text-[11px] text-slate-400">
                        Use the simulation quick-bar above to spawn a vehicle or run the 5-car simultaneous test!
                      </p>
                    </div>
                  ) : (
                    simulatedVehicles
                      .filter(v => v.status !== 'EXITED')
                      .map(veh => {
                        const progressPct = Math.round(veh.routeProgress * 100)
                        const isSelected = selectedSimVehicle?.id === veh.id

                        return (
                          <div
                            key={veh.id}
                            onClick={() => {
                              setSelectedSimVehicle(veh)
                              const sl = slots.find(s => s.id === veh.allocatedSlotId)
                              if (sl) setSelectedSlot(sl)
                            }}
                            className={`p-3 rounded-xl border transition-all cursor-pointer space-y-2 ${
                              isSelected
                                ? 'bg-indigo-50/60 border-indigo-300 shadow-xs'
                                : 'bg-slate-50 border-slate-200 hover:bg-slate-100/70'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span
                                  className="w-3 h-3 rounded-full"
                                  style={{ backgroundColor: veh.color }}
                                ></span>
                                <span className="font-mono font-bold text-slate-900 text-xs">
                                  {veh.registrationNumber}
                                </span>
                              </div>
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                  veh.status === 'PARKED'
                                    ? 'bg-rose-100 text-rose-800'
                                    : veh.status === 'MOVING_TO_SLOT'
                                    ? 'bg-blue-100 text-blue-800'
                                    : veh.status === 'MOVING_TO_EXIT'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-slate-200 text-slate-800'
                                }`}
                              >
                                {veh.status}
                              </span>
                            </div>

                            <div className="flex justify-between text-[11px] text-slate-500">
                              <span>Assigned: <strong className="text-slate-800">Bay #{veh.assignedSlotNumber}</strong></span>
                              <span>Class: <strong className="text-slate-800">{veh.category}</strong></span>
                            </div>

                            {/* Live Route Progress Bar */}
                            <div className="space-y-1">
                              <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                                <span>Route Navigation:</span>
                                <span>{progressPct}%</span>
                              </div>
                              <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-indigo-600 transition-all duration-100"
                                  style={{ width: `${progressPct}%` }}
                                ></div>
                              </div>
                            </div>

                            {/* Individual Vehicle Actions */}
                            <div className="pt-1 flex items-center gap-1.5 flex-wrap">
                              {veh.status === 'AT_ENTRY' && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    startVehicleMovement(veh.id)
                                  }}
                                  className="px-2 py-1 rounded bg-indigo-600 text-white font-bold text-[10px] flex items-center gap-1"
                                >
                                  <Play className="w-3 h-3" /> Start Drive
                                </button>
                              )}

                              {veh.status === 'MOVING_TO_SLOT' && (
                                <>
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      veh.isPaused ? resumeVehicleMovement(veh.id) : pauseVehicleMovement(veh.id)
                                    }}
                                    className="px-2 py-1 rounded bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-[10px] flex items-center gap-1"
                                  >
                                    {veh.isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                                    <span>{veh.isPaused ? 'Resume' : 'Pause'}</span>
                                  </button>

                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      confirmVehicleArrivalManually(veh.id)
                                    }}
                                    className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] flex items-center gap-1"
                                    title="Instant arrive and confirm parking"
                                  >
                                    <CheckCircle2 className="w-3 h-3" /> Instant Park
                                  </button>
                                </>
                              )}

                              {veh.status === 'PARKED' && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    triggerVehicleExit(veh.id)
                                  }}
                                  className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold text-[10px] flex items-center gap-1"
                                >
                                  <ArrowRight className="w-3 h-3" /> Simulate Exit & Release
                                </button>
                              )}

                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  resetVehicleMovement(veh.id)
                                }}
                                className="p-1 rounded text-slate-400 hover:text-slate-600"
                                title="Reset vehicle to start"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        )
                      })
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 6. Bottom Panel: Live Event Stream Feed */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-2 text-xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-emerald-500 animate-pulse" />
            <span className="font-bold text-slate-900">Live IoT & Camera ANPR Activity Stream</span>
          </div>
          <span className="text-[11px] text-slate-400 font-mono">
            {recentEvents.length} events captured
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5 max-h-36 overflow-y-auto pt-1">
          {recentEvents.length === 0 ? (
            <div className="col-span-full py-4 text-center text-slate-400 text-xs">
              Waiting for vehicle arrival, sensor trigger, or camera event...
            </div>
          ) : (
            recentEvents.map(evt => (
              <div
                key={evt.id}
                className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1 hover:border-indigo-200 transition-colors"
              >
                <div className="flex items-center justify-between font-bold">
                  <span className="text-indigo-700 truncate">{evt.type}</span>
                  <span className="text-[10px] text-slate-400 font-mono">
                    {new Date(evt.timestamp).toLocaleTimeString()}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 truncate font-mono">
                  {JSON.stringify(evt.payload)}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
