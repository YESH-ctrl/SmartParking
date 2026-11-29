import { VehicleCategory } from './vehicle'
import { ParkingSlotType } from './parking'

export interface HourlyTrend {
  hour: string
  entries: number
  exits: number
  occupancy: number
}

export interface CategoryDistribution {
  category: VehicleCategory
  label: string
  count: number
  percentage: number
  color: string
}

export interface FloorOccupancy {
  floorId: 'B1' | 'B2' | 'B3'
  total: number
  occupied: number
  reserved: number
  free: number
  outOfService: number
  occupancyRate: number
}

export interface SlotTypeUtilization {
  type: ParkingSlotType
  label: string
  total: number
  occupied: number
  utilizationRate: number
}

export interface RecommendationInsight {
  id: string
  type: 'WARNING' | 'OPTIMIZATION' | 'SUCCESS' | 'ALERT'
  title: string
  description: string
  metric: string
  suggestedAction: string
  timestamp: string
}
