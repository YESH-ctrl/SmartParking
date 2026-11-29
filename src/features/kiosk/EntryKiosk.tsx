import React, { useState, useEffect } from 'react'
import { useParkingStore } from '@/store/parkingStore'
import {
  VEHICLE_CATEGORY_CONFIGS,
  VehicleCategory,
  VehicleDimensions,
} from '@/types/vehicle'
import {
  Car,
  Truck,
  Bike,
  Shield,
  Bus,
  Container,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  ArrowLeft,
  RotateCcw,
  Printer,
  Sparkles,
  QrCode,
  Zap,
  Accessibility,
  ScanLine,
  Compass,
  Smartphone,
  Camera,
  Sliders,
  LogIn
} from 'lucide-react'
import { PrintableTicket } from '@/components/tickets/PrintableTicket'
import { ParkingTicket } from '@/types/ticket'
import { Link, useNavigate } from 'react-router-dom'

export const EntryKiosk: React.FC = () => {
  const navigate = useNavigate()
  const { settings, requestAllocation, lastAllocationResult, slots, ingestCameraEvent } = useParkingStore()

  // Operating Mode: 'MANUAL' or 'CAMERA_ANPR'
  const [entryMode, setEntryMode] = useState<'MANUAL' | 'CAMERA_ANPR'>('CAMERA_ANPR')

  // Form State
  const [selectedCategory, setSelectedCategory] = useState<VehicleCategory>('SEDAN')
  const [regNumber, setRegNumber] = useState<string>('TS-09-AB-1234')
  const [customDimensions, setCustomDimensions] = useState<VehicleDimensions>(
    VEHICLE_CATEGORY_CONFIGS.SEDAN.defaultDimensions
  )
  const [customerName, setCustomerName] = useState<string>('')
  const [customerPhone, setCustomerPhone] = useState<string>('')
  const [requestedEv, setRequestedEv] = useState<boolean>(false)
  const [requestedAccessible, setRequestedAccessible] = useState<boolean>(false)

  // Camera ANPR Simulation State
  const [cameraConfidence, setCameraConfidence] = useState<number>(98.6)
  const [isCameraScanning, setIsCameraScanning] = useState<boolean>(false)
  const [cameraSnapshotTaken, setCameraSnapshotTaken] = useState<boolean>(true)

  // Allocation result state
  const [isAllocating, setIsAllocating] = useState<boolean>(false)
  const [generatedTicket, setGeneratedTicket] = useState<ParkingTicket | null>(null)
  const [allocatedSessionId, setAllocatedSessionId] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Auto-sync dimensions when category changes
  useEffect(() => {
    setCustomDimensions(VEHICLE_CATEGORY_CONFIGS[selectedCategory].defaultDimensions)
  }, [selectedCategory])

  // Presets for simulated camera recognition
  const cameraPresets: Array<{ plate: string; category: VehicleCategory; conf: number }> = [
    { plate: 'TS-09-AB-1234', category: 'SEDAN', conf: 98.6 },
    { plate: 'KA-01-MJ-5588', category: 'COMPACT_SUV', conf: 97.4 },
    { plate: 'DL-04-EV-2026', category: 'SEDAN', conf: 99.2 },
    { plate: 'MH-12-RS-9011', category: 'FULLSIZE_SUV', conf: 96.8 },
    { plate: 'HR-26-BK-4422', category: 'HATCHBACK', conf: 98.1 },
    { plate: 'AP-09-TW-3311', category: 'TWO_WHEELER', conf: 99.0 },
  ]

  const handleApplyPreset = (preset: typeof cameraPresets[0]) => {
    setRegNumber(preset.plate)
    setSelectedCategory(preset.category)
    setCameraConfidence(preset.conf)
    setCustomDimensions(VEHICLE_CATEGORY_CONFIGS[preset.category].defaultDimensions)
  }

  const handleSimulateCameraCapture = () => {
    setIsCameraScanning(true)
    setTimeout(() => {
      const randomPreset = cameraPresets[Math.floor(Math.random() * cameraPresets.length)]
      handleApplyPreset(randomPreset)
      setIsCameraScanning(false)
      setCameraSnapshotTaken(true)
    }, 800)
  }

  const handleExecuteAllocation = async () => {
    if (!regNumber.trim()) {
      setErrorMessage('Please provide a valid registration plate number.')
      return
    }

    setIsAllocating(true)
    setErrorMessage(null)

    try {
      const res = await requestAllocation(selectedCategory, customDimensions, regNumber, {
        hasEv: requestedEv,
        isAccessible: requestedAccessible,
      })

      if (res.success && res.ticket) {
        setGeneratedTicket(res.ticket)
        if (res.session) {
          setAllocatedSessionId(res.session.id)
        }

        // Trigger camera entry event in system log
        ingestCameraEvent({
          cameraId: 'CAM-01',
          cameraName: 'INGRESO Entry Gate ANPR',
          eventType: 'PLATE_RECOGNIZED',
          detectedPlate: res.ticket.registrationNumber || regNumber,
          confidence: entryMode === 'CAMERA_ANPR' ? cameraConfidence : 100.0,
          details: `Vehicle entered INGRESO gate. Allocated slot ${res.ticket.slotId}.`,
        })
      } else {
        setErrorMessage(res.error || 'Allocation failed: No suitable parking spaces meet dimensional or policy constraints.')
      }
    } finally {
      setIsAllocating(false)
    }
  }

  const handleReset = () => {
    setGeneratedTicket(null)
    setAllocatedSessionId(null)
    setErrorMessage(null)
    setRegNumber('TS-09-AB-1234')
    setSelectedCategory('SEDAN')
    setRequestedEv(false)
    setRequestedAccessible(false)
  }

  const allocatedSlotObj = generatedTicket
    ? slots.find(s => s.id === generatedTicket.slotId)
    : null

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 font-semibold text-xs tracking-wider uppercase">
            <LogIn className="w-4 h-4" />
            <span>Facility Access Point</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
            Vehicle Entry & Digital Parking Ticket Kiosk
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Simulate incoming vehicle arrival at South-East INGRESO Gate with automated ANPR classification or manual entry.
          </p>
        </div>

        {/* Mode Selector */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs font-semibold">
          <button
            onClick={() => setEntryMode('CAMERA_ANPR')}
            className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all ${
              entryMode === 'CAMERA_ANPR'
                ? 'bg-white text-indigo-700 shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            <span>Mode B: Camera ANPR</span>
          </button>

          <button
            onClick={() => setEntryMode('MANUAL')}
            className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all ${
              entryMode === 'MANUAL'
                ? 'bg-white text-indigo-700 shadow-xs font-bold'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Mode A: Manual Entry</span>
          </button>
        </div>
      </div>

      {!generatedTicket ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          
          {/* Left Column: Simulated Camera / Input */}
          <div className="lg:col-span-2 space-y-5 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
            
            {entryMode === 'CAMERA_ANPR' ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    <span className="text-xs font-bold text-slate-800">
                      CAM-01 Live Feed • INGRESO Entrance Plaza
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-emerald-600 font-bold">
                    Confidence: {cameraConfidence}%
                  </span>
                </div>

                {/* Simulated Camera Viewfinder */}
                <div className="relative w-full h-56 bg-slate-900 rounded-xl overflow-hidden border border-slate-800 flex items-center justify-center">
                  <div className="absolute inset-0 bg-radial from-slate-800 to-slate-950 opacity-90"></div>

                  {/* Crosshairs & Bounding Box */}
                  <div className="relative z-10 w-72 p-4 rounded-xl border-2 border-emerald-500/80 bg-slate-950/80 text-center space-y-2 backdrop-blur-xs">
                    <div className="text-[10px] text-emerald-400 font-mono flex items-center justify-between">
                      <span>[ANPR RECOGNITION]</span>
                      <span>FOV: 85°</span>
                    </div>

                    <div className="text-xl font-mono font-extrabold text-white tracking-widest bg-slate-900 py-1.5 px-3 rounded-lg border border-slate-700">
                      {isCameraScanning ? 'SCANNING...' : regNumber}
                    </div>

                    <div className="text-[11px] text-slate-300 flex items-center justify-between">
                      <span>Class: <strong className="text-indigo-400">{selectedCategory}</strong></span>
                      <span>Confidence: <strong className="text-emerald-400">{cameraConfidence}%</strong></span>
                    </div>
                  </div>

                  {/* Corner Target Markers */}
                  <div className="absolute top-3 left-3 w-4 h-4 border-t-2 border-l-2 border-emerald-500"></div>
                  <div className="absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-emerald-500"></div>
                  <div className="absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-emerald-500"></div>
                  <div className="absolute bottom-3 right-3 w-4 h-4 border-b-2 border-r-2 border-emerald-500"></div>

                  <div className="absolute bottom-3 left-6 text-[10px] font-mono text-slate-400">
                    DEVICE: CAM-01 • RTSP 1080p@30fps
                  </div>
                </div>

                {/* Capture & Sample Presets */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    onClick={handleSimulateCameraCapture}
                    disabled={isCameraScanning}
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs flex items-center gap-2 transition-all"
                  >
                    <Camera className="w-4 h-4 text-emerald-400" />
                    <span>Trigger ANPR Capture</span>
                  </button>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] text-slate-400">Sample Vehicles:</span>
                    {cameraPresets.slice(0, 3).map(p => (
                      <button
                        key={p.plate}
                        onClick={() => handleApplyPreset(p)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-mono text-[11px] font-semibold transition-colors"
                      >
                        {p.plate} ({p.category.substring(0, 5)})
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              /* Mode A: Manual Operator Entry */
              <div className="space-y-4">
                <div className="border-b border-slate-100 pb-3">
                  <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Manual Vehicle Registration
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">Registration Plate</label>
                    <input
                      type="text"
                      value={regNumber}
                      onChange={e => setRegNumber(e.target.value.toUpperCase())}
                      placeholder="e.g. TS-09-AB-1234"
                      className="w-full text-xs font-mono font-bold uppercase bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-hidden"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">Vehicle Category</label>
                    <select
                      value={selectedCategory}
                      onChange={e => setSelectedCategory(e.target.value as VehicleCategory)}
                      className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-medium focus:ring-2 focus:ring-indigo-500 outline-hidden"
                    >
                      {Object.values(VEHICLE_CATEGORY_CONFIGS).map(cfg => (
                        <option key={cfg.category} value={cfg.category}>
                          {cfg.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Optional Customer Contact */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">Customer Name (Optional)</label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={e => setCustomerName(e.target.value)}
                      placeholder="e.g. John Doe"
                      className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-hidden"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">Mobile Phone (For SMS Ticket)</label>
                    <input
                      type="text"
                      value={customerPhone}
                      onChange={e => setCustomerPhone(e.target.value)}
                      placeholder="e.g. +91 98765 43210"
                      className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-hidden"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Dimensional Specifications */}
            <div className="p-4 bg-slate-50 rounded-xl border border-slate-200/80 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-800">Physical Dimensions</span>
                <span className="text-indigo-600 font-mono font-semibold">
                  {customDimensions.length}m L × {customDimensions.width}m W × {customDimensions.height}m H
                </span>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <span className="text-[11px] text-slate-500 block mb-1">Length</span>
                  <input
                    type="number"
                    step="0.05"
                    value={customDimensions.length}
                    onChange={e =>
                      setCustomDimensions({ ...customDimensions, length: parseFloat(e.target.value) || 4.0 })
                    }
                    className="w-full text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1 font-mono font-semibold"
                  />
                </div>

                <div>
                  <span className="text-[11px] text-slate-500 block mb-1">Width</span>
                  <input
                    type="number"
                    step="0.05"
                    value={customDimensions.width}
                    onChange={e =>
                      setCustomDimensions({ ...customDimensions, width: parseFloat(e.target.value) || 1.8 })
                    }
                    className="w-full text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1 font-mono font-semibold"
                  />
                </div>

                <div>
                  <span className="text-[11px] text-slate-500 block mb-1">Height</span>
                  <input
                    type="number"
                    step="0.05"
                    value={customDimensions.height}
                    onChange={e =>
                      setCustomDimensions({ ...customDimensions, height: parseFloat(e.target.value) || 1.5 })
                    }
                    className="w-full text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1 font-mono font-semibold"
                  />
                </div>
              </div>

              {/* Special Requirements */}
              <div className="flex items-center gap-6 pt-2 border-t border-slate-200/60">
                <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={requestedEv}
                    onChange={e => setRequestedEv(e.target.checked)}
                    className="rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Require EV Charging</span>
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                  <input
                    type="checkbox"
                    checked={requestedAccessible}
                    onChange={e => setRequestedAccessible(e.target.checked)}
                    className="rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>Require Wheelchair Accessibility</span>
                </label>
              </div>
            </div>

            {errorMessage && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2 font-medium">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{errorMessage}</span>
              </div>
            )}

            {/* Allocate Action Button */}
            <button
              onClick={handleExecuteAllocation}
              disabled={isAllocating}
              className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-md shadow-indigo-600/20 active:scale-98"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isAllocating ? 'Allocating Optimal Bay...' : 'Confirm Entry & Allocate Slot'}</span>
            </button>
          </div>

          {/* Right Column: Gate & Facility Live Overview */}
          <div className="space-y-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3 text-xs">
              <h2 className="font-bold text-slate-800 border-b border-slate-100 pb-2">
                INGRESO Gate Telemetry
              </h2>

              <div className="space-y-2 text-slate-600">
                <div className="flex justify-between">
                  <span>Location:</span>
                  <span className="font-semibold text-slate-800">South-East Plaza</span>
                </div>
                <div className="flex justify-between">
                  <span>Boom Barrier:</span>
                  <span className="font-bold text-emerald-600">ONLINE (Arm Ready)</span>
                </div>
                <div className="flex justify-between">
                  <span>Ticket Printer:</span>
                  <span className="font-bold text-emerald-600">Thermal Ready</span>
                </div>
                <div className="flex justify-between">
                  <span>Ceiling Clearance:</span>
                  <span className="font-mono text-slate-800 font-semibold">2.40m</span>
                </div>
              </div>
            </div>

            <div className="bg-slate-900 text-white p-5 rounded-2xl border border-slate-800 shadow-md space-y-3 text-xs">
              <h3 className="font-bold text-slate-200 flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-400" /> Real-time Capacity
              </h3>
              <p className="text-[11px] text-slate-400 leading-relaxed font-sans">
                The smart allocation engine will automatically pair this vehicle with the nearest compatible parking bay based on dimensional clearance and congestion.
              </p>
            </div>
          </div>

        </div>
      ) : (
        /* Allocation Result & Digital Parking Ticket Card */
        <div className="bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-lg space-y-6 animate-scale-up">
          
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-5">
            <div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold mb-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>Slot Allocated & Barrier Opened</span>
              </div>
              <h2 className="text-2xl font-extrabold text-slate-900">
                Welcome to Smart Mall Parking
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Your assigned parking bay and digital navigation ticket have been generated.
              </p>
            </div>

            <button
              onClick={handleReset}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 text-xs font-medium self-start sm:self-auto"
            >
              New Vehicle Entry
            </button>
          </div>

          {/* Allocation Details Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            
            {/* Left: Assigned Slot Highlights */}
            <div className="space-y-4">
              <div className="p-5 bg-indigo-50/70 border border-indigo-200 rounded-2xl space-y-3">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 block">
                  Assigned Parking Bay
                </span>
                <div className="flex items-baseline gap-3">
                  <span className="text-4xl font-black font-mono text-indigo-900">
                    {allocatedSlotObj ? `Bay #${allocatedSlotObj.slotNumber}` : generatedTicket.slotId}
                  </span>
                  <span className="text-sm font-mono text-indigo-700">({generatedTicket.slotId})</span>
                </div>
                <div className="text-xs text-slate-600 flex items-center gap-4">
                  <span>Floor: <strong className="text-slate-900 font-bold">{generatedTicket.floorId}</strong></span>
                  <span>Zone: <strong className="text-slate-900 font-bold">{generatedTicket.zoneId}</strong></span>
                  <span>Est. Distance: <strong className="text-slate-900 font-mono font-bold">{allocatedSlotObj?.entryDistanceMeters || 35}m</strong></span>
                </div>
              </div>

              {/* Turn-by-Turn Quick Instructions */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-xs">
                <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Compass className="w-4 h-4 text-indigo-600" /> Turn-by-Turn Driving Directions
                </h4>
                <ol className="list-decimal pl-5 space-y-1 text-slate-600 text-[11px]">
                  <li>Enter through <strong>INGRESO Gate</strong>.</li>
                  <li>Drive North down the East Circulation Aisle.</li>
                  <li>Follow the red traffic arrows to <strong>Zone {generatedTicket.zoneId}</strong>.</li>
                  <li>Pull straight into <strong>Bay #{allocatedSlotObj?.slotNumber || generatedTicket.slotId}</strong>.</li>
                </ol>
              </div>

              {/* Navigation Action Button */}
              <button
                onClick={() => navigate('/navigation')}
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-xs"
              >
                <Compass className="w-4 h-4" />
                <span>View Indoor Navigation Route on Map</span>
              </button>
            </div>

            {/* Right: Printable Digital QR Ticket Component */}
            <div>
              <PrintableTicket ticket={generatedTicket} />
            </div>

          </div>

        </div>
      )}
    </div>
  )
}
