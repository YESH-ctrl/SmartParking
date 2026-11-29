import React, { useState } from 'react'
import { anprService } from '@/services/anpr/anprService'
import { normalizePlate } from '@/services/allocation/vehicleService'
import { ANPRResult } from '@/types/anpr'
import {
  Camera,
  Upload,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Sliders,
  Sparkles,
  Maximize2,
  Cpu,
  Layers,
  ArrowRight,
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'

export const ANPRTestingPanel: React.FC = () => {
  const navigate = useNavigate()
  const [selectedProvider, setSelectedProvider] = useState<'SIMULATED' | 'LOCAL_OCR' | 'EXTERNAL_API'>('SIMULATED')
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [selectedPresetPlate, setSelectedPresetPlate] = useState<string>('TS09EA2024')
  const [isProcessing, setIsProcessing] = useState<boolean>(false)
  const [anprResult, setAnprResult] = useState<ANPRResult | null>(null)
  const [correctedPlate, setCorrectedPlate] = useState<string>('')

  const samplePresets = [
    { label: 'Clear Indian Sedan Plate', plate: 'TS 09 EA 2024', quality: 'HIGH', conf: 97.5 },
    { label: 'Karnataka SUV Plate', plate: 'KA 04 MJ 5588', quality: 'HIGH', conf: 96.8 },
    { label: 'Delhi EV Green Plate', plate: 'DL 01 EV 8899', quality: 'HIGH', conf: 98.2 },
    { label: 'Maharashtra Compact Car', plate: 'MH 12 CD 3344', quality: 'HIGH', conf: 95.4 },
    { label: 'Low-Confidence Blurred Plate', plate: 'LOW_CONF_blur_night', quality: 'LOW', conf: 58.2 },
  ]

  const handleRunRecognition = async (inputStr: string) => {
    setIsProcessing(true)
    try {
      const res = await anprService.recognize(inputStr, selectedProvider)
      setAnprResult(res)
      setCorrectedPlate(res.normalizedPlate)
    } finally {
      setIsProcessing(false)
    }
  }

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      const reader = new FileReader()
      reader.onload = () => {
        setImagePreview(reader.result as string)
        handleRunRecognition(file.name)
      }
      reader.readAsDataURL(file)
    }
  }

  const handlePresetSelect = (preset: typeof samplePresets[0]) => {
    setSelectedPresetPlate(preset.plate)
    setImagePreview(null)
    handleRunRecognition(preset.plate.includes('blur') ? 'LOW_CONF_blur' : `PLATE=${preset.plate}`)
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 font-semibold text-xs tracking-wider uppercase">
            <Camera className="w-4 h-4" />
            <span>Computer Vision & Edge ANPR Diagnostics</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
            Modular ANPR Recognition Test Bench
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Test license plate OCR models, evaluate confidence thresholds, inspect bounding box coordinates, and test edge failovers.
          </p>
        </div>

        {/* Provider Switcher */}
        <div className="flex items-center gap-2 bg-slate-100 p-1.5 rounded-xl border border-slate-200 text-xs font-semibold">
          <span className="text-slate-500 pl-1">Provider:</span>
          {(['SIMULATED', 'LOCAL_OCR', 'EXTERNAL_API'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setSelectedProvider(p)}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                selectedProvider === p
                  ? 'bg-white text-indigo-700 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Input and Presets */}
        <div className="space-y-5 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Upload className="w-4 h-4 text-indigo-600" />
            <span>Upload Test Plate Frame</span>
          </h2>

          {/* File Upload Zone */}
          <label className="border-2 border-dashed border-slate-300 hover:border-indigo-500 rounded-xl p-5 text-center flex flex-col items-center justify-center gap-2 cursor-pointer transition-all bg-slate-50/60 hover:bg-indigo-50/40">
            <Camera className="w-8 h-8 text-slate-400" />
            <span className="text-xs font-bold text-slate-700">Click to upload vehicle image</span>
            <span className="text-[11px] text-slate-400">PNG, JPG, or WEBP up to 10MB</span>
            <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
          </label>

          {/* Sample Presets */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <label className="text-xs font-bold text-slate-700 block">Or Select Sample Presets:</label>
            <div className="space-y-1.5">
              {samplePresets.map((preset, idx) => (
                <button
                  key={idx}
                  onClick={() => handlePresetSelect(preset)}
                  className="w-full text-left p-2.5 rounded-xl border border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/50 text-xs flex items-center justify-between transition-all"
                >
                  <div>
                    <strong className="block text-slate-800">{preset.label}</strong>
                    <span className="font-mono text-[11px] text-indigo-600 font-bold">{preset.plate}</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      preset.quality === 'HIGH'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {preset.conf}%
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Center & Right Column: Bounding Box & Recognition Breakdown */}
        <div className="lg:col-span-2 space-y-5 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Layers className="w-4 h-4 text-indigo-600" />
            <span>Detection Frame & Optical Character Extraction</span>
          </h2>

          {/* Simulated Viewfinder / Uploaded Preview */}
          <div className="relative w-full h-64 bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 flex items-center justify-center">
            {imagePreview ? (
              <img src={imagePreview} alt="Uploaded Plate" className="w-full h-full object-contain" />
            ) : (
              <div className="absolute inset-0 bg-radial from-slate-900 to-slate-950 flex flex-col items-center justify-center p-6 text-center space-y-3">
                <div className="w-80 h-28 border-2 border-dashed border-emerald-500/70 rounded-xl bg-slate-900/90 flex flex-col items-center justify-center p-4 backdrop-blur-xs relative">
                  <div className="absolute top-2 left-2 text-[9px] font-mono text-emerald-400">
                    BOUNDING_BOX: [120, 280, 320, 90]
                  </div>
                  <div className="text-2xl font-mono font-black text-white tracking-widest bg-slate-950 py-1.5 px-4 rounded-lg border border-slate-800 shadow-inner">
                    {isProcessing ? 'EXTRACTING...' : anprResult?.detectedText || selectedPresetPlate}
                  </div>
                  <div className="text-[10px] text-slate-400 pt-1 font-mono">
                    MODEL: PlateNet-ResNet18-FP16 • FPS: 42
                  </div>
                </div>
              </div>
            )}

            {/* Viewfinder Target Frame Lines */}
            <div className="absolute top-3 left-3 w-4 h-4 border-t-2 border-l-2 border-indigo-500"></div>
            <div className="absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-indigo-500"></div>
            <div className="absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-indigo-500"></div>
            <div className="absolute bottom-3 right-3 w-4 h-4 border-b-2 border-r-2 border-indigo-500"></div>
          </div>

          {/* Recognition Results Summary */}
          {anprResult && (
            <div className="space-y-4 pt-2">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-xs">
                <div>
                  <span className="text-slate-400 block text-[10px]">Extracted Text:</span>
                  <span className="font-mono font-bold text-slate-900 text-sm">
                    {anprResult.detectedText}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Normalized Plate:</span>
                  <span className="font-mono font-bold text-indigo-700 text-sm">
                    {anprResult.normalizedPlate}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Recognition Confidence:</span>
                  <span
                    className={`font-mono font-extrabold text-sm ${
                      anprResult.confidence >= 80 ? 'text-emerald-600' : 'text-rose-600'
                    }`}
                  >
                    {anprResult.confidence.toFixed(1)}%
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px]">Active Provider:</span>
                  <span className="font-mono font-semibold text-slate-700">{anprResult.provider}</span>
                </div>
              </div>

              {anprResult.isLowConfidence && (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>
                    Low Confidence Alert ({anprResult.confidence.toFixed(1)}% &lt; 80% threshold). This frame would require operator verification at the entry gate.
                  </span>
                </div>
              )}

              {/* Operator Plate Correction Input */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                <label className="text-xs font-bold text-slate-800 block">
                  Operator Manual OCR Correction / Override:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={correctedPlate}
                    onChange={(e) => setCorrectedPlate(normalizePlate(e.target.value))}
                    className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-indigo-500 outline-hidden"
                  />
                  <button
                    onClick={() => {
                      navigate(`/kiosk?plate=${encodeURIComponent(correctedPlate)}`)
                    }}
                    className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs"
                  >
                    <span>Send to Entry Gate</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

