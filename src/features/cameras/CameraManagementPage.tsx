import React, { useState, useEffect } from 'react'
import { cameraManagementService } from '@/services/camera/cameraManagementService'
import { vehicleToSlotVerificationEngine } from '@/services/camera/vehicleToSlotVerificationEngine'
import { CameraDeviceRecord, CameraConnectionStatus } from '@/types/entry'
import {
  Camera,
  Wifi,
  WifiOff,
  Activity,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Zap,
  Sliders,
  Radio,
  Play,
  Layers,
  ShieldCheck,
  Video,
} from 'lucide-react'

export const CameraManagementPage: React.FC = () => {
  const [cameras, setCameras] = useState<CameraDeviceRecord[]>([])
  const [selectedCameraCode, setSelectedCameraCode] = useState<string>('CAM_ROW_C')
  const [selectedSlotCode, setSelectedSlotCode] = useState<string>('C05')
  const [testPlate, setTestPlate] = useState<string>('TS09EA2024')
  const [testConfidence, setTestConfidence] = useState<number>(95.0)
  const [isStationary, setIsStationary] = useState<boolean>(true)
  const [simulationFeedback, setSimulationFeedback] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(false)

  const loadCameras = async () => {
    const list = await cameraManagementService.getCameras()
    setCameras(list)
  }

  useEffect(() => {
    loadCameras()
  }, [])

  const handleToggleStatus = async (cameraCode: string, currentStatus: CameraConnectionStatus) => {
    const newStatus: CameraConnectionStatus = currentStatus === 'ONLINE' ? 'OFFLINE' : 'ONLINE'
    await cameraManagementService.updateCameraStatus(cameraCode, newStatus)
    setSimulationFeedback(`Camera ${cameraCode} transitioned to ${newStatus}`)
    loadCameras()
    setTimeout(() => setSimulationFeedback(null), 4000)
  }

  const handleHeartbeat = async (cameraCode: string) => {
    await cameraManagementService.recordHeartbeat(cameraCode, Math.floor(10 + Math.random() * 15))
    setSimulationFeedback(`Heartbeat telemetry recorded for ${cameraCode}`)
    loadCameras()
    setTimeout(() => setSimulationFeedback(null), 3000)
  }

  const handleSimulateOccupancyDetection = async (presetType?: 'MATCH' | 'WRONG_SLOT' | 'WRONG_VEH' | 'LOW_CONF') => {
    setIsLoading(true)
    try {
      let plateToTest = testPlate
      let slotToTest = selectedSlotCode
      let confToTest = testConfidence

      if (presetType === 'WRONG_SLOT') {
        slotToTest = 'B01' // intentionally mismatch
      } else if (presetType === 'WRONG_VEH') {
        plateToTest = 'KA99ZZ0001' // unknown vehicle
      } else if (presetType === 'LOW_CONF') {
        confToTest = 54.0 // below 80% threshold
      }

      const res = await vehicleToSlotVerificationEngine.verifyOccupancyDetection({
        cameraCode: selectedCameraCode,
        slotCode: slotToTest,
        detectedPlate: plateToTest,
        confidence: confToTest,
        isStationary,
      })

      setSimulationFeedback(`Verification Result: [${res.outcome.toUpperCase()}] ${res.message}`)
    } finally {
      setIsLoading(false)
      setTimeout(() => setSimulationFeedback(null), 6000)
    }
  }

  const onlineCount = cameras.filter((c) => c.connectionStatus === 'ONLINE').length
  const offlineCount = cameras.filter((c) => c.connectionStatus === 'OFFLINE').length

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 font-semibold text-xs tracking-wider uppercase">
            <Radio className="w-4 h-4" />
            <span>IoT Infrastructure & Edge Vision Management</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
            Connected Cameras & IoT Simulation Centre
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time heartbeat monitoring, camera-to-slot associations, and vehicle-to-slot identity verification engine.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="px-3 py-1.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>{onlineCount} Online</span>
          </div>

          {offlineCount > 0 && (
            <div className="px-3 py-1.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-800 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500"></span>
              <span>{offlineCount} Offline</span>
            </div>
          )}
        </div>
      </div>

      {simulationFeedback && (
        <div className="p-4 bg-slate-900 text-white rounded-xl text-xs font-mono font-bold flex items-center justify-between border border-slate-800 animate-fade-in">
          <span>{simulationFeedback}</span>
          <button onClick={() => setSimulationFeedback(null)} className="text-slate-400 hover:text-white">
            Dismiss
          </button>
        </div>
      )}

      {/* Main Grid: Cameras Table & Simulated Detection Console */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Camera Device Roster */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Camera className="w-4 h-4 text-indigo-600" />
              <span>Blueprint Camera Inventory ({cameras.length})</span>
            </h2>
            <button
              onClick={loadCameras}
              className="text-xs text-indigo-600 hover:text-indigo-800 font-semibold flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Code / Name</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Last Heartbeat</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                {cameras.map((cam) => (
                  <tr key={cam.cameraCode} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      <strong className="block text-slate-900 font-mono">{cam.cameraCode}</strong>
                      <span className="text-[10px] text-slate-500 font-sans">{cam.cameraName}</span>
                    </td>
                    <td className="py-3 px-4 font-sans text-slate-600">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold">
                        {cam.cameraType}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                          cam.connectionStatus === 'ONLINE'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {cam.connectionStatus}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-500">
                      {new Date(cam.lastHeartbeatAt).toLocaleTimeString()}
                    </td>
                    <td className="py-3 px-4 text-right font-sans">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          onClick={() => handleHeartbeat(cam.cameraCode)}
                          className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold"
                          title="Simulate ping heartbeat"
                        >
                          Ping
                        </button>
                        <button
                          onClick={() => handleToggleStatus(cam.cameraCode, cam.connectionStatus)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold ${
                            cam.connectionStatus === 'ONLINE'
                              ? 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                              : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          }`}
                        >
                          {cam.connectionStatus === 'ONLINE' ? 'Disconnect' : 'Connect'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right Column: Simulated Detection Injection Console */}
        <div className="space-y-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs text-xs">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Zap className="w-4 h-4 text-indigo-600" />
            <span>Simulate IoT Camera Event</span>
          </h2>
          <p className="text-[11px] text-slate-500">
            Inject simulated overhead camera detections into the backend verification pipeline.
          </p>

          <div className="space-y-3">
            <div>
              <label className="text-slate-700 font-semibold block mb-1">Select Camera</label>
              <select
                value={selectedCameraCode}
                onChange={(e) => setSelectedCameraCode(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 font-mono font-bold"
              >
                {cameras.map((c) => (
                  <option key={c.cameraCode} value={c.cameraCode}>
                    {c.cameraCode} ({c.cameraType})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-slate-700 font-semibold block mb-1">Target Parking Slot</label>
              <input
                type="text"
                value={selectedSlotCode}
                onChange={(e) => setSelectedSlotCode(e.target.value.toUpperCase())}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 font-mono font-bold"
                placeholder="e.g. C05, B12, A01"
              />
            </div>

            <div>
              <label className="text-slate-700 font-semibold block mb-1">Detected Plate</label>
              <input
                type="text"
                value={testPlate}
                onChange={(e) => setTestPlate(e.target.value.toUpperCase())}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 font-mono font-bold text-indigo-700"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="checkbox"
                id="isStationary"
                checked={isStationary}
                onChange={(e) => setIsStationary(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              <label htmlFor="isStationary" className="text-slate-700 font-medium">
                Vehicle is stationary in bay
              </label>
            </div>
          </div>

          {/* Quick Scenario Preset Triggers */}
          <div className="space-y-2 pt-3 border-t border-slate-100">
            <span className="text-slate-700 font-bold block text-[11px]">Run Verification Scenario:</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => handleSimulateOccupancyDetection('MATCH')}
                disabled={isLoading}
                className="p-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-[10px] font-bold shadow-xs text-center"
              >
                Verified Match
              </button>
              <button
                onClick={() => handleSimulateOccupancyDetection('WRONG_SLOT')}
                disabled={isLoading}
                className="p-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-[10px] font-bold shadow-xs text-center"
              >
                Wrong Slot
              </button>
              <button
                onClick={() => handleSimulateOccupancyDetection('WRONG_VEH')}
                disabled={isLoading}
                className="p-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-[10px] font-bold shadow-xs text-center"
              >
                Intruder Vehicle
              </button>
              <button
                onClick={() => handleSimulateOccupancyDetection('LOW_CONF')}
                disabled={isLoading}
                className="p-2 bg-slate-700 hover:bg-slate-800 text-white rounded-xl text-[10px] font-bold shadow-xs text-center"
              >
                Low Confidence
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

