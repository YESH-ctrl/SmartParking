export type DeviceType =
  | 'ENTRY_CAMERA'
  | 'EXIT_CAMERA'
  | 'IR_SENSOR'
  | 'ULTRASONIC_SENSOR'
  | 'ESP32_CONTROLLER'
  | 'RPI_GATEWAY'
  | 'TICKET_PRINTER'
  | 'BOOM_BARRIER'

export type DeviceStatus = 'ONLINE' | 'OFFLINE' | 'WARNING' | 'ERROR'

export interface ParkingDevice {
  id: string
  name: string
  type: DeviceType
  floorId: 'B1' | 'B2' | 'B3' | 'ENTRY_GATE' | 'EXIT_GATE'
  locationName: string
  status: DeviceStatus
  lastHeartbeat: string // ISO timestamp
  firmwareVersion: string
  ipAddress: string
  errorDetails?: string
  metrics: {
    uptimePercentage: number
    latencyMs: number
    eventCountToday: number
  }
}
