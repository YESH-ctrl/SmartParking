import { VehicleCategory } from './vehicle'

export type TicketStatus =
  | 'ACTIVE_RESERVED' // Reserved at kiosk, vehicle en-route
  | 'ACTIVE_PARKED'   // Vehicle confirmed parked in slot
  | 'COMPLETED_PAID'  // Payment done, vehicle exited
  | 'CANCELLED'       // Cancelled before parking
  | 'EXPIRED'         // Reservation timed out

export interface ParkingTicket {
  id: string              // Internal ticket ID (e.g. 'tkt-001')
  ticketNumber: string    // Human readable (e.g. 'TKT-2026-9281')
  token: string           // Opaque unique access token used in QR URL (e.g. 'c4b8e219fa')
  vehicleId?: string
  vehicleCategory: VehicleCategory
  registrationNumber: string
  floorId: 'B1' | 'B2' | 'B3'
  zoneId: string
  slotId: string          // e.g. 'B1-B-45'
  entryTime: string       // ISO timestamp
  parkedTime?: string     // ISO timestamp when vehicle arrived in slot
  exitTime?: string       // ISO timestamp when vehicle left
  durationMinutes?: number
  feeAmount: number       // In local currency (e.g. ₹ or $)
  status: TicketStatus
  allocationReason: string
  qrUrl: string           // Absolute/relative path e.g. '/customer/ticket/c4b8e219fa'
  paymentStatus: 'UNPAID' | 'PAID'
  paymentMethod?: 'UPI' | 'CARD' | 'CASH' | 'FASTAG'
}

export interface TicketSummary {
  totalIssued: number
  currentlyActive: number
  completedToday: number
  totalRevenue: number
}
