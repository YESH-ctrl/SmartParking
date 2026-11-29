import React, { useState, useRef, useEffect } from 'react'
import { ParkingSlot, ParkingFloor, ParkingSlotStatus } from '@/types/parking'
import { NavRouteResult } from '@/types/navigation'
import { SimulatedVehicle } from '@/types/simulation'
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  RotateCcw,
  Layers,
  Eye,
  EyeOff,
  Navigation,
  Car,
  Camera,
  CheckCircle,
  AlertTriangle,
  Zap,
  Info
} from 'lucide-react'

interface FloorMapSVGProps {
  floor: ParkingFloor
  slots: ParkingSlot[]
  activeRoute?: NavRouteResult | null
  selectedSlotId?: string | null
  highlightedSlotId?: string | null
  onSlotClick?: (slot: ParkingSlot) => void
  showDrivingLanes?: boolean
  showBlueprintOverlayDefault?: boolean
  interactive?: boolean
  className?: string
  height?: string
  simulatedVehicles?: SimulatedVehicle[]
  showVehicleMarkers?: boolean
  showNavigationPaths?: boolean
  showCameraCoverage?: boolean
  onVehicleClick?: (vehicle: SimulatedVehicle) => void
  blueprintImageUrl?: string
}

export const FloorMapSVG: React.FC<FloorMapSVGProps> = ({
  floor,
  slots,
  activeRoute,
  selectedSlotId,
  highlightedSlotId,
  onSlotClick,
  showDrivingLanes = true,
  showBlueprintOverlayDefault = false,
  interactive = true,
  className = '',
  height = '620px',
  simulatedVehicles = [],
  showVehicleMarkers = true,
  showNavigationPaths = true,
  showCameraCoverage = false,
  onVehicleClick,
  blueprintImageUrl = '/Parking_slot.jpeg',
}) => {
  const containerRef = useRef<HTMLDivElement>(null)
  const [hoveredSlot, setHoveredSlot] = useState<ParkingSlot | null>(null)
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 })

  // Pan & Zoom state
  const [zoom, setZoom] = useState(1.0)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 })
  const [isFullscreen, setIsFullscreen] = useState(false)

  // Blueprint Image Layer toggle
  const [showBlueprintOverlay, setShowBlueprintOverlay] = useState(showBlueprintOverlayDefault)
  const [blueprintOpacity, setBlueprintOpacity] = useState(0.45)
  const [showArrows, setShowArrows] = useState(true)
  const [showSlotLabels, setShowSlotLabels] = useState(true)
  const [showVehicles, setShowVehicles] = useState(showVehicleMarkers)
  const [showPaths, setShowPaths] = useState(showNavigationPaths)
  const [showCameras, setShowCameras] = useState(showCameraCoverage)

  // Color mapping based on Master Specification
  const getSlotStyle = (slot: ParkingSlot) => {
    const isSelected = slot.id === selectedSlotId || slot.id === highlightedSlotId
    if (isSelected) {
      return {
        fill: '#6366f1',
        stroke: '#818cf8',
        strokeWidth: 2.5,
        textColor: '#ffffff',
        filter: 'url(#selectedGlow)',
      }
    }

    if (!slot.isEnabled || slot.status === 'OUT_OF_SERVICE') {
      return { fill: '#475569', stroke: '#64748b', strokeWidth: 1.2, textColor: '#94a3b8' } // Grey: Disabled
    }

    switch (slot.status) {
      case 'FREE':
        return { fill: '#059669', stroke: '#10b981', strokeWidth: 1.2, textColor: '#ecfdf5' } // Green: Available
      case 'OCCUPIED':
        return { fill: '#dc2626', stroke: '#ef4444', strokeWidth: 1.2, textColor: '#fee2e2' } // Red: Occupied
      case 'RESERVED':
        return { fill: '#2563eb', stroke: '#3b82f6', strokeWidth: 1.5, textColor: '#eff6ff' } // Blue: Reserved / Allocated
      case 'RELEASING':
        return { fill: '#d97706', stroke: '#f59e0b', strokeWidth: 1.5, textColor: '#fffbeb' } // Orange: Releasing
      case 'PENDING_VERIFICATION':
        return { fill: '#ea580c', stroke: '#f97316', strokeWidth: 1.5, textColor: '#fff7ed' } // Orange: Verification Required
      default:
        return { fill: '#475569', stroke: '#64748b', strokeWidth: 1, textColor: '#94a3b8' }
    }
  }

  // Handle Drag / Pan (Active only in Fullscreen to keep standard view constant and fitted to frame)
  const handleMouseDown = (e: React.MouseEvent) => {
    if (!interactive || !isFullscreen) return
    if (e.button === 0) {
      setIsDragging(true)
      setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y })
    }
  }

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isFullscreen) return
    if (isDragging) {
      setPan({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y,
      })
    }
  }

  const handleMouseUp = () => {
    setIsDragging(false)
  }

  const handleWheel = (e: React.WheelEvent) => {
    if (!interactive || !isFullscreen) return
    e.preventDefault()
    const zoomFactor = e.deltaY < 0 ? 1.12 : 0.88
    setZoom(prev => Math.min(Math.max(0.6, prev * zoomFactor), 4.0))
  }

  const handleResetView = () => {
    setZoom(1.0)
    setPan({ x: 0, y: 0 })
  }

  const toggleFullscreen = () => {
    if (!containerRef.current) return
    if (!isFullscreen) {
      setIsFullscreen(true)
      if (containerRef.current.requestFullscreen) {
        containerRef.current.requestFullscreen().catch(() => {})
      }
    } else {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {})
      }
      setIsFullscreen(false)
      handleResetView()
    }
  }

  // Listen for native fullscreen changes & Escape key
  useEffect(() => {
    const handleFullscreenChange = () => {
      const isDocFs = !!document.fullscreenElement
      setIsFullscreen(isDocFs)
      if (!isDocFs) {
        handleResetView()
      }
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) {
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {})
        }
        setIsFullscreen(false)
        handleResetView()
      }
    }

    document.addEventListener('fullscreenchange', handleFullscreenChange)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isFullscreen])

  // Filter slots for this floor
  const floorSlots = slots.filter(s => s.floorId === floor.id)

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden bg-[#111622] rounded-2xl border border-slate-800 shadow-2xl flex flex-col ${
        isFullscreen ? 'fixed inset-0 z-[9999] w-screen h-screen !max-w-none !max-h-none rounded-none border-0' : ''
      } ${className}`}
      style={{ height: isFullscreen ? '100vh' : height }}
    >
      {/* Top Map Toolbar */}
      <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none z-20 text-xs">
        {/* Floor and Meta Badge */}
        <div className="flex items-center gap-2.5 bg-slate-900/90 backdrop-blur-md px-3.5 py-2 rounded-xl border border-slate-700/80 text-slate-200 pointer-events-auto shadow-lg">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
            <span className="font-bold text-white text-sm tracking-wide">{floor.name}</span>
          </div>
          <span className="text-slate-500">|</span>
          <span className="text-slate-300 font-mono text-[11px]">{floorSlots.length} Slots (CAD 1-111)</span>
          <span className="text-slate-500">|</span>
          <span className="text-emerald-400 font-mono text-[11px] font-semibold">
            {floorSlots.filter(s => s.status === 'FREE').length} Available
          </span>
        </div>

        {/* Right Action Controls: Fullscreen button in standard view, full control panel in Fullscreen */}
        {!isFullscreen ? (
          <button
            onClick={toggleFullscreen}
            className="flex items-center gap-2 bg-slate-900/90 hover:bg-slate-800 text-slate-200 hover:text-white px-3 py-1.5 rounded-xl border border-slate-700/80 hover:border-indigo-500/50 shadow-lg pointer-events-auto transition-all text-xs font-semibold group cursor-pointer"
            title="Expand to Fullscreen for Zoom, Pan & All Layer Controls"
          >
            <Maximize2 className="w-3.5 h-3.5 text-indigo-400 group-hover:scale-110 transition-transform" />
            <span>Full Screen</span>
          </button>
        ) : (
          <div className="flex items-center gap-2 bg-slate-900/90 backdrop-blur-md p-1.5 rounded-xl border border-slate-700/80 pointer-events-auto shadow-lg animate-in fade-in duration-200">
            {/* Blueprint Overlay Toggle */}
            <button
              onClick={() => setShowBlueprintOverlay(!showBlueprintOverlay)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                showBlueprintOverlay
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
              title="Toggle original CAD Blueprint overlay"
            >
              <Layers className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Blueprint Overlay</span>
            </button>

            {showBlueprintOverlay && (
              <input
                type="range"
                min="0.1"
                max="1.0"
                step="0.05"
                value={blueprintOpacity}
                onChange={e => setBlueprintOpacity(parseFloat(e.target.value))}
                className="w-16 h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                title={`Blueprint Opacity: ${Math.round(blueprintOpacity * 100)}%`}
              />
            )}

            {/* Toggle Labels */}
            <button
              onClick={() => setShowSlotLabels(!showSlotLabels)}
              className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                showSlotLabels ? 'text-indigo-400 bg-indigo-500/10' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
              title="Toggle Slot Numbers"
            >
              {showSlotLabels ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            </button>

            {/* Toggle Camera Coverage */}
            <button
              onClick={() => setShowCameras(!showCameras)}
              className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                showCameras ? 'text-purple-400 bg-purple-500/20' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
              title="Toggle Camera Coverage Cones (CAM-01 - CAM-06)"
            >
              <Camera className="w-4 h-4" />
            </button>

            {/* Toggle Simulated Vehicle Markers */}
            <button
              onClick={() => setShowVehicles(!showVehicles)}
              className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                showVehicles ? 'text-emerald-400 bg-emerald-500/20' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
              title="Toggle Moving Vehicle Markers"
            >
              <Car className="w-4 h-4" />
            </button>

            {/* Toggle Navigation Routes */}
            <button
              onClick={() => setShowPaths(!showPaths)}
              className={`p-1.5 rounded-lg transition-all cursor-pointer ${
                showPaths ? 'text-indigo-400 bg-indigo-500/20' : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
              title="Toggle Navigation Route Paths"
            >
              <Navigation className="w-4 h-4" />
            </button>

            {/* Zoom In */}
            <button
              onClick={() => setZoom(z => Math.min(4.0, z * 1.25))}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-all cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn className="w-4 h-4" />
            </button>

            {/* Zoom Out */}
            <button
              onClick={() => setZoom(z => Math.max(0.6, z / 1.25))}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-all cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>

            {/* Reset View */}
            <button
              onClick={handleResetView}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-all cursor-pointer"
              title="Fit to Screen / Reset"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            {/* Exit Fullscreen */}
            <button
              onClick={toggleFullscreen}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-all text-xs font-semibold cursor-pointer shadow-sm"
              title="Exit Fullscreen (Esc)"
            >
              <Minimize2 className="w-4 h-4" />
              <span className="hidden sm:inline">Exit Full Screen</span>
            </button>
          </div>
        )}
      </div>

      {/* SVG Canvas Area */}
      <div
        className={`w-full h-full flex-1 select-none ${
          isFullscreen ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
        }`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onWheel={handleWheel}
      >
        <svg
          viewBox="0 0 736 434"
          preserveAspectRatio="xMidYMid meet"
          className="w-full h-full"
          style={{
            transform: isFullscreen ? `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` : 'none',
            transformOrigin: 'center center',
            transition: isDragging ? 'none' : 'transform 0.15s ease-out',
          }}
        >
          <defs>
            {/* Blueprint Hatching Pattern for Corner Curbs and Sidewalks */}
            <pattern id="cadHatch" width="6" height="6" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
              <line x1="0" y1="0" x2="0" y2="6" stroke="#475569" strokeWidth="0.8" strokeOpacity="0.4" />
            </pattern>

            {/* Subtle Engineering Grid Pattern */}
            <pattern id="cadGrid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#1e293b" strokeWidth="0.5" strokeOpacity="0.7" />
            </pattern>

            {/* Glowing filter for selected slot */}
            <filter id="selectedGlow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>

            {/* Glowing filter for navigation route */}
            <filter id="navRouteGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="2.5" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>

            {/* Arrow Marker for Directional Lanes */}
            <marker id="arrowRed" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#ef4444" />
            </marker>
          </defs>

          {/* 1. Dark CAD Background */}
          <rect width="736" height="434" fill="#0d1117" />
          <rect width="736" height="434" fill="url(#cadGrid)" />

          {/* 2. Optional Blueprint Image Overlay Layer */}
          {showBlueprintOverlay && (
            <image
              href={blueprintImageUrl}
              x="0"
              y="0"
              width="736"
              height="434"
              opacity={blueprintOpacity}
              preserveAspectRatio="none"
            />
          )}

          {/* 3. Outer Architectural Perimeter Walls & Sidewalks */}
          {/* Top curb / wall */}
          <rect x="23" y="23" width="690" height="12" fill="#1e293b" stroke="#facc15" strokeWidth="1.2" />
          <rect x="23" y="23" width="690" height="12" fill="url(#cadHatch)" />

          {/* Left top curb */}
          <rect x="23" y="35" width="12" height="42" fill="#1e293b" stroke="#facc15" strokeWidth="1.2" />
          {/* Right top curb */}
          <rect x="701" y="35" width="12" height="42" fill="#1e293b" stroke="#facc15" strokeWidth="1.2" />

          {/* Corner sidewalk patches (Banqueta) */}
          <rect x="23" y="35" width="52" height="42" fill="#1e293b" fillOpacity="0.4" stroke="#facc15" strokeWidth="0.8" />
          <rect x="23" y="35" width="52" height="42" fill="url(#cadHatch)" />

          <rect x="657" y="35" width="56" height="42" fill="#1e293b" fillOpacity="0.4" stroke="#facc15" strokeWidth="0.8" />
          <rect x="657" y="35" width="56" height="42" fill="url(#cadHatch)" />

          {/* Bottom Banqueta (Sidewalk) & Street (CALLE) */}
          <rect x="23" y="337" width="690" height="34" fill="#1e293b" stroke="#facc15" strokeWidth="1.5" />
          <rect x="23" y="337" width="690" height="34" fill="url(#cadHatch)" />
          <text x="368" y="358" textAnchor="middle" fill="#94a3b8" fontSize="10" fontWeight="bold" letterSpacing="4">
            BANQUETA
          </text>
          <text x="210" y="358" textAnchor="middle" fill="#94a3b8" fontSize="9" fontWeight="bold" letterSpacing="3">
            BANQUETA
          </text>
          <text x="530" y="358" textAnchor="middle" fill="#94a3b8" fontSize="9" fontWeight="bold" letterSpacing="3">
            BANQUETA
          </text>

          {/* Street (CALLE) along the bottom */}
          <rect x="0" y="371" width="736" height="63" fill="#090d16" />
          <line x1="0" y1="371" x2="736" y2="371" stroke="#facc15" strokeWidth="1.5" />
          <text x="368" y="420" textAnchor="middle" fill="#64748b" fontSize="11" fontWeight="bold" letterSpacing="6">
            CALLE (MAIN STREET)
          </text>

          {/* 4. Central Raised Medians / Concrete Curbs */}
          {/* West half of Central Median */}
          <rect x="138" y="163" width="220" height="32" rx="4" fill="#1e293b" stroke="#facc15" strokeWidth="1.2" />
          <rect x="138" y="163" width="220" height="32" rx="4" fill="url(#cadHatch)" />
          {/* East half of Central Median */}
          <rect x="376" y="163" width="220" height="32" rx="4" fill="#1e293b" stroke="#facc15" strokeWidth="1.2" />
          <rect x="376" y="163" width="220" height="32" rx="4" fill="url(#cadHatch)" />

          {/* End caps on median */}
          <path d="M 138 163 C 122 163, 122 195, 138 195 Z" fill="#1e293b" stroke="#facc15" strokeWidth="1.2" />
          <path d="M 596 163 C 612 163, 612 195, 596 195 Z" fill="#1e293b" stroke="#facc15" strokeWidth="1.2" />

          {/* Central Median Gap / Elevator Lobby */}
          <rect x="360" y="165" width="14" height="28" fill="#0284c7" rx="3" stroke="#38bdf8" strokeWidth="1" />
          <text x="367" y="183" textAnchor="middle" fill="#ffffff" fontSize="7" fontWeight="bold">LIFT</text>

          {/* 5. Security Booth Structures (Blue shapes at INGRESO and SALIDA) */}
          {/* Left Booth (Salida) */}
          <polygon
            points="137,291 160,291 160,325 148,325 148,308 137,308"
            fill="#1d4ed8"
            stroke="#60a5fa"
            strokeWidth="1.2"
          />
          <text x="148" y="303" textAnchor="middle" fill="#bfdbfe" fontSize="6.5" fontWeight="bold">BOOTH</text>

          {/* Right Booth (Ingreso) */}
          <polygon
            points="574,291 597,291 597,308 586,308 586,325 574,325"
            fill="#1d4ed8"
            stroke="#60a5fa"
            strokeWidth="1.2"
          />
          <text x="586" y="303" textAnchor="middle" fill="#bfdbfe" fontSize="6.5" fontWeight="bold">BOOTH</text>

          {/* 6. Gates & Entry/Exit Signs */}
          {/* INGRESO Gate (Bottom Right) */}
          <g transform="translate(645, 395)">
            <polygon points="-12,18 12,18 0,0" fill="#22c55e" stroke="#16a34a" strokeWidth="1" />
            <text x="0" y="27" textAnchor="middle" fill="#4ade80" fontSize="9" fontWeight="bold" letterSpacing="1">
              INGRESO (ENTRY)
            </text>
          </g>

          {/* SALIDA Gate (Bottom Left) */}
          <g transform="translate(95, 395)">
            <polygon points="-12,0 12,0 0,18" fill="#ef4444" stroke="#dc2626" strokeWidth="1" />
            <text x="0" y="27" textAnchor="middle" fill="#f87171" fontSize="9" fontWeight="bold" letterSpacing="1">
              SALIDA (EXIT)
            </text>
          </g>

          {/* 7. Driving Lanes Guide Markings & Traffic Flow Arrows (CAD Red Arrows) */}
          {showDrivingLanes && (
            <g opacity={showBlueprintOverlay ? 0.4 : 0.85}>
              {/* North Lane Centerlines */}
              <line x1="125" y1="95" x2="630" y2="95" stroke="#ef4444" strokeWidth="0.8" strokeDasharray="6 4" />
              {/* South Lane Centerlines */}
              <line x1="125" y1="265" x2="630" y2="265" stroke="#ef4444" strokeWidth="0.8" strokeDasharray="6 4" />
              {/* East Lane Centerline */}
              <line x1="635" y1="95" x2="635" y2="360" stroke="#ef4444" strokeWidth="0.8" strokeDasharray="6 4" />
              {/* West Lane Centerline */}
              <line x1="110" y1="95" x2="110" y2="360" stroke="#ef4444" strokeWidth="0.8" strokeDasharray="6 4" />

              {/* Red Directional Traffic Arrows matching blueprint */}
              {showArrows && (
                <g>
                  {/* East Lane: northbound arrow */}
                  <line x1="635" y1="220" x2="635" y2="180" stroke="#ef4444" strokeWidth="1.8" markerEnd="url(#arrowRed)" />
                  <line x1="635" y1="340" x2="635" y2="300" stroke="#ef4444" strokeWidth="1.8" markerEnd="url(#arrowRed)" />

                  {/* North Lane: westbound arrow & eastbound arrow */}
                  <line x1="380" y1="88" x2="330" y2="88" stroke="#ef4444" strokeWidth="1.8" markerEnd="url(#arrowRed)" />
                  <line x1="200" y1="88" x2="150" y2="88" stroke="#ef4444" strokeWidth="1.8" markerEnd="url(#arrowRed)" />
                  <line x1="560" y1="88" x2="510" y2="88" stroke="#ef4444" strokeWidth="1.8" markerEnd="url(#arrowRed)" />

                  <line x1="150" y1="102" x2="200" y2="102" stroke="#ef4444" strokeWidth="1.8" markerEnd="url(#arrowRed)" />
                  <line x1="330" y1="102" x2="380" y2="102" stroke="#ef4444" strokeWidth="1.8" markerEnd="url(#arrowRed)" />
                  <line x1="510" y1="102" x2="560" y2="102" stroke="#ef4444" strokeWidth="1.8" markerEnd="url(#arrowRed)" />

                  {/* West Lane: southbound arrow */}
                  <line x1="110" y1="180" x2="110" y2="220" stroke="#ef4444" strokeWidth="1.8" markerEnd="url(#arrowRed)" />
                  <line x1="110" y1="290" x2="110" y2="330" stroke="#ef4444" strokeWidth="1.8" markerEnd="url(#arrowRed)" />

                  {/* South Lane: westbound arrow & eastbound arrow */}
                  <line x1="380" y1="258" x2="330" y2="258" stroke="#ef4444" strokeWidth="1.8" markerEnd="url(#arrowRed)" />
                  <line x1="200" y1="258" x2="150" y2="258" stroke="#ef4444" strokeWidth="1.8" markerEnd="url(#arrowRed)" />
                  <line x1="560" y1="258" x2="510" y2="258" stroke="#ef4444" strokeWidth="1.8" markerEnd="url(#arrowRed)" />

                  <line x1="150" y1="272" x2="200" y2="272" stroke="#ef4444" strokeWidth="1.8" markerEnd="url(#arrowRed)" />
                  <line x1="330" y1="272" x2="380" y2="272" stroke="#ef4444" strokeWidth="1.8" markerEnd="url(#arrowRed)" />
                  <line x1="510" y1="272" x2="560" y2="272" stroke="#ef4444" strokeWidth="1.8" markerEnd="url(#arrowRed)" />
                </g>
              )}
            </g>
          )}

          {/* 8. Render All 111 Parking Slots */}
          {floorSlots.map(slot => {
            const style = getSlotStyle(slot)
            const { x, y, width, height, orientation } = slot.coordinates
            const isSelected = slot.id === selectedSlotId || slot.id === highlightedSlotId
            const isOccupied = slot.status === 'OCCUPIED'

            return (
              <g
                key={slot.id}
                onClick={e => {
                  e.stopPropagation()
                  onSlotClick?.(slot)
                }}
                onMouseEnter={e => {
                  setHoveredSlot(slot)
                  const rect = containerRef.current?.getBoundingClientRect()
                  if (rect) {
                    setTooltipPos({
                      x: e.clientX - rect.left,
                      y: e.clientY - rect.top,
                    })
                  }
                }}
                onMouseLeave={() => setHoveredSlot(null)}
                className="cursor-pointer transition-all duration-150"
              >
                {/* Slot Bay Rectangle */}
                <rect
                  x={x}
                  y={y}
                  width={width}
                  height={height}
                  rx="2"
                  fill={style.fill}
                  fillOpacity={showBlueprintOverlay ? 0.75 : 0.88}
                  stroke={style.stroke}
                  strokeWidth={style.strokeWidth}
                  filter={isSelected ? style.filter : undefined}
                />

                {/* Accessible / Handicap Icon or Hatch */}
                {slot.isAccessible && (
                  <g transform={`translate(${x + 2}, ${y + 2})`}>
                    <rect width="7" height="7" rx="1.5" fill="#3b82f6" />
                    <text x="3.5" y="5.8" textAnchor="middle" fill="#ffffff" fontSize="5" fontWeight="bold">♿</text>
                  </g>
                )}

                {/* EV Charging Icon */}
                {slot.hasEvCharging && (
                  <circle cx={x + width - 4} cy={y + 4} r="2.5" fill="#10b981" />
                )}

                {/* Parked Vehicle Top-Down Silhouette when OCCUPIED */}
                {isOccupied && (
                  <g opacity="0.95">
                    {orientation === 'V' ? (
                      // Vertical car shape
                      <rect
                        x={x + 2.5}
                        y={y + 5}
                        width={width - 5}
                        height={height - 10}
                        rx="3.5"
                        fill="#b91c1c"
                        stroke="#f87171"
                        strokeWidth="0.8"
                      />
                    ) : (
                      // Horizontal car shape
                      <rect
                        x={x + 5}
                        y={y + 2.5}
                        width={width - 10}
                        height={height - 5}
                        rx="3.5"
                        fill="#b91c1c"
                        stroke="#f87171"
                        strokeWidth="0.8"
                      />
                    )}
                  </g>
                )}

                {/* Slot Number Label (Blueprint 1-111) */}
                {showSlotLabels && (
                  <text
                    x={x + width / 2}
                    y={y + height / 2 + 3}
                    textAnchor="middle"
                    fill={style.textColor}
                    fontSize={width < 22 ? '7' : '8.5'}
                    fontWeight="800"
                    fontFamily="monospace"
                  >
                    {slot.slotNumber}
                  </text>
                )}
              </g>
            )
          })}

          {/* 9. Active Dijkstra Navigation Route Layer */}
          {activeRoute && activeRoute.svgPathData && (
            <g>
              {/* Outer Glowing Path */}
              <path
                d={activeRoute.svgPathData}
                fill="none"
                stroke="#6366f1"
                strokeWidth="7"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeOpacity="0.45"
                filter="url(#navRouteGlow)"
              />

              {/* Animated Dashed Route Line */}
              <path
                d={activeRoute.svgPathData}
                fill="none"
                stroke="#818cf8"
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray="6 4"
                className="animate-pulse"
              />

              {/* Start Point (Entrance) Marker */}
              {activeRoute.nodes[0] && (
                <g transform={`translate(${activeRoute.nodes[0].x}, ${activeRoute.nodes[0].y})`}>
                  <circle r="9" fill="#10b981" fillOpacity="0.4" className="animate-ping" />
                  <circle r="5" fill="#10b981" stroke="#ffffff" strokeWidth="1.5" />
                </g>
              )}

              {/* Target Point (Bay) Marker */}
              {activeRoute.nodes.length > 0 && (
                <g
                  transform={`translate(${activeRoute.nodes[activeRoute.nodes.length - 1].x}, ${activeRoute.nodes[activeRoute.nodes.length - 1].y})`}
                >
                  <circle r="11" fill="#6366f1" fillOpacity="0.5" className="animate-ping" />
                  <circle r="6" fill="#818cf8" stroke="#ffffff" strokeWidth="2" />
                  <polygon points="-3,-10 3,-10 0,-5" fill="#818cf8" />
                </g>
              )}
            </g>
          )}

          {/* 10. Camera Coverage Cones (CAM-01 through CAM-06) */}
          {showCameras && (
            <g id="cameraCoverageLayer" opacity="0.9">
              {/* CAM-01: Entrance ANPR */}
              <g transform="translate(645, 395)">
                <path d="M 0 0 L -40 -90 L 40 -90 Z" fill="#8b5cf6" fillOpacity="0.2" stroke="#a78bfa" strokeWidth="1.2" strokeDasharray="4 3" />
                <circle cx="0" cy="0" r="5" fill="#8b5cf6" stroke="#ffffff" strokeWidth="1.5" />
                <text x="0" y="-95" textAnchor="middle" fill="#c4b5fd" fontSize="7.5" fontWeight="bold">CAM-01 (ANPR INGRESO)</text>
              </g>

              {/* CAM-02: East & Southeast Bays */}
              <g transform="translate(680, 160)">
                <path d="M 0 0 L -85 -75 L -85 75 Z" fill="#8b5cf6" fillOpacity="0.18" stroke="#a78bfa" strokeWidth="1.2" strokeDasharray="4 3" />
                <circle cx="0" cy="0" r="5" fill="#8b5cf6" stroke="#ffffff" strokeWidth="1.5" />
                <text x="-90" y="0" textAnchor="end" fill="#c4b5fd" fontSize="7.5" fontWeight="bold">CAM-02 (EAST BAY 1-8)</text>
              </g>

              {/* CAM-03: North Bays */}
              <g transform="translate(367, 35)">
                <path d="M 0 0 L -200 55 L 200 55 Z" fill="#8b5cf6" fillOpacity="0.18" stroke="#a78bfa" strokeWidth="1.2" strokeDasharray="4 3" />
                <circle cx="0" cy="0" r="5" fill="#8b5cf6" stroke="#ffffff" strokeWidth="1.5" />
                <text x="0" y="68" textAnchor="middle" fill="#c4b5fd" fontSize="7.5" fontWeight="bold">CAM-03 (NORTH ROW 9-37)</text>
              </g>

              {/* CAM-04: West Bays & SALIDA Exit */}
              <g transform="translate(95, 360)">
                <path d="M 0 0 L 40 -90 L -40 -90 Z" fill="#8b5cf6" fillOpacity="0.2" stroke="#a78bfa" strokeWidth="1.2" strokeDasharray="4 3" />
                <circle cx="0" cy="0" r="5" fill="#8b5cf6" stroke="#ffffff" strokeWidth="1.5" />
                <text x="0" y="-95" textAnchor="middle" fill="#c4b5fd" fontSize="7.5" fontWeight="bold">CAM-04 (WEST & SALIDA)</text>
              </g>

              {/* CAM-05: Center South Bays */}
              <g transform="translate(367, 265)">
                <path d="M 0 0 L -160 -55 L 160 -55 Z" fill="#8b5cf6" fillOpacity="0.18" stroke="#a78bfa" strokeWidth="1.2" strokeDasharray="4 3" />
                <circle cx="0" cy="0" r="5" fill="#8b5cf6" stroke="#ffffff" strokeWidth="1.5" />
                <text x="0" y="-60" textAnchor="middle" fill="#c4b5fd" fontSize="7.5" fontWeight="bold">CAM-05 (CENTER SOUTH 68-89)</text>
              </g>

              {/* CAM-06: Center North Bays */}
              <g transform="translate(367, 95)">
                <path d="M 0 0 L -160 55 L 160 55 Z" fill="#8b5cf6" fillOpacity="0.18" stroke="#a78bfa" strokeWidth="1.2" strokeDasharray="4 3" />
                <circle cx="0" cy="0" r="5" fill="#8b5cf6" stroke="#ffffff" strokeWidth="1.5" />
                <text x="0" y="45" textAnchor="middle" fill="#c4b5fd" fontSize="7.5" fontWeight="bold">CAM-06 (CENTER NORTH 90-111)</text>
              </g>
            </g>
          )}

          {/* 11. Multi-Vehicle Dynamic Navigation Paths */}
          {showPaths && simulatedVehicles.map(veh => {
            if (veh.status === 'EXITED' || !veh.route || !veh.route.svgPathData) return null
            return (
              <g key={`route-${veh.id}`} opacity="0.8">
                <path
                  d={veh.route.svgPathData}
                  fill="none"
                  stroke={veh.color}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeDasharray="5 3"
                  className="animate-pulse"
                />
              </g>
            )
          })}

          {/* 12. Animated Moving Vehicle Markers */}
          {showVehicles && simulatedVehicles.map(veh => {
            if (veh.status === 'EXITED') return null
            const { x, y, angle } = veh.currentPos
            const isMoving = veh.status === 'MOVING_TO_SLOT' || veh.status === 'MOVING_TO_EXIT'

            return (
              <g
                key={`sim-veh-${veh.id}`}
                transform={`translate(${x}, ${y})`}
                onClick={(e) => {
                  e.stopPropagation()
                  onVehicleClick?.(veh)
                }}
                className="cursor-pointer transition-transform duration-75"
              >
                {/* Rotated Vehicle Body */}
                <g transform={`rotate(${angle})`}>
                  {/* Headlight beam projection when moving */}
                  {isMoving && (
                    <polygon
                      points="10,-4 28,-10 28,10 10,4"
                      fill="#fef08a"
                      fillOpacity="0.4"
                    />
                  )}

                  {/* Chassis Shadow */}
                  <rect x="-10" y="-5.5" width="20" height="11" rx="3" fill="#000000" fillOpacity="0.4" transform="translate(1, 1)" />

                  {/* Vehicle Body */}
                  <rect
                    x="-10"
                    y="-5.5"
                    width="20"
                    height="11"
                    rx="2.5"
                    fill={veh.color}
                    stroke="#ffffff"
                    strokeWidth="1.2"
                  />

                  {/* Windshield */}
                  <rect x="2" y="-4" width="4" height="8" rx="1" fill="#0f172a" fillOpacity="0.85" />

                  {/* Rear Glass */}
                  <rect x="-7.5" y="-4" width="2.5" height="8" rx="1" fill="#0f172a" fillOpacity="0.85" />

                  {/* Wheels */}
                  <rect x="-7" y="-6.5" width="4" height="1.5" rx="0.5" fill="#020617" />
                  <rect x="3" y="-6.5" width="4" height="1.5" rx="0.5" fill="#020617" />
                  <rect x="-7" y="5" width="4" height="1.5" rx="0.5" fill="#020617" />
                  <rect x="3" y="5" width="4" height="1.5" rx="0.5" fill="#020617" />
                </g>

                {/* Floating License Plate Tag */}
                <g transform="translate(0, -14)">
                  <rect
                    x="-28"
                    y="-8"
                    width="56"
                    height="12"
                    rx="3"
                    fill="#090d16"
                    fillOpacity="0.92"
                    stroke={veh.color}
                    strokeWidth="1.2"
                  />
                  <text
                    x="0"
                    y="1"
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="6.5"
                    fontWeight="bold"
                    fontFamily="monospace"
                  >
                    {veh.registrationNumber}
                  </text>
                </g>

                {/* Pulse Ring when moving */}
                {isMoving && (
                  <circle r="15" fill="none" stroke={veh.color} strokeWidth="1.2" strokeDasharray="3 3" className="animate-spin" />
                )}
              </g>
            )
          })}
        </svg>
      </div>

      {/* Hover Floating Details Tooltip */}
      {hoveredSlot && (
        <div
          className="absolute pointer-events-none bg-slate-950/95 text-white p-3 rounded-xl border border-slate-700/80 shadow-2xl text-xs space-y-1.5 z-30 backdrop-blur-md"
          style={{
            bottom: '16px',
            left: '16px',
            minWidth: '220px',
            maxWidth: '300px',
          }}
        >
          <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-1.5">
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-sm text-indigo-400 font-mono">
                Bay #{hoveredSlot.slotNumber}
              </span>
              <span className="text-[10px] text-slate-400">({hoveredSlot.id})</span>
            </div>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                hoveredSlot.status === 'FREE'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : hoveredSlot.status === 'OCCUPIED'
                  ? 'bg-rose-500/20 text-rose-300'
                  : hoveredSlot.status === 'RESERVED'
                  ? 'bg-blue-500/20 text-blue-300'
                  : hoveredSlot.status === 'PENDING_VERIFICATION'
                  ? 'bg-purple-500/20 text-purple-300'
                  : 'bg-slate-500/20 text-slate-300'
              }`}
            >
              {hoveredSlot.status}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] text-slate-300">
            <div>Type: <span className="text-white font-medium">{hoveredSlot.type}</span></div>
            <div>Zone: <span className="text-white font-medium">{hoveredSlot.zoneId}</span></div>
            <div>Size: <span className="font-mono text-white">{hoveredSlot.dimensions.length}m × {hoveredSlot.dimensions.width}m</span></div>
            <div>Distance: <span className="font-mono text-white">{hoveredSlot.entryDistanceMeters}m</span></div>
            <div>Camera: <span className="font-mono text-indigo-300">{hoveredSlot.associatedCameraId || 'CAM-01'}</span></div>
            <div>Floor: <span className="text-white font-medium">{hoveredSlot.floorId}</span></div>
          </div>

          {hoveredSlot.currentVehicleReg && (
            <div className="pt-1 border-t border-slate-800 text-[11px] text-slate-300 flex items-center justify-between">
              <span>Vehicle:</span>
              <span className="font-mono text-amber-400 font-bold">{hoveredSlot.currentVehicleReg}</span>
            </div>
          )}

          {(hoveredSlot.hasEvCharging || hoveredSlot.isAccessible) && (
            <div className="flex items-center gap-2 pt-1 border-t border-slate-800 text-[10px] text-slate-400">
              {hoveredSlot.hasEvCharging && <span className="text-emerald-400 font-medium">⚡ EV Charging</span>}
              {hoveredSlot.isAccessible && <span className="text-blue-400 font-medium">♿ Accessible</span>}
            </div>
          )}
        </div>
      )}

      {/* Bottom Color Legend Bar */}
      <div className="bg-slate-950/90 border-t border-slate-800/80 px-4 py-2 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400 z-10">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#059669] border border-emerald-400"></span>
            <span className="text-slate-300">Green: Available</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#dc2626] border border-rose-400"></span>
            <span className="text-slate-300">Red: Occupied</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#2563eb] border border-blue-400"></span>
            <span className="text-slate-300">Blue: Reserved</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#d97706] border border-amber-400"></span>
            <span className="text-slate-300">Yellow: Releasing</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#475569] border border-slate-400"></span>
            <span className="text-slate-300">Grey: Disabled</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-[#7c3aed] border border-purple-400"></span>
            <span className="text-slate-300">Purple: Pending Verification</span>
          </div>
        </div>

        <div className="text-[11px] text-slate-500 font-mono hidden md:block">
          {isFullscreen
            ? 'Click slot for properties & actions • Scroll to zoom • Drag to pan • Esc or Exit Full Screen to return'
            : 'Click slot for properties & actions • Click Full Screen for zoom, pan & advanced CAD controls'}
        </div>
      </div>
    </div>
  )
}
