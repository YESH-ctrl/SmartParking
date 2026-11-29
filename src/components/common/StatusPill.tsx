import React from 'react'
import { ParkingSlotStatus } from '@/types/parking'
import { TicketStatus } from '@/types/ticket'
import { DeviceStatus } from '@/types/device'

interface StatusPillProps {
  status: ParkingSlotStatus | TicketStatus | DeviceStatus | string
  type?: 'slot' | 'ticket' | 'device' | 'default'
  size?: 'sm' | 'md' | 'lg'
  showDot?: boolean
  className?: string
}

export const StatusPill: React.FC<StatusPillProps> = ({
  status,
  type = 'slot',
  size = 'md',
  showDot = true,
  className = '',
}) => {
  let bg = 'bg-slate-100 text-slate-700 border-slate-200'
  let dotColor = 'bg-slate-400'
  let label = status

  if (type === 'slot' || status in { FREE: 1, RESERVED: 1, OCCUPIED: 1, RELEASING: 1, OUT_OF_SERVICE: 1 }) {
    switch (status) {
      case 'FREE':
        bg = 'bg-emerald-50 text-emerald-700 border-emerald-200 ring-1 ring-emerald-500/20'
        dotColor = 'bg-emerald-500'
        label = 'Free'
        break
      case 'RESERVED':
        bg = 'bg-amber-50 text-amber-700 border-amber-200 ring-1 ring-amber-500/20'
        dotColor = 'bg-amber-500'
        label = 'Reserved'
        break
      case 'OCCUPIED':
        bg = 'bg-rose-50 text-rose-700 border-rose-200 ring-1 ring-rose-500/20'
        dotColor = 'bg-rose-500'
        label = 'Occupied'
        break
      case 'RELEASING':
        bg = 'bg-cyan-50 text-cyan-700 border-cyan-200 ring-1 ring-cyan-500/20'
        dotColor = 'bg-cyan-500'
        label = 'Releasing'
        break
      case 'OUT_OF_SERVICE':
        bg = 'bg-slate-100 text-slate-600 border-slate-300 ring-1 ring-slate-400/20'
        dotColor = 'bg-slate-400'
        label = 'Out of Service'
        break
    }
  } else if (type === 'ticket') {
    switch (status) {
      case 'ACTIVE_RESERVED':
        bg = 'bg-amber-50 text-amber-700 border-amber-200'
        dotColor = 'bg-amber-500'
        label = 'En-Route (Reserved)'
        break
      case 'ACTIVE_PARKED':
        bg = 'bg-blue-50 text-blue-700 border-blue-200'
        dotColor = 'bg-blue-500'
        label = 'Parked'
        break
      case 'COMPLETED_PAID':
        bg = 'bg-emerald-50 text-emerald-700 border-emerald-200'
        dotColor = 'bg-emerald-500'
        label = 'Completed & Paid'
        break
      case 'CANCELLED':
        bg = 'bg-rose-50 text-rose-700 border-rose-200'
        dotColor = 'bg-rose-500'
        label = 'Cancelled'
        break
    }
  } else if (type === 'device') {
    switch (status) {
      case 'ONLINE':
        bg = 'bg-emerald-50 text-emerald-700 border-emerald-200'
        dotColor = 'bg-emerald-500'
        label = 'Online'
        break
      case 'OFFLINE':
        bg = 'bg-rose-50 text-rose-700 border-rose-200'
        dotColor = 'bg-rose-500'
        label = 'Offline'
        break
      case 'WARNING':
        bg = 'bg-amber-50 text-amber-700 border-amber-200'
        dotColor = 'bg-amber-500'
        label = 'Warning'
        break
      case 'ERROR':
        bg = 'bg-red-50 text-red-700 border-red-200'
        dotColor = 'bg-red-500'
        label = 'Fault Detected'
        break
    }
  }

  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5 gap-1.5',
    md: 'text-xs px-2.5 py-1 gap-1.5 font-medium',
    lg: 'text-sm px-3 py-1.5 gap-2 font-medium',
  }

  return (
    <span
      className={`inline-flex items-center rounded-full border shadow-sm transition-colors ${sizeClasses[size]} ${bg} ${className}`}
    >
      {showDot && (
        <span className={`h-1.5 w-1.5 rounded-full ${dotColor} ${status === 'RESERVED' || status === 'RELEASING' ? 'animate-ping-slow' : ''}`} />
      )}
      <span>{label}</span>
    </span>
  )
}
