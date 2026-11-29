import React, { useState, useMemo } from 'react'
import { useParkingStore } from '@/store/parkingStore'
import { ParkingSlot, ParkingSlotType, ParkingSlotStatus, SlotDimensions } from '@/types/parking'
import { StatusPill } from '@/components/common/StatusPill'
import {
  Grid3X3,
  Search,
  Filter,
  Plus,
  Edit,
  Zap,
  Accessibility,
  AlertTriangle,
  CheckCircle2,
  X,
  Layers,
  MapPin,
  Car,
  Wrench,
  ShieldCheck,
  ChevronRight,
} from 'lucide-react'

export const ParkingLotManagement: React.FC = () => {
  const slots = useParkingStore(s => s.slots)
  const floors = useParkingStore(s => s.floors)
  const zones = useParkingStore(s => s.zones)
  const tickets = useParkingStore(s => s.tickets)
  const updateSlotStatus = useParkingStore(s => s.updateSlotStatus)
  const addOrUpdateSlot = useParkingStore(s => s.addOrUpdateSlot)

  // Filters
  const [selectedFloor, setSelectedFloor] = useState<string>('ALL')
  const [selectedZone, setSelectedZone] = useState<string>('ALL')
  const [selectedType, setSelectedType] = useState<string>('ALL')
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL')
  const [searchQuery, setSearchQuery] = useState<string>('')
  const [evOnly, setEvOnly] = useState<boolean>(false)
  const [accessibleOnly, setAccessibleOnly] = useState<boolean>(false)

  // Modal / Detail Panel State
  const [selectedSlot, setSelectedSlot] = useState<ParkingSlot | null>(null)
  const [isEditing, setIsEditing] = useState<boolean>(false)
  const [editFormData, setEditFormData] = useState<Partial<ParkingSlot>>({})
  const [maintReason, setMaintReason] = useState<string>('Routine sensor calibration & cleaning')

  // Filtered Slots
  const filteredSlots = useMemo(() => {
    return slots.filter(slot => {
      if (selectedFloor !== 'ALL' && slot.floorId !== selectedFloor) return false
      if (selectedZone !== 'ALL' && slot.zoneId !== selectedZone) return false
      if (selectedType !== 'ALL' && slot.type !== selectedType) return false
      if (selectedStatus !== 'ALL' && slot.status !== selectedStatus) return false
      if (evOnly && !slot.hasEvCharging) return false
      if (accessibleOnly && !slot.isAccessible) return false
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase()
        const matchId = slot.id.toLowerCase().includes(q)
        const matchReg = slot.currentVehicleReg?.toLowerCase().includes(q)
        if (!matchId && !matchReg) return false
      }
      return true
    })
  }, [slots, selectedFloor, selectedZone, selectedType, selectedStatus, evOnly, accessibleOnly, searchQuery])

  // Current ticket associated with selected slot
  const currentSlotTicket = selectedSlot?.currentTicketId
    ? tickets.find(t => t.id === selectedSlot.currentTicketId)
    : undefined

  const handleOpenDetail = (slot: ParkingSlot) => {
    setSelectedSlot(slot)
    setIsEditing(false)
    setEditFormData(slot)
  }

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedSlot) return

    addOrUpdateSlot({
      id: selectedSlot.id,
      ...editFormData,
    })

    setSelectedSlot(prev => (prev ? { ...prev, ...editFormData } : null))
    setIsEditing(false)
  }

  const handleStatusToggle = (newStatus: ParkingSlotStatus) => {
    if (!selectedSlot) return
    updateSlotStatus(selectedSlot.id, newStatus, newStatus === 'OUT_OF_SERVICE' ? maintReason : undefined)
    setSelectedSlot(prev => (prev ? { ...prev, status: newStatus } : null))
  }

  return (
    <div className="space-y-6">
      
      {/* Page Title & Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-4 bg-white rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <Grid3X3 className="w-5 h-5 text-brand-600" />
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">Parking Lot Management</h1>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure multi-floor parking bays, physical clearance constraints, EV readiness, and service statuses.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-slate-500">Showing:</span>
          <span className="px-2.5 py-1 rounded-lg bg-brand-50 text-brand-700 font-bold border border-brand-200">
            {filteredSlots.length} of {slots.length} Bays
          </span>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="p-4 bg-white rounded-2xl border border-slate-200 shadow-xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          
          {/* Search Input */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              placeholder="Search by bay ID or plate..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800 outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 font-medium"
            />
          </div>

          {/* Floor Filter */}
          <select
            value={selectedFloor}
            onChange={(e) => setSelectedFloor(e.target.value)}
            className="p-2 rounded-xl border border-slate-200 text-xs text-slate-800 bg-white font-medium outline-none focus:border-brand-500"
          >
            <option value="ALL">All Floors (B1, B2, B3)</option>
            {floors.map(f => (
              <option key={f.id} value={f.id}>Floor {f.id}</option>
            ))}
          </select>

          {/* Zone Filter */}
          <select
            value={selectedZone}
            onChange={(e) => setSelectedZone(e.target.value)}
            className="p-2 rounded-xl border border-slate-200 text-xs text-slate-800 bg-white font-medium outline-none focus:border-brand-500"
          >
            <option value="ALL">All Zones (A, B, C, D)</option>
            <option value="A">Zone A</option>
            <option value="B">Zone B</option>
            <option value="C">Zone C</option>
            <option value="D">Zone D</option>
          </select>

          {/* Slot Type Filter */}
          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="p-2 rounded-xl border border-slate-200 text-xs text-slate-800 bg-white font-medium outline-none focus:border-brand-500"
          >
            <option value="ALL">All Bay Types</option>
            <option value="TWO_WHEELER">Two-Wheeler</option>
            <option value="COMPACT">Compact</option>
            <option value="STANDARD">Standard</option>
            <option value="LARGE">Large SUV</option>
            <option value="OVERSIZED">Oversized / Van</option>
          </select>

          {/* Slot Status Filter */}
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="p-2 rounded-xl border border-slate-200 text-xs text-slate-800 bg-white font-medium outline-none focus:border-brand-500"
          >
            <option value="ALL">All Statuses</option>
            <option value="FREE">Free</option>
            <option value="RESERVED">Reserved</option>
            <option value="OCCUPIED">Occupied</option>
            <option value="RELEASING">Releasing</option>
            <option value="OUT_OF_SERVICE">Out of Service</option>
          </select>

        </div>

        {/* Feature Toggles */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 text-xs">
          <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
            <input
              type="checkbox"
              checked={evOnly}
              onChange={(e) => setEvOnly(e.target.checked)}
              className="rounded text-brand-600 focus:ring-brand-500 h-4 w-4"
            />
            <Zap className="w-3.5 h-3.5 text-emerald-600" />
            <span>EV Charging Only</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-700">
            <input
              type="checkbox"
              checked={accessibleOnly}
              onChange={(e) => setAccessibleOnly(e.target.checked)}
              className="rounded text-brand-600 focus:ring-brand-500 h-4 w-4"
            />
            <Accessibility className="w-3.5 h-3.5 text-blue-600" />
            <span>Accessible (Handicap) Only</span>
          </label>

          {(selectedFloor !== 'ALL' || selectedZone !== 'ALL' || selectedType !== 'ALL' || selectedStatus !== 'ALL' || evOnly || accessibleOnly || searchQuery) && (
            <button
              onClick={() => {
                setSelectedFloor('ALL')
                setSelectedZone('ALL')
                setSelectedType('ALL')
                setSelectedStatus('ALL')
                setEvOnly(false)
                setAccessibleOnly(false)
                setSearchQuery('')
              }}
              className="ml-auto text-brand-600 font-semibold hover:underline"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* Main Slots Interactive Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3">
        {filteredSlots.length === 0 ? (
          <div className="col-span-full py-16 text-center bg-white rounded-2xl border border-slate-200 text-slate-400 text-xs">
            No parking slots match the selected filters.
          </div>
        ) : (
          filteredSlots.map(slot => {
            const isSelected = selectedSlot?.id === slot.id
            return (
              <button
                key={slot.id}
                onClick={() => handleOpenDetail(slot)}
                className={`p-3 rounded-2xl border-2 text-left transition-all duration-150 flex flex-col justify-between h-28 relative group ${
                  isSelected
                    ? 'border-brand-600 ring-2 ring-brand-500/20 shadow-md bg-brand-50/40'
                    : 'border-slate-200 hover:border-slate-300 bg-white hover:shadow-xs'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="font-mono font-bold text-xs text-slate-900">{slot.id}</span>
                  <StatusPill status={slot.status} size="sm" showDot={true} />
                </div>

                <div className="my-auto">
                  <div className="text-[11px] font-semibold text-slate-700 capitalize truncate">
                    {slot.type.replace('_', ' ').toLowerCase()}
                  </div>
                  <div className="text-[10px] text-slate-400 font-mono">
                    {slot.dimensions.length}m × {slot.dimensions.width}m
                  </div>
                </div>

                {/* Badges on bottom */}
                <div className="flex items-center justify-between w-full text-[10px] text-slate-400 pt-1 border-t border-slate-100">
                  <span>Zone {slot.zoneId}</span>
                  <div className="flex items-center gap-1">
                    {slot.hasEvCharging && <Zap className="w-3 h-3 text-emerald-500" />}
                    {slot.isAccessible && <Accessibility className="w-3 h-3 text-blue-500" />}
                  </div>
                </div>
              </button>
            )
          })
        )}
      </div>

      {/* Detail & Edit Modal Drawer */}
      {selectedSlot && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl border border-slate-200 overflow-hidden animate-in zoom-in-95 duration-200">
            
            {/* Modal Header */}
            <div className="p-5 bg-slate-900 text-white flex items-center justify-between">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-brand-400">Bay Inspector</span>
                <div className="text-xl font-bold font-mono text-white mt-0.5">{selectedSlot.id}</div>
              </div>

              <div className="flex items-center gap-2">
                <StatusPill status={selectedSlot.status} size="md" />
                <button
                  onClick={() => setSelectedSlot(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              
              {!isEditing ? (
                /* READ-ONLY DETAIL VIEW */
                <div className="space-y-4">
                  {/* Slot Specs Grid */}
                  <div className="grid grid-cols-2 gap-3 p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs">
                    <div>
                      <span className="text-slate-400">Bay Type:</span>
                      <div className="font-bold text-slate-900 text-sm mt-0.5">{selectedSlot.type}</div>
                    </div>
                    <div>
                      <span className="text-slate-400">Location:</span>
                      <div className="font-bold text-slate-900 text-sm mt-0.5">Floor {selectedSlot.floorId} • Zone {selectedSlot.zoneId}</div>
                    </div>
                    <div>
                      <span className="text-slate-400">Dimensions:</span>
                      <div className="font-mono font-bold text-slate-900 mt-0.5">
                        {selectedSlot.dimensions.length}m L × {selectedSlot.dimensions.width}m W
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400">Height Clearance:</span>
                      <div className="font-mono font-bold text-slate-900 mt-0.5">
                        {selectedSlot.dimensions.height}m max
                      </div>
                    </div>
                    <div>
                      <span className="text-slate-400">Distance from Entry:</span>
                      <div className="font-mono font-bold text-slate-900 mt-0.5">{selectedSlot.entryDistanceMeters} meters</div>
                    </div>
                    <div>
                      <span className="text-slate-400">Amenities:</span>
                      <div className="flex items-center gap-2 mt-0.5">
                        {selectedSlot.hasEvCharging && <span className="text-emerald-600 font-semibold">⚡ EV Fast AC</span>}
                        {selectedSlot.isAccessible && <span className="text-blue-600 font-semibold">♿ Accessible</span>}
                        {!selectedSlot.hasEvCharging && !selectedSlot.isAccessible && <span className="text-slate-500">Standard</span>}
                      </div>
                    </div>
                  </div>

                  {/* Active Ticket / Occupant Details if present */}
                  {currentSlotTicket && (
                    <div className="p-4 bg-blue-50 border border-blue-200 rounded-2xl space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-blue-900">Current Occupant</span>
                        <span className="font-mono font-bold text-blue-700">{currentSlotTicket.ticketNumber}</span>
                      </div>
                      <div className="text-slate-700">
                        Vehicle: <strong className="font-mono">{currentSlotTicket.registrationNumber || 'Standard'}</strong> ({currentSlotTicket.vehicleCategory})
                      </div>
                      <div className="text-slate-500 text-[11px]">
                        Entry: {new Date(currentSlotTicket.entryTime).toLocaleTimeString()}
                      </div>
                    </div>
                  )}

                  {selectedSlot.outOfServiceReason && (
                    <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-2xl text-amber-900 text-xs flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>{selectedSlot.outOfServiceReason}</span>
                    </div>
                  )}

                  {/* Admin State Change Controls */}
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <span className="text-xs font-bold text-slate-700">Admin Actions</span>
                    <div className="flex flex-wrap gap-2">
                      {selectedSlot.status !== 'FREE' && (
                        <button
                          onClick={() => handleStatusToggle('FREE')}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
                        >
                          Mark Free (Release)
                        </button>
                      )}

                      {selectedSlot.status !== 'OUT_OF_SERVICE' ? (
                        <button
                          onClick={() => handleStatusToggle('OUT_OF_SERVICE')}
                          className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs"
                        >
                          Take Out of Service (Maintenance)
                        </button>
                      ) : (
                        <button
                          onClick={() => handleStatusToggle('FREE')}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs"
                        >
                          Restore to Service
                        </button>
                      )}

                      <button
                        onClick={() => setIsEditing(true)}
                        className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center gap-1.5 ml-auto"
                      >
                        <Edit className="w-3.5 h-3.5" />
                        <span>Edit Dimensions / Type</span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                /* EDIT FORM VIEW */
                <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Bay Type</label>
                    <select
                      value={editFormData.type || selectedSlot.type}
                      onChange={(e) => setEditFormData({ ...editFormData, type: e.target.value as ParkingSlotType })}
                      className="w-full p-2.5 rounded-xl border border-slate-300 font-medium text-slate-900 bg-white"
                    >
                      <option value="TWO_WHEELER">Two-Wheeler</option>
                      <option value="COMPACT">Compact</option>
                      <option value="STANDARD">Standard</option>
                      <option value="LARGE">Large SUV</option>
                      <option value="OVERSIZED">Oversized / Van</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Length (Meters)</label>
                      <input
                        type="number"
                        step="0.05"
                        value={editFormData.dimensions?.length ?? selectedSlot.dimensions.length}
                        onChange={(e) => setEditFormData({
                          ...editFormData,
                          dimensions: {
                            ...selectedSlot.dimensions,
                            ...(editFormData.dimensions || {}),
                            length: parseFloat(e.target.value) || 5.0,
                          }
                        })}
                        className="w-full p-2.5 rounded-xl border border-slate-300 font-mono text-slate-900"
                      />
                    </div>

                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Width (Meters)</label>
                      <input
                        type="number"
                        step="0.05"
                        value={editFormData.dimensions?.width ?? selectedSlot.dimensions.width}
                        onChange={(e) => setEditFormData({
                          ...editFormData,
                          dimensions: {
                            ...selectedSlot.dimensions,
                            ...(editFormData.dimensions || {}),
                            width: parseFloat(e.target.value) || 2.5,
                          }
                        })}
                        className="w-full p-2.5 rounded-xl border border-slate-300 font-mono text-slate-900"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-4 pt-2">
                    <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-800">
                      <input
                        type="checkbox"
                        checked={editFormData.hasEvCharging ?? selectedSlot.hasEvCharging}
                        onChange={(e) => setEditFormData({ ...editFormData, hasEvCharging: e.target.checked })}
                        className="rounded text-brand-600 h-4 w-4"
                      />
                      <span>EV Charging Station</span>
                    </label>

                    <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-800">
                      <input
                        type="checkbox"
                        checked={editFormData.isAccessible ?? selectedSlot.isAccessible}
                        onChange={(e) => setEditFormData({ ...editFormData, isAccessible: e.target.checked })}
                        className="rounded text-brand-600 h-4 w-4"
                      />
                      <span>Accessible (Handicap)</span>
                    </label>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      className="px-4 py-2 text-slate-600 hover:text-slate-900 font-semibold"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-500 text-white font-bold shadow-md"
                    >
                      Save Configuration
                    </button>
                  </div>
                </form>
              )}

            </div>
          </div>
        </div>
      )}

    </div>
  )
}
