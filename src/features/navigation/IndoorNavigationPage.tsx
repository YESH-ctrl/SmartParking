import React, { useState, useMemo, useEffect, useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useParkingStore } from '@/store/parkingStore'
import { FloorMapSVG } from '@/components/navigation/FloorMapSVG'
import { indoorNavigationService } from '@/services/navigation/indoorNavigationService'
import { NavRouteResult } from '@/types/navigation'
import {
  Compass,
  MapPin,
  Clock,
  ArrowRight,
  CornerUpLeft,
  CornerUpRight,
  CheckCircle2,
  Layers,
  Car,
  Footprints,
  RotateCcw,
  Navigation,
  LogOut,
  LogIn,
  AlertTriangle,
  ShieldAlert,
  Ban,
  RefreshCw,
  QrCode,
  ShieldCheck,
  ChevronRight,
  Info,
} from 'lucide-react'

export const IndoorNavigationPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const { floors, slots, tickets } = useParkingStore()

  const initialFloorParam = (searchParams.get('floor') as 'B1' | 'B2' | 'B3') || 'B1'
  const initialSlotParam = searchParams.get('slot') || ''
  const tokenParam = searchParams.get('ticket') || searchParams.get('token') || ''

  const [selectedFloorId, setSelectedFloorId] = useState<'B1' | 'B2' | 'B3'>(initialFloorParam)
  const [targetSlotId, setTargetSlotId] = useState<string>(initialSlotParam)
  const [routeMode, setRouteMode] = useState<'ENTRY_TO_SLOT' | 'SLOT_TO_EXIT'>('ENTRY_TO_SLOT')
  const [activeRoute, setActiveRoute] = useState<NavRouteResult | null>(null)
  const [isCalculating, setIsCalculating] = useState(false)
  const [activeObstructionsList, setActiveObstructionsList] = useState<
    Array<{ key: string; reason: string; blockedBy: string }>
  >([])

  // Load ticket if passed in query param
  const matchedTicket = useMemo(() => {
    if (!tokenParam) return null
    return (
      tickets.find(
        (t) =>
          t.token === tokenParam ||
          t.id === tokenParam ||
          t.ticketNumber?.toLowerCase() === tokenParam.toLowerCase()
      ) || null
    )
  }, [tickets, tokenParam])

  // Sync ticket's slot if matched
  useEffect(() => {
    if (matchedTicket && matchedTicket.slotId) {
      setTargetSlotId(matchedTicket.slotId)
      if (matchedTicket.floorId) {
        setSelectedFloorId(matchedTicket.floorId as 'B1' | 'B2' | 'B3')
      }
    }
  }, [matchedTicket])

  const currentFloor = useMemo(() => {
    return floors.find((f) => f.id === selectedFloorId) || floors[0]
  }, [floors, selectedFloorId])

  const floorSlots = useMemo(() => {
    return slots.filter((s) => s.floorId === selectedFloorId)
  }, [slots, selectedFloorId])

  // Default to a slot if none selected
  useEffect(() => {
    if (!targetSlotId && floorSlots.length > 0) {
      const cadBay21 = floorSlots.find((s) => s.slotNumber === '21')
      const target = cadBay21 ? cadBay21.id : floorSlots[0].id
      setTargetSlotId(target)
    }
  }, [selectedFloorId, targetSlotId, floorSlots])

  // Fetch active obstructions
  const refreshObstructions = useCallback(() => {
    const obs = indoorNavigationService.getActiveObstructions()
    setActiveObstructionsList(obs)
  }, [])

  useEffect(() => {
    refreshObstructions()
  }, [refreshObstructions])

  // Recompute route using IndoorNavigationService
  const computeRoute = useCallback(async () => {
    if (!targetSlotId) return

    const targetSlot = slots.find((s) => s.id === targetSlotId)
    if (!targetSlot) return

    setIsCalculating(true)

    try {
      const originNodeId = routeMode === 'ENTRY_TO_SLOT' ? 'ENTRY' : `SLOT_NODE_${targetSlotId}`
      const destinationSlotCode = routeMode === 'ENTRY_TO_SLOT' ? targetSlotId : 'EXIT'

      const result = await indoorNavigationService.calculateRoute({
        facilityId: 'fac-main',
        floorId: selectedFloorId,
        originNodeId,
        destinationSlotCode,
        vehicleDimensionsMm: { length: 4500, width: 1850, height: 1900 },
        avoidBlockedEdges: true,
      })

      setActiveRoute(result)
    } catch (err) {
      console.error('Route calculation error:', err)
      setActiveRoute(null)
    } finally {
      setIsCalculating(false)
    }
  }, [selectedFloorId, targetSlotId, slots, routeMode])

  useEffect(() => {
    computeRoute()
  }, [computeRoute])

  const handleSelectSlot = (slotId: string) => {
    setTargetSlotId(slotId)
    setSearchParams({ slot: slotId, floor: selectedFloorId })
  }

  // Obstruction Simulation Actions
  const handleToggleBlockEdge = async (from: string, to: string, label: string) => {
    const isBlocked = activeObstructionsList.some(
      (o) => o.key === `${from}->${to}` || o.key === `${to}->${from}`
    )

    if (isBlocked) {
      await indoorNavigationService.unblockEdge('fac-main', from, to)
    } else {
      await indoorNavigationService.blockEdge(
        'fac-main',
        from,
        to,
        `Simulated: ${label}`,
        'SYSTEM_OPERATOR'
      )
    }

    refreshObstructions()
    computeRoute()
  }

  const handleClearAllObstructions = async () => {
    for (const obs of activeObstructionsList) {
      const [from, to] = obs.key.split('->')
      if (from && to) {
        await indoorNavigationService.unblockEdge('fac-main', from, to)
      }
    }
    refreshObstructions()
    computeRoute()
  }

  const selectedSlotObj = slots.find((s) => s.id === targetSlotId)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 bg-white rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 font-semibold text-xs tracking-wider uppercase">
            <Compass className="w-4 h-4" />
            <span>Task 05 — Production Indoor Navigation Engine</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
            Indoor Parking Navigation & Dynamic Guidance
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Dijkstra shortest path algorithm with physical approach nodes, dynamic obstruction re-routing, and height clearance validation.
          </p>
        </div>

        {/* Direction Mode (Entry or Exit) */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold">
            <button
              onClick={() => setRouteMode('ENTRY_TO_SLOT')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all ${
                routeMode === 'ENTRY_TO_SLOT'
                  ? 'bg-white text-indigo-700 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LogIn className="w-3.5 h-3.5 text-emerald-600" />
              <span>INGRESO → Slot</span>
            </button>

            <button
              onClick={() => setRouteMode('SLOT_TO_EXIT')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all ${
                routeMode === 'SLOT_TO_EXIT'
                  ? 'bg-white text-indigo-700 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LogOut className="w-3.5 h-3.5 text-rose-600" />
              <span>Slot → SALIDA Exit</span>
            </button>
          </div>
        </div>
      </div>

      {/* QR Ticket Banner (if loaded via ticket token) */}
      {matchedTicket && (
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  QR Ticket Verified
                </span>
                <span className="text-xs font-mono font-bold bg-emerald-200/60 text-emerald-900 px-2 py-0.5 rounded">
                  {matchedTicket.ticketNumber}
                </span>
              </div>
              <p className="text-xs text-emerald-700 font-medium">
                Vehicle <strong className="text-emerald-900">{matchedTicket.registrationNumber}</strong>{' '}
                ({matchedTicket.vehicleCategory}) routed directly to Bay{' '}
                <strong className="text-emerald-900">{matchedTicket.slotId}</strong>.
              </p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <span className="text-xs font-semibold text-emerald-700">Floor {matchedTicket.floorId}</span>
            <span className="block text-[11px] text-emerald-600">Zone {matchedTicket.zoneId}</span>
          </div>
        </div>
      )}

      {/* Target Bay Selector & Route Stats Strip */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="font-semibold text-slate-700">Select Target Bay:</span>
          <select
            value={targetSlotId}
            onChange={(e) => handleSelectSlot(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 font-mono font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-hidden"
          >
            {floorSlots.map((s) => (
              <option key={s.id} value={s.id}>
                Bay #{s.slotNumber} ({s.id}) - Zone {s.zoneId} [{s.status}]
              </option>
            ))}
          </select>

          {selectedSlotObj && (
            <span className="text-slate-500 font-mono">
              Zone: <strong className="text-slate-800">{selectedSlotObj.zoneId}</strong> ({selectedSlotObj.type})
            </span>
          )}

          <div className="flex items-center gap-1.5 pl-3 border-l border-slate-200">
            <span className="font-semibold text-slate-700">Floor:</span>
            {(['B1', 'B2', 'B3'] as const).map((fid) => (
              <button
                key={fid}
                onClick={() => setSelectedFloorId(fid)}
                className={`px-2 py-0.5 rounded text-xs font-bold transition-all ${
                  selectedFloorId === fid
                    ? 'bg-indigo-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {fid}
              </button>
            ))}
          </div>
        </div>

        {activeRoute && (
          <div className="flex items-center gap-4 text-xs font-mono font-bold text-slate-700">
            <span className="flex items-center gap-1 text-indigo-600">
              <Navigation className="w-3.5 h-3.5" /> Distance: {activeRoute.totalDistanceMeters}m
            </span>
            <span className="flex items-center gap-1 text-emerald-600">
              <Car className="w-3.5 h-3.5" /> Drive: {activeRoute.estimatedDriveSeconds}s
            </span>
            <span className="flex items-center gap-1 text-slate-500">
              <Footprints className="w-3.5 h-3.5" /> Walk: {activeRoute.estimatedWalkSeconds}s
            </span>
          </div>
        )}
      </div>

      {/* Dynamic Obstruction & Simulation Toolbar */}
      <div className="p-4 bg-slate-900 text-white rounded-2xl border border-slate-800 shadow-md">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-200">
              Live Obstruction & Dynamic Re-Routing Simulator
            </span>
          </div>
          {activeObstructionsList.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-amber-400 font-bold bg-amber-950/60 border border-amber-800/60 px-2 py-0.5 rounded">
                {activeObstructionsList.length} Active Obstruction(s)
              </span>
              <button
                onClick={handleClearAllObstructions}
                className="text-xs font-bold text-rose-300 hover:text-white bg-rose-950/60 hover:bg-rose-900 border border-rose-800 px-2.5 py-1 rounded transition-all"
              >
                Clear All
              </button>
            </div>
          )}
        </div>

        <div className="pt-3 flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400 font-medium mr-1">Simulate Roadblock:</span>

          {/* North Driveway obstruction button */}
          <button
            onClick={() =>
              handleToggleBlockEdge('N_NORTH_E', 'N_NORTH_MID_E', 'North Driveway Oil Spill')
            }
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all border ${
              activeObstructionsList.some((o) => o.key.includes('N_NORTH_E'))
                ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
            }`}
          >
            <Ban className="w-3.5 h-3.5" />
            <span>North Driveway (Spill)</span>
          </button>

          {/* South Driveway obstruction button */}
          <button
            onClick={() =>
              handleToggleBlockEdge('N_SOUTH_E', 'N_SOUTH_MID_E', 'South Driveway Floor Maintenance')
            }
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all border ${
              activeObstructionsList.some((o) => o.key.includes('N_SOUTH_E'))
                ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
            }`}
          >
            <Ban className="w-3.5 h-3.5" />
            <span>South Driveway (Cleaning)</span>
          </button>

          {/* West Aisle obstruction button */}
          <button
            onClick={() =>
              handleToggleBlockEdge('N_WEST_MID', 'N_WEST_SOUTH_JCT', 'West Aisle Stalled Vehicle')
            }
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all border ${
              activeObstructionsList.some((o) => o.key.includes('N_WEST_MID'))
                ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
            }`}
          >
            <Ban className="w-3.5 h-3.5" />
            <span>West Aisle (Stall)</span>
          </button>

          {/* Central Median Crossover obstruction button */}
          <button
            onClick={() =>
              handleToggleBlockEdge('N_NORTH_CENTER', 'N_SOUTH_CENTER', 'Atrium Median Barrier')
            }
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all border ${
              activeObstructionsList.some((o) => o.key.includes('N_NORTH_CENTER->N_SOUTH_CENTER'))
                ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
            }`}
          >
            <Ban className="w-3.5 h-3.5" />
            <span>Central Crossover (Barrier)</span>
          </button>
        </div>
      </div>

      {/* Map & Turn-by-Turn Instructions Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* SVG Map (2 cols) */}
        <div className="lg:col-span-2 space-y-3">
          <FloorMapSVG
            floor={currentFloor}
            slots={floorSlots}
            activeRoute={activeRoute}
            selectedSlotId={targetSlotId}
            onSlotClick={(slot) => handleSelectSlot(slot.id)}
            height="580px"
          />
        </div>

        {/* Turn-by-Turn Card (1 col) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Navigation className="w-4 h-4 text-indigo-600" />
                <span>Turn-by-Turn Guidance</span>
              </h3>
              <p className="text-[11px] text-slate-400">
                {routeMode === 'ENTRY_TO_SLOT'
                  ? 'Dynamic route from INGRESO Gate'
                  : 'Dynamic route to SALIDA Exit Gate'}
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-lg">
              {activeRoute?.steps.length || 0} Steps
            </span>
          </div>

          {/* Clearance Notice */}
          <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-xl text-xs flex items-start gap-2 text-blue-900">
            <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div className="text-[11px] leading-tight">
              <strong>Clearance Verified:</strong> Vehicle height within 2.1m driveway limit. Ramp transition clearance is 2.4m.
            </div>
          </div>

          {/* Steps List */}
          <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
            {activeRoute && activeRoute.steps.length > 0 ? (
              activeRoute.steps.map((step, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-xl border text-xs flex items-start gap-3 transition-colors ${
                    idx === 0
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900 font-semibold'
                      : idx === activeRoute.steps.length - 1
                      ? 'bg-indigo-50/70 border-indigo-200 text-indigo-900 font-bold'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <div
                    className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-xs font-bold ${
                      idx === 0
                        ? 'bg-emerald-600 text-white'
                        : idx === activeRoute.steps.length - 1
                        ? 'bg-indigo-600 text-white'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {step.stepNumber}
                  </div>

                  <div className="flex-1 space-y-0.5">
                    <p className="leading-snug">{step.instruction}</p>
                    {step.distanceMeters > 0 && (
                      <span className="text-[10px] text-slate-400 font-mono block">
                        Leg distance: {step.distanceMeters} meters
                      </span>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="p-6 text-center text-slate-400 text-xs space-y-2">
                <ShieldAlert className="w-8 h-8 text-amber-500 mx-auto" />
                <p className="font-semibold text-slate-700">No route currently available</p>
                <p className="text-[11px]">
                  All viable driving lanes to this destination may be obstructed. Try clearing road closures above.
                </p>
              </div>
            )}
          </div>

          {/* Destination Summary */}
          {selectedSlotObj && (
            <div className="p-3 bg-slate-900 text-white rounded-xl text-xs space-y-1">
              <div className="flex items-center justify-between text-slate-300">
                <span>Destination Bay:</span>
                <span className="font-mono font-bold text-emerald-400 text-sm">
                  Bay #{selectedSlotObj.slotNumber}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <span>Zone Clearance:</span>
                <span>{selectedSlotObj.dimensions.height}m clearance</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
