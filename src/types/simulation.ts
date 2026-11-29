import { VehicleCategory, VehicleDimensions } from './vehicle'
import { NavRouteResult } from './navigation'

export type SimVehicleStatus =
  | 'AT_ENTRY'
  | 'MOVING_TO_SLOT'
  | 'PARKED'
  | 'MOVING_TO_EXIT'
  | 'EXITED'

export interface SimulatedVehicle {
  id: string
  registrationNumber: string
  category: VehicleCategory
  dimensions: VehicleDimensions
  color: string
  status: SimVehicleStatus
  allocatedSlotId: string
  assignedSlotNumber: string
  ticketId?: string
  sessionId?: string
  route: NavRouteResult | null
  routeProgress: number // 0.0 to 1.0
  currentPos: { x: number; y: number; angle: number }
  speed: number // multiplier e.g. 1.0
  isPaused: boolean
  mismatchSimulated?: boolean
  createdAt: string
}

