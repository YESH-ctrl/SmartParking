import React, { useState } from 'react'
import { useParkingStore } from '@/store/parkingStore'
import { ParkingDevice, DeviceStatus, DeviceType } from '@/types/device'
import { CameraEvent, CameraEventType } from '@/types/session'
import {
  Cpu,
  Camera,
  Printer,
  Radio,
  Server,
  AlertTriangle,
  RotateCcw,
  CheckCircle2,
  Search,
  Wifi,
  Activity,
  Zap,
  Play,
  Eye,
  Sliders,
  ShieldCheck,
  Video
} from 'lucide-react'

export const DeviceManagement: React.FC = () => {
  const { devices, cameraEvents, slots, sessions, updateDeviceStatus, ingestCameraEvent } = useParkingStore()

  const [search, setSearch] = useState<string>('')
  const [typeFilter, setTypeFilter] = useState<string>('ALL')
  const [selectedCameraId, setSelectedCameraId] = useState<string>('CAM-01')

  // Simulated Trigger Form State
  const [simPlate, setSimPlate] = useState('TS-09-AB-1234')
  const [simSlotId, setSimSlotId] = useState('B1-N21')
  const [simConfidence, setSimConfidence] = useState(98.5)
  const [triggerFeedback, setTriggerFeedback] = useState<string | null>(null)

  const cameras = devices.filter(d => d.id.startsWith('CAM-'))

  const filteredDevices = devices.filter(d => {
    if (typeFilter !== 'ALL' && d.type !== typeFilter) return false
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      if (!d.name.toLowerCase().includes(q) && !d.id.toLowerCase().includes(q) && !d.locationName.toLowerCase().includes(q)) {
        return false
      }
    }
    return true
  })

  const getDeviceIcon = (type: DeviceType) => {
    switch (type) {
      case 'ENTRY_CAMERA':
      case 'EXIT_CAMERA':
        return Camera
      case 'TICKET_PRINTER':
        return Printer
      case 'RPI_GATEWAY':
        return Server
      case 'ESP32_CONTROLLER':
      case 'ULTRASONIC_SENSOR':
      case 'IR_SENSOR':
        return Radio
      case 'BOOM_BARRIER':
        return Zap
      default:
        return Cpu
    }
  }

  const handleSimulateFail = (deviceId: string) => {
    updateDeviceStatus(deviceId, 'ERROR', 'Sensor telemetry timeout (>3000ms ping)')
  }

  const handleReboot = (deviceId: string) => {
    updateDeviceStatus(deviceId, 'WARNING', 'Reboot initiated by operator...')
    setTimeout(() => {
      updateDeviceStatus(deviceId, 'ONLINE')
    }, 1200)
  }

  // Trigger camera simulation events
  const handleTriggerCameraEvent = (eventType: CameraEventType) => {
    const selectedCam = devices.find(d => d.id === selectedCameraId)
    const res = ingestCameraEvent({
      cameraId: selectedCameraId,
      cameraName: selectedCam?.name,
      eventType,
      detectedPlate: simPlate,
      detectedSlotId: simSlotId,
      confidence: simConfidence,
      details: `Simulated ${eventType} event for plate ${simPlate} at ${simSlotId}`,
    })

    if (res.alertRaised) {
      setTriggerFeedback(`ALERT: Identity Mismatch flagged! Event registered in audit log.`)
    } else {
      setTriggerFeedback(`Event ${eventType} ingested successfully!`)
    }
    setTimeout(() => setTriggerFeedback(null), 4000)
  }

  const activeCamObj = devices.find(d => d.id === selectedCameraId)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="p-5 bg-white rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 font-semibold text-xs tracking-wider uppercase">
            <Camera className="w-4 h-4" />
            <span>Edge Computer Vision & Sensor Bus</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
            Camera & IoT Device Monitoring
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time telemetry for ANPR cameras, ultrasonic hubs, boom barriers, and simulated event ingestion.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">
            {devices.filter(d => d.status === 'ONLINE').length} of {devices.length} Nodes Online
          </span>
        </div>
      </div>

      {triggerFeedback && (
        <div className={`p-3.5 rounded-xl text-xs font-semibold flex items-center justify-between animate-fade-in ${
          triggerFeedback.startsWith('ALERT')
            ? 'bg-rose-50 text-rose-800 border border-rose-200'
            : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
        }`}>
          <span>{triggerFeedback}</span>
          <button onClick={() => setTriggerFeedback(null)} className="opacity-70 hover:opacity-100">
            Dismiss
          </button>
        </div>
      )}

      {/* Camera Live Stream & Event Triggering Console */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left: Simulated Live Camera Stream (2 cols) */}
        <div className="lg:col-span-2 space-y-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Video className="w-4 h-4 text-rose-600 animate-pulse" />
              <h2 className="text-sm font-bold text-slate-900">
                Simulated ANPR Stream: {activeCamObj?.name || selectedCameraId}
              </h2>
            </div>

            {/* Camera Switcher Buttons */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-semibold overflow-x-auto">
              {cameras.map(c => (
                <button
                  key={c.id}
                  onClick={() => setSelectedCameraId(c.id)}
                  className={`px-2.5 py-1 rounded-lg transition-all font-mono ${
                    selectedCameraId === c.id
                      ? 'bg-white text-indigo-700 shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {c.id}
                </button>
              ))}
            </div>
          </div>

          {/* Live Viewfinder Canvas */}
          <div className="relative w-full h-64 bg-slate-950 rounded-xl overflow-hidden border border-slate-800 flex items-center justify-center">
            <div className="absolute inset-0 bg-radial from-slate-900 via-slate-950 to-black opacity-95"></div>

            {/* Simulated Stream Graphics */}
            <div className="relative z-10 text-center space-y-2 p-4 bg-slate-900/90 rounded-2xl border border-slate-700/80 shadow-2xl backdrop-blur-xs max-w-sm w-full">
              <div className="flex items-center justify-between text-[10px] font-mono text-emerald-400">
                <span className="flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping"></span>
                  STREAM: ACTIVE
                </span>
                <span>RTSP://{activeCamObj?.ipAddress}:554</span>
              </div>

              {/* Bounding Box on Recognized License Plate */}
              <div className="p-3 bg-slate-950 rounded-xl border-2 border-emerald-500 shadow-md space-y-1">
                <span className="text-[10px] text-slate-400 font-mono block">DETECTED LICENSE PLATE</span>
                <span className="font-mono text-xl font-black text-white tracking-widest block">
                  {simPlate}
                </span>
                <div className="flex items-center justify-between text-[10px] font-mono text-emerald-400 pt-1 border-t border-slate-800">
                  <span>Confidence: {simConfidence}%</span>
                  <span>Target: {simSlotId}</span>
                </div>
              </div>

              <div className="text-[10px] text-slate-400 font-mono flex items-center justify-between">
                <span>{activeCamObj?.locationName}</span>
                <span>FPS: 30 • Latency: {activeCamObj?.metrics?.latencyMs}ms</span>
              </div>
            </div>

            {/* Corner Markers */}
            <div className="absolute top-4 left-4 text-[10px] font-mono text-slate-500">
              AI MODEL: YOLOv8-ANPR • OCR Engine: v4.2
            </div>
            <div className="absolute bottom-4 right-4 text-[10px] font-mono text-slate-500">
              TIMESTAMP: {new Date().toLocaleTimeString()}
            </div>
          </div>

          {/* Camera Telemetry Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] text-slate-400 block">IP Address</span>
              <span className="font-mono font-bold text-slate-800">{activeCamObj?.ipAddress}</span>
            </div>
            <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] text-slate-400 block">Firmware</span>
              <span className="font-mono font-bold text-slate-800">{activeCamObj?.firmwareVersion}</span>
            </div>
            <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] text-slate-400 block">Uptime</span>
              <span className="font-mono font-bold text-emerald-600">{activeCamObj?.metrics?.uptimePercentage}%</span>
            </div>
            <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
              <span className="text-[10px] text-slate-400 block">Events Processed</span>
              <span className="font-mono font-bold text-indigo-600">{activeCamObj?.metrics?.eventCountToday}</span>
            </div>
          </div>
        </div>

        {/* Right: Simulated Event Generator Controls (1 col) */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4 text-xs">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-indigo-600" /> Simulated Camera Trigger
            </h2>
            <p className="text-[11px] text-slate-400">
              Dispatch real-time computer vision events into the ingestion engine.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Vehicle License Plate</label>
              <input
                type="text"
                value={simPlate}
                onChange={e => setSimPlate(e.target.value.toUpperCase())}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono font-bold"
              />
            </div>

            <div>
              <label className="text-[11px] font-semibold text-slate-700 block mb-1">Target Bay / Slot ID</label>
              <select
                value={simSlotId}
                onChange={e => setSimSlotId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono font-bold"
              >
                {slots.slice(0, 30).map(s => (
                  <option key={s.id} value={s.id}>
                    {s.id} (Bay #{s.slotNumber}) [{s.status}]
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                <span>OCR Confidence</span>
                <span className="font-mono font-bold text-indigo-600">{simConfidence}%</span>
              </div>
              <input
                type="range"
                min="50"
                max="100"
                step="0.5"
                value={simConfidence}
                onChange={e => setSimConfidence(parseFloat(e.target.value))}
                className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
              />
            </div>
          </div>

          {/* Action Trigger Buttons for the 7 Prompt Events */}
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
              Dispatch Event:
            </span>

            <button
              onClick={() => handleTriggerCameraEvent('ENTRY_DETECTED')}
              className="w-full py-1.5 px-3 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-[11px] text-left flex items-center justify-between"
            >
              <span>1. Vehicle Detected at Entry</span>
              <Play className="w-3 h-3 text-indigo-600" />
            </button>

            <button
              onClick={() => handleTriggerCameraEvent('PLATE_RECOGNIZED')}
              className="w-full py-1.5 px-3 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-[11px] text-left flex items-center justify-between"
            >
              <span>2. License Plate Recognized</span>
              <Play className="w-3 h-3 text-indigo-600" />
            </button>

            <button
              onClick={() => handleTriggerCameraEvent('APPROACHING_SLOT')}
              className="w-full py-1.5 px-3 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-[11px] text-left flex items-center justify-between"
            >
              <span>3. Vehicle Approaching Slot</span>
              <Play className="w-3 h-3 text-indigo-600" />
            </button>

            <button
              onClick={() => handleTriggerCameraEvent('PARKING_DETECTED')}
              className="w-full py-1.5 px-3 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold text-[11px] text-left flex items-center justify-between"
            >
              <span>4. Vehicle Entering Parking Slot</span>
              <Play className="w-3 h-3 text-indigo-600" />
            </button>

            <button
              onClick={() => handleTriggerCameraEvent('OCCUPANCY_CONFIRMED')}
              className="w-full py-1.5 px-3 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold text-[11px] text-left flex items-center justify-between"
            >
              <span>5. Vehicle Fully Parked (Confirm)</span>
              <Play className="w-3 h-3 text-emerald-600" />
            </button>

            <button
              onClick={() => handleTriggerCameraEvent('DEPARTURE_DETECTED')}
              className="w-full py-1.5 px-3 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 font-bold text-[11px] text-left flex items-center justify-between"
            >
              <span>6. Vehicle Leaving Slot</span>
              <Play className="w-3 h-3 text-amber-600" />
            </button>

            <button
              onClick={() => handleTriggerCameraEvent('EXIT_DETECTED')}
              className="w-full py-1.5 px-3 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 font-bold text-[11px] text-left flex items-center justify-between"
            >
              <span>7. Vehicle Detected at SALIDA Exit</span>
              <Play className="w-3 h-3 text-rose-600" />
            </button>
          </div>
        </div>

      </div>

      {/* Real-time Ingested Camera Events Log */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-600" /> Ingestion Event Stream
          </h2>
          <span className="text-xs text-slate-400 font-mono">{cameraEvents.length} Events Logged</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3">Timestamp</th>
                <th className="py-2.5 px-3">Camera Device</th>
                <th className="py-2.5 px-3">Event Type</th>
                <th className="py-2.5 px-3">Plate Detected</th>
                <th className="py-2.5 px-3">Slot</th>
                <th className="py-2.5 px-3">Confidence</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              {cameraEvents.slice(0, 8).map(evt => (
                <tr key={evt.id} className="hover:bg-slate-50">
                  <td className="py-2 px-3 text-slate-500">
                    {new Date(evt.timestamp).toLocaleTimeString()}
                  </td>
                  <td className="py-2 px-3 font-semibold text-slate-800">
                    {evt.cameraId}
                  </td>
                  <td className="py-2 px-3">
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      evt.eventType === 'OCCUPANCY_CONFIRMED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : evt.eventType === 'EXIT_DETECTED'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-indigo-100 text-indigo-800'
                    }`}>
                      {evt.eventType}
                    </span>
                  </td>
                  <td className="py-2 px-3 font-bold text-indigo-700">
                    {evt.detectedPlate}
                  </td>
                  <td className="py-2 px-3 text-slate-700">
                    {evt.detectedSlotId || '-'}
                  </td>
                  <td className="py-2 px-3 text-emerald-600 font-bold">
                    {evt.confidence}%
                  </td>
                  <td className="py-2 px-3">
                    <span className={`px-1.5 py-0.5 rounded text-[10px] ${
                      evt.processingStatus === 'FLAGGED'
                        ? 'bg-rose-100 text-rose-800 font-bold'
                        : 'bg-slate-100 text-slate-600'
                    }`}>
                      {evt.processingStatus}
                    </span>
                  </td>
                  <td className="py-2 px-3 font-sans text-slate-500 text-[11px] truncate max-w-xs">
                    {evt.details}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
