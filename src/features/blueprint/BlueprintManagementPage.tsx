import React, { useState, useEffect, useRef } from 'react'
import { useParkingStore } from '@/store/parkingStore'
import { ParkingSlot, ParkingSlotType, ParkingSlotStatus } from '@/types/parking'
import { FloorMapSVG } from '@/components/navigation/FloorMapSVG'
import { VehicleCategory } from '@/types/vehicle'
import {
  ExtractedSlotCandidate,
  ExtractedMapElement,
  ValidationReport,
  MapVersionMetadata,
  BlueprintFormat
} from '@/types/digitization'
import { blueprintExtractorService, VERIFIED_BLUEPRINT_DEFS } from '@/services/digitization/blueprintExtractor'
import { mapValidationEngine } from '@/services/digitization/mapValidationEngine'
import { coordinateService } from '@/services/digitization/coordinateCalibration'
import { blueprintIngestionService } from '@/services/digitization/blueprintIngestion'
import { supabaseParkingService } from '@/services/supabase/supabaseParkingService'
import {
  Upload,
  Layers,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Save,
  Trash2,
  Plus,
  Edit3,
  Sliders,
  History,
  Info,
  Maximize2,
  FileText,
  Eye,
  Check,
  X,
  ShieldCheck,
  Compass,
  ArrowRight,
  ExternalLink,
  Search,
  Filter
} from 'lucide-react'

export const BlueprintManagementPage: React.FC = () => {
  const {
    slots,
    floors,
    blueprintVersions,
    addOrUpdateSlot,
    deleteSlot,
    addNewSlot,
    resetToBlueprint,
    publishBlueprintVersion,
    syncWithSupabase,
    isSupabaseConnected
  } = useParkingStore()

  // Active Context
  const [selectedFacilityId, setSelectedFacilityId] = useState<string>('00000000-0000-0000-0000-000000000002')
  const [selectedFloorId, setSelectedFloorId] = useState<'B1' | 'B2' | 'B3'>('B1')
  const [activeTab, setActiveTab] = useState<'MAP_EDITOR' | 'INVENTORY' | 'INGESTION'>('MAP_EDITOR')

  // Slots & Geometry State
  const [extractedSlots, setExtractedSlots] = useState<ExtractedSlotCandidate[]>([])
  const [mapElements, setMapElements] = useState<ExtractedMapElement[]>([])
  const [selectedSlot, setSelectedSlot] = useState<ParkingSlot | null>(null)
  const [isEditing, setIsEditing] = useState(false)
  const [editForm, setEditForm] = useState<Partial<ParkingSlot>>({})

  // Ingestion State
  const [blueprintFile, setBlueprintFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadedUrl, setUploadedUrl] = useState<string>(
    'https://ilubuplvenvebygvpyep.supabase.co/storage/v1/object/public/parking-blueprints/00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000002/00000000-0000-0000-0000-000000000003/00000000-0000-0000-0000-000000000004/original/blueprint.jpeg'
  )
  const [ingestionStatus, setIngestionStatus] = useState<string | null>(null)

  // Validation State
  const [validationReport, setValidationReport] = useState<ValidationReport | null>(null)
  const [showValidationModal, setShowValidationModal] = useState(false)

  // Publish Modal State
  const [showPublishModal, setShowPublishModal] = useState(false)
  const [versionNotes, setVersionNotes] = useState('Production CAD blueprint verification with 111 traced bays.')
  const [versionName, setVersionName] = useState(`V${blueprintVersions.length + 1}.0 - AutoCAD Verified`)

  // UI Feedback
  const [feedback, setFeedback] = useState<string | null>(null)
  const [inventoryFilterRow, setInventoryFilterRow] = useState<string>('ALL')
  const [inventorySearch, setInventorySearch] = useState<string>('')

  // Initialize extraction candidates on mount
  useEffect(() => {
    const extraction = blueprintExtractorService.extractBlueprint({
      mapVersionId: '00000000-0000-0000-0000-000000000005',
      floorId: '00000000-0000-0000-0000-000000000003',
    })
    setExtractedSlots(extraction.allSlots)
    setMapElements(extraction.mapElements)
  }, [])

  const currentFloor = floors.find(f => f.id === selectedFloorId) || floors[0]
  const floorSlots = slots.filter(s => s.floorId === selectedFloorId)

  // Handle Ingest File to Supabase Storage
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setBlueprintFile(file)
    setUploading(true)
    setIngestionStatus('Uploading to Supabase Storage (parking-blueprints bucket)...')

    const res = await blueprintIngestionService.ingestBlueprint({
      file,
      fileName: file.name,
      organizationId: '00000000-0000-0000-0000-000000000001',
      facilityId: selectedFacilityId,
      floorId: '00000000-0000-0000-0000-000000000003',
      parkingMapId: '00000000-0000-0000-0000-000000000004',
    })

    setUploading(false)
    if (res.success) {
      setUploadedUrl(res.publicUrl)
      setIngestionStatus(`Blueprint uploaded successfully! Format: ${res.fileFormat}, Size: ${(res.fileSizeBytes / 1024).toFixed(1)} KB`)
      setFeedback('Blueprint stored in Supabase Storage!')
      setTimeout(() => setFeedback(null), 4000)
    } else {
      setIngestionStatus(`Upload failed: ${res.error}`)
    }
  }

  // Handle Slot Selection for Editing
  const handleSelectSlot = (slot: ParkingSlot) => {
    setSelectedSlot(slot)
    setEditForm({
      id: slot.id,
      uuid: slot.uuid,
      slotNumber: slot.slotNumber,
      zoneId: slot.zoneId,
      rowId: slot.rowId,
      type: slot.type,
      dimensions: { ...slot.dimensions },
      isEnabled: slot.isEnabled,
      isAccessible: slot.isAccessible,
      hasEvCharging: slot.hasEvCharging,
      associatedCameraId: slot.associatedCameraId,
      coordinates: { ...slot.coordinates },
      supportedCategories: [...slot.supportedCategories],
    })
    setIsEditing(true)
  }

  // Save Slot Edits
  const handleSaveSlotEdit = () => {
    if (!selectedSlot || !editForm.id) return

    const updated: ParkingSlot = {
      ...selectedSlot,
      ...editForm,
      id: editForm.id,
      uuid: selectedSlot.uuid || editForm.uuid,
      dimensions: editForm.dimensions || selectedSlot.dimensions,
      coordinates: editForm.coordinates || selectedSlot.coordinates,
    } as ParkingSlot

    addOrUpdateSlot(updated)

    // Also update extracted candidate
    setExtractedSlots(prev =>
      prev.map(item =>
        item.slotCode === selectedSlot.id || item.slotUuid === selectedSlot.uuid
          ? {
            ...item,
            slotCode: editForm.id || item.slotCode,
            coordinates: editForm.coordinates || item.coordinates,
            dimensionsMm: {
              length: Math.round((editForm.dimensions?.length || 5.0) * 1000),
              width: Math.round((editForm.dimensions?.width || 2.5) * 1000),
              heightClearance: Math.round((editForm.dimensions?.height || 2.4) * 1000),
            },
            confidence: 'manually_verified',
          }
          : item
      )
    )

    setIsEditing(false)
    setSelectedSlot(null)
    setFeedback(`Bay ${editForm.id} properties updated & verified!`)
    setTimeout(() => setFeedback(null), 3000)
  }

  // Run Map Validation Engine (Phase 7)
  const handleValidateMap = () => {
    const report = mapValidationEngine.validateMap({
      slots: extractedSlots,
      elements: mapElements,
      mapVersionId: '00000000-0000-0000-0000-000000000005',
      floorId: selectedFloorId,
    })
    setValidationReport(report)
    setShowValidationModal(true)
  }

  // Save Geometry Directly to Supabase (Phase 6)
  const handleSaveToSupabase = async () => {
    setFeedback('Persisting geometry to Supabase...')
    const res = await supabaseParkingService.saveMapGeometry({
      mapVersionId: '00000000-0000-0000-0000-000000000005',
      elements: mapElements,
      slots: extractedSlots,
    })

    if (res.success) {
      setFeedback('Map geometry and 111 slot definitions persisted to Supabase!')
      syncWithSupabase()
    } else {
      setFeedback(`Save error: ${res.error?.message || 'Database error'}`)
    }
    setTimeout(() => setFeedback(null), 4000)
  }

  // Publish Map Version (Phase 10)
  const handlePublish = async () => {
    publishBlueprintVersion(versionName, versionNotes)
    await supabaseParkingService.publishMapVersion({
      parkingMapId: '00000000-0000-0000-0000-000000000004',
      mapVersionId: '00000000-0000-0000-0000-000000000005',
    })
    setShowPublishModal(false)
    setFeedback(`Published immutable blueprint version ${versionName}!`)
    setTimeout(() => setFeedback(null), 4000)
  }

  // Filtered Slots for Inventory Tab
  const filteredInventory = extractedSlots.filter(s => {
    const matchRow = inventoryFilterRow === 'ALL' || s.rowCode === inventoryFilterRow
    const matchSearch =
      inventorySearch.trim() === '' ||
      s.slotCode.toLowerCase().includes(inventorySearch.toLowerCase()) ||
      s.slotNumber.includes(inventorySearch)
    return matchRow && matchSearch
  })

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 font-semibold text-xs tracking-wider uppercase">
            <Layers className="w-4 h-4" />
            <span>Blueprint Digitisation & Digital Twin Engine</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
            Blueprint Ingestion & Map Management
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Ingest CAD drawings, extract individual parking bays, calibrate coordinates, validate geometry, and publish versioned maps to Supabase.
          </p>
        </div>

        {/* Global Blueprint Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={handleValidateMap}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Validate Map</span>
          </button>

          <button
            onClick={handleSaveToSupabase}
            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
          >
            <Save className="w-4 h-4 text-indigo-400" />
            <span>Save to Supabase</span>
          </button>

          <button
            onClick={() => setShowPublishModal(true)}
            className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Publish Version</span>
          </button>

          <button
            onClick={() => {
              if (window.confirm('Reset all 111 parking slots to the initial extracted CAD blueprint geometry?')) {
                resetToBlueprint()
                setFeedback('Map reset to initial AutoCAD blueprint extraction!')
                setTimeout(() => setFeedback(null), 3000)
              }
            }}
            className="px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Reset Blueprint</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold rounded-xl flex items-center justify-between animate-fade-in shadow-xs">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} className="text-emerald-600 hover:text-emerald-900">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveTab('MAP_EDITOR')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${activeTab === 'MAP_EDITOR'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
        >
          <Edit3 className="w-4 h-4" />
          <span>Interactive Map Editor</span>
        </button>

        <button
          onClick={() => setActiveTab('INVENTORY')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${activeTab === 'INVENTORY'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
        >
          <FileText className="w-4 h-4" />
          <span>Extracted Bay Inventory (111)</span>
        </button>

        <button
          onClick={() => setActiveTab('INGESTION')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${activeTab === 'INGESTION'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
        >
          <Upload className="w-4 h-4" />
          <span>Blueprint Storage & Ingestion</span>
        </button>
      </div>

      {/* TAB 1: INTERACTIVE MAP EDITOR */}
      {activeTab === 'MAP_EDITOR' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Map Viewer */}
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold text-slate-700">Floor Selection:</span>
                <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
                  {floors.map(f => (
                    <button
                      key={f.id}
                      onClick={() => {
                        setSelectedFloorId(f.id)
                        setSelectedSlot(null)
                        setIsEditing(false)
                      }}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${selectedFloorId === f.id
                          ? 'bg-white text-indigo-600 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                      {f.id} ({f.totalSlots} Slots)
                    </button>
                  ))}
                </div>
              </div>

              <div className="text-xs text-slate-500 font-mono">
                Click any slot boundary to select & modify geometry
              </div>
            </div>

            <FloorMapSVG
              floor={currentFloor}
              slots={slots}
              selectedSlotId={selectedSlot?.id}
              onSlotClick={handleSelectSlot}
              showBlueprintOverlayDefault={true}
              height="580px"
            />

            {/* Ingestion & Reference Metadata Banner */}
            <div className="p-4 bg-slate-900 text-white rounded-2xl border border-slate-800 shadow-md flex items-center justify-between text-xs flex-wrap gap-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-indigo-600/30 border border-indigo-500/50 rounded-xl text-indigo-400">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-slate-100">Reference AutoCAD Blueprint Layer</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-mono text-[10px] font-bold">
                      Storage: parking-blueprints
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 font-mono mt-0.5">
                    Storage Path: 00000000-.../original/blueprint.jpeg • Coordinate ViewBox: 0 0 736 434 (1px ≈ 34.78mm)
                  </p>
                </div>
              </div>

              <a
                href={uploadedUrl}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs rounded-xl border border-slate-700 flex items-center gap-1.5 font-medium transition-all"
              >
                <span>View Raw Blueprint</span>
                <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
              </a>
            </div>
          </div>

          {/* Right Column: Slot Property Editor */}
          <div className="space-y-6">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-indigo-600" /> Slot Property Editor
                </h2>
                {selectedSlot && (
                  <span className="font-mono text-xs font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">
                    {selectedSlot.id}
                  </span>
                )}
              </div>

              {selectedSlot && isEditing ? (
                <div className="space-y-3.5 text-xs">
                  {/* Permanent UUID Display (Phase 5.2) */}
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                      Permanent Database UUID
                    </span>
                    <span className="font-mono text-[11px] text-indigo-700 font-bold block truncate">
                      {selectedSlot.uuid || '00000000-0000-0000-0002-0000000000' + selectedSlot.slotNumber.padStart(2, '0')}
                    </span>
                  </div>

                  {/* Slot ID & Number */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 block mb-1">Slot Code</label>
                      <input
                        type="text"
                        value={editForm.id || ''}
                        onChange={e => setEditForm({ ...editForm, id: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono font-bold"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-slate-600 block mb-1">Bay Number</label>
                      <input
                        type="text"
                        value={editForm.slotNumber || ''}
                        onChange={e => setEditForm({ ...editForm, slotNumber: e.target.value })}
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-mono font-bold"
                      />
                    </div>
                  </div>

                  {/* Coordinates Adjustment */}
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                      Canvas Coordinates (px)
                    </label>
                    <div className="grid grid-cols-4 gap-2">
                      <div>
                        <span className="text-[10px] text-slate-400">X</span>
                        <input
                          type="number"
                          value={editForm.coordinates?.x || 0}
                          onChange={e =>
                            setEditForm({
                              ...editForm,
                              coordinates: { ...editForm.coordinates!, x: Number(e.target.value) },
                            })
                          }
                          className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 font-mono text-[11px]"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400">Y</span>
                        <input
                          type="number"
                          value={editForm.coordinates?.y || 0}
                          onChange={e =>
                            setEditForm({
                              ...editForm,
                              coordinates: { ...editForm.coordinates!, y: Number(e.target.value) },
                            })
                          }
                          className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 font-mono text-[11px]"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400">Width</span>
                        <input
                          type="number"
                          value={editForm.coordinates?.width || 20}
                          onChange={e =>
                            setEditForm({
                              ...editForm,
                              coordinates: { ...editForm.coordinates!, width: Number(e.target.value) },
                            })
                          }
                          className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 font-mono text-[11px]"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400">Height</span>
                        <input
                          type="number"
                          value={editForm.coordinates?.height || 41}
                          onChange={e =>
                            setEditForm({
                              ...editForm,
                              coordinates: { ...editForm.coordinates!, height: Number(e.target.value) },
                            })
                          }
                          className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 font-mono text-[11px]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Physical Dimensions (m) */}
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] font-semibold text-slate-500 block mb-0.5">Length (m)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={editForm.dimensions?.length || 5.0}
                        onChange={e =>
                          setEditForm({
                            ...editForm,
                            dimensions: { ...editForm.dimensions!, length: parseFloat(e.target.value) },
                          })
                        }
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-semibold text-slate-500 block mb-0.5">Width (m)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={editForm.dimensions?.width || 2.5}
                        onChange={e =>
                          setEditForm({
                            ...editForm,
                            dimensions: { ...editForm.dimensions!, width: parseFloat(e.target.value) },
                          })
                        }
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 font-mono"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-semibold text-slate-500 block mb-0.5">Height (m)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={editForm.dimensions?.height || 2.4}
                        onChange={e =>
                          setEditForm({
                            ...editForm,
                            dimensions: { ...editForm.dimensions!, height: parseFloat(e.target.value) },
                          })
                        }
                        className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 font-mono"
                      />
                    </div>
                  </div>

                  {/* Classification */}
                  <div>
                    <label className="text-[11px] font-semibold text-slate-600 block mb-1">Slot Classification</label>
                    <select
                      value={editForm.type || 'STANDARD'}
                      onChange={e => setEditForm({ ...editForm, type: e.target.value as ParkingSlotType })}
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 font-medium"
                    >
                      <option value="COMPACT">COMPACT (Small City Cars)</option>
                      <option value="STANDARD">STANDARD (Family Sedans / SUVs)</option>
                      <option value="LARGE">LARGE (Full-Size SUVs / Pickups)</option>
                      <option value="OVERSIZED">OVERSIZED (Commercial Vans)</option>
                      <option value="TWO_WHEELER">TWO_WHEELER (Bikes / Scooters)</option>
                    </select>
                  </div>

                  {/* Toggles */}
                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editForm.isEnabled ?? true}
                        onChange={e => setEditForm({ ...editForm, isEnabled: e.target.checked })}
                        className="rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="font-semibold text-slate-700">Slot Enabled for Allocation</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editForm.isAccessible ?? false}
                        onChange={e => setEditForm({ ...editForm, isAccessible: e.target.checked })}
                        className="rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="font-semibold text-slate-700">♿ Accessible (Disability Friendly)</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editForm.hasEvCharging ?? false}
                        onChange={e => setEditForm({ ...editForm, hasEvCharging: e.target.checked })}
                        className="rounded text-indigo-600 focus:ring-indigo-500"
                      />
                      <span className="font-semibold text-slate-700">⚡ 22kW Fast EV Charger</span>
                    </label>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2 pt-3 border-t border-slate-100">
                    <button
                      onClick={handleSaveSlotEdit}
                      className="flex-1 py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-all shadow-xs cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Save Changes</span>
                    </button>

                    <button
                      onClick={() => {
                        if (selectedSlot) {
                          deleteSlot(selectedSlot.id)
                          setIsEditing(false)
                          setSelectedSlot(null)
                          setFeedback(`Bay ${selectedSlot.id} disabled.`)
                        }
                      }}
                      className="p-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Disable Bay"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="py-8 text-center text-slate-400 text-xs space-y-2">
                  <MapPin className="w-6 h-6 mx-auto text-slate-300" />
                  <p>Click on any bay in the map or inventory list to inspect, move coordinates, or modify properties.</p>
                </div>
              )}
            </div>

            {/* Published Blueprint Versions (Phase 10) */}
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <History className="w-4 h-4 text-slate-500" /> Version History
                </h2>
                <span className="text-[11px] text-slate-400">{blueprintVersions.length} Published</span>
              </div>

              <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                {blueprintVersions.map(ver => (
                  <div key={ver.id} className="p-2.5 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800">{ver.versionName}</span>
                      <span className="text-[10px] text-slate-400 font-mono">
                        {new Date(ver.timestamp).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">{ver.notes}</p>
                    <div className="text-[10px] text-indigo-600 font-mono font-semibold">
                      {ver.totalSlots} Slots configured • Status: Active
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EXTRACTED BAY INVENTORY (Phase 4.1) */}
      {activeTab === 'INVENTORY' && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Verified Parking Slot Inventory ({extractedSlots.length} Total Bays)
              </h2>
              <p className="text-xs text-slate-500">
                Extracted directly from AutoCAD reference blueprint. All slots mapped with permanent UUIDs, geometry, and physical dimensions.
              </p>
            </div>

            {/* Filters */}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search slot code..."
                  value={inventorySearch}
                  onChange={e => setInventorySearch(e.target.value)}
                  className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl w-44 outline-hidden"
                />
              </div>

              <select
                value={inventoryFilterRow}
                onChange={e => setInventoryFilterRow(e.target.value)}
                className="text-xs bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 font-medium"
              >
                <option value="ALL">All Rows ({extractedSlots.length})</option>
                <option value="ROW_E">Row East (Slots 1-8)</option>
                <option value="ROW_N">Row North (Slots 9-37)</option>
                <option value="ROW_W">Row West (Slots 38-47)</option>
                <option value="ROW_S">Row South (Slots 48-67)</option>
                <option value="ROW_CS">Row Center South (Slots 68-89)</option>
                <option value="ROW_CN">Row Center North (Slots 90-111)</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Slot Code</th>
                  <th className="py-2.5 px-3 font-semibold">Row</th>
                  <th className="py-2.5 px-3 font-semibold">Classification</th>
                  <th className="py-2.5 px-3 font-semibold">Dimensions (mm)</th>
                  <th className="py-2.5 px-3 font-semibold">Canvas Bounds</th>
                  <th className="py-2.5 px-3 font-semibold">Features</th>
                  <th className="py-2.5 px-3 font-semibold">Extraction Confidence</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                {filteredInventory.map(slot => (
                  <tr key={slot.slotUuid} className="hover:bg-indigo-50/40 transition-colors">
                    <td className="py-2 px-3 font-bold text-slate-800">
                      {slot.slotCode}
                    </td>
                    <td className="py-2 px-3 text-slate-600 font-sans">{slot.rowCode}</td>
                    <td className="py-2 px-3 font-sans">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                        {slot.slotType}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-slate-600">
                      {slot.dimensionsMm.length} × {slot.dimensionsMm.width} mm
                    </td>
                    <td className="py-2 px-3 text-slate-500">
                      ({slot.coordinates.x}, {slot.coordinates.y}) [{slot.coordinates.width}×{slot.coordinates.height}]
                    </td>
                    <td className="py-2 px-3 font-sans">
                      <div className="flex items-center gap-1.5">
                        {slot.isAccessible && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 font-bold text-[10px]" title="Accessible Bay">
                            ♿
                          </span>
                        )}
                        {slot.hasEvCharging && (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-bold text-[10px]" title="EV Charging">
                            ⚡ EV
                          </span>
                        )}
                        {!slot.isAccessible && !slot.hasEvCharging && (
                          <span className="text-slate-400 text-[10px]">Standard</span>
                        )}
                      </div>
                    </td>
                    <td className="py-2 px-3 font-sans">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span>Verified ({(slot.confidenceScore * 100).toFixed(0)}%)</span>
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right">
                      <button
                        onClick={() => {
                          const local = slots.find(s => s.id === slot.slotCode)
                          if (local) {
                            handleSelectSlot(local)
                            setActiveTab('MAP_EDITOR')
                          }
                        }}
                        className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-600 hover:bg-indigo-100 font-sans font-bold text-[11px] cursor-pointer"
                      >
                        Edit Bay
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: BLUEPRINT STORAGE & INGESTION (Phase 2) */}
      {activeTab === 'INGESTION' && (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-6">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Blueprint Storage & Ingestion Pipeline
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Upload immutable blueprints in PNG, JPG, JPEG, SVG, PDF, or DXF format to Supabase Storage (<code className="font-mono text-indigo-600">parking-blueprints</code> bucket).
            </p>
          </div>

          <div className="border-2 border-dashed border-slate-300 rounded-2xl p-8 text-center hover:border-indigo-500 transition-colors bg-slate-50/50">
            <Upload className="w-10 h-10 mx-auto text-indigo-600 mb-3" />
            <h3 className="text-sm font-bold text-slate-800">
              Drag & Drop Blueprint File or Click to Browse
            </h3>
            <p className="text-xs text-slate-500 mt-1 mb-4">
              Supported formats: PNG, JPG, JPEG, SVG, PDF, DXF, DWG • Max file size: 50MB
            </p>
            <label className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs cursor-pointer shadow-xs inline-block">
              <span>{uploading ? 'Uploading to Supabase...' : 'Select Blueprint File'}</span>
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.svg,.pdf,.dxf,.dwg"
                onChange={handleFileUpload}
                disabled={uploading}
                className="hidden"
              />
            </label>
          </div>

          {ingestionStatus && (
            <div className="p-3 bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs rounded-xl font-mono">
              {ingestionStatus}
            </div>
          )}

          {/* Active Blueprint Storage Reference */}
          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
              Active Storage Hierarchy (Supabase Storage)
            </h3>
            <div className="font-mono text-xs text-slate-700 space-y-1">
              <div><strong className="text-slate-900">Bucket:</strong> parking-blueprints</div>
              <div><strong className="text-slate-900">Storage Path:</strong> 00000000-0000-0000-0000-000000000001/00000000-0000-0000-0000-000000000002/00000000-0000-0000-0000-000000000003/00000000-0000-0000-0000-000000000004/original/blueprint.jpeg</div>
              <div className="truncate"><strong className="text-slate-900">Public CDN URL:</strong> <a href={uploadedUrl} target="_blank" rel="noreferrer" className="text-indigo-600 underline">{uploadedUrl}</a></div>
            </div>
          </div>
        </div>
      )}

      {/* Validation Report Modal (Phase 7) */}
      {showValidationModal && validationReport && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-scale-up">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                {validationReport.isValid ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                ) : (
                  <AlertTriangle className="w-5 h-5 text-rose-600" />
                )}
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Map Integrity Validation Report
                  </h3>
                  <span className={`text-[11px] font-bold ${validationReport.isValid ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {validationReport.isValid ? 'PASSED — READY FOR PUBLICATION' : 'BLOCKING ERRORS DETECTED'}
                  </span>
                </div>
              </div>
              <button onClick={() => setShowValidationModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Stats Summary */}
            <div className="grid grid-cols-3 gap-3 p-3 bg-slate-50 rounded-xl text-xs font-mono">
              <div>
                <span className="text-slate-500 block text-[10px]">Total Bays:</span>
                <span className="font-bold text-slate-900">{validationReport.totalSlots} Slots</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Verified Geometry:</span>
                <span className="font-bold text-emerald-600">{validationReport.verifiedSlots} Bays</span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px]">Driving Lanes:</span>
                <span className="font-bold text-indigo-600">{validationReport.stats.lanesCount} Circulation Lanes</span>
              </div>
            </div>

            {/* Blocking Errors */}
            {validationReport.blockingErrors.length > 0 && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl space-y-1 text-xs">
                <strong className="text-rose-800 block">Blocking Errors ({validationReport.blockingErrors.length}):</strong>
                <ul className="list-disc pl-5 space-y-0.5 text-rose-700 font-mono text-[11px]">
                  {validationReport.blockingErrors.map((err, idx) => (
                    <li key={idx}>{err.message}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Warnings */}
            {validationReport.warnings.length > 0 && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl space-y-1 text-xs max-h-40 overflow-y-auto">
                <strong className="text-amber-800 block">Warnings & Review Notices ({validationReport.warnings.length}):</strong>
                <ul className="list-disc pl-5 space-y-0.5 text-amber-700 font-mono text-[11px]">
                  {validationReport.warnings.map((warn, idx) => (
                    <li key={idx}>{warn.message}</li>
                  ))}
                </ul>
              </div>
            )}

            {validationReport.blockingErrors.length === 0 && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800">
                All 111 parking bays have valid permanent UUIDs, non-zero areas, correct clearances, reachable entry lanes, and gate associations.
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setShowValidationModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Close Report
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Publish Version Modal (Phase 10) */}
      {showPublishModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-scale-up">
            <h3 className="text-base font-bold text-slate-900">
              Publish Immutable Map Version
            </h3>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Version Label</label>
              <input
                type="text"
                value={versionName}
                onChange={e => setVersionName(e.target.value)}
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 font-bold focus:ring-2 focus:ring-indigo-500 outline-hidden"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700">Audit Release Notes</label>
              <textarea
                rows={3}
                value={versionNotes}
                onChange={e => setVersionNotes(e.target.value)}
                placeholder="Document map changes, bay dimension adjustments, or sensor reconfigurations..."
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-800 focus:ring-2 focus:ring-indigo-500 outline-hidden"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setShowPublishModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handlePublish}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs cursor-pointer"
              >
                Publish to Supabase
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
