export type ParkingEventType =
  | 'SLOT_ALLOCATED'
  | 'SLOT_OCCUPIED'
  | 'SLOT_RELEASED'
  | 'SLOT_MAINTENANCE'
  | 'TICKET_GENERATED'
  | 'TICKET_PAID'
  | 'INVOICE_GENERATED'
  | 'PAYMENT_COMPLETED'
  | 'REFUND_PROCESSED'
  | 'VEHICLE_ENTERED'
  | 'VEHICLE_EXITED'
  | 'DEVICE_STATUS_CHANGED'
  | 'SENSOR_EVENT'
  | 'SLOT_STATUS_CHANGED'
  | 'BLUEPRINT_RESET'
  | 'CAMERA_ALERT'
  | 'SIM_VEHICLE_SPAWNED'
  | 'SIM_VEHICLE_STEP'

export interface ParkingEvent<T = any> {
  id: string
  type: ParkingEventType
  timestamp: string
  payload: T
  source: string
}

type EventListener<T = any> = (event: ParkingEvent<T>) => void

class EventBusService {
  private listeners: Map<ParkingEventType | '*', Set<EventListener>> = new Map()
  private eventHistory: ParkingEvent[] = []

  public subscribe<T = any>(eventType: ParkingEventType | '*', listener: EventListener<T>): () => void {
    if (!this.listeners.has(eventType)) {
      this.listeners.set(eventType, new Set())
    }
    this.listeners.get(eventType)!.add(listener as EventListener)

    // Return unsubscribe function
    return () => {
      this.listeners.get(eventType)?.delete(listener as EventListener)
    }
  }

  public publish<T = any>(type: ParkingEventType, payload: T, source = 'SYSTEM'): ParkingEvent<T> {
    const event: ParkingEvent<T> = {
      id: `evt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      type,
      timestamp: new Date().toISOString(),
      payload,
      source,
    }

    // Keep last 100 events in memory
    this.eventHistory.unshift(event)
    if (this.eventHistory.length > 100) {
      this.eventHistory.pop()
    }

    // Notify specific type listeners
    const specificListeners = this.listeners.get(type)
    if (specificListeners) {
      specificListeners.forEach(listener => {
        try {
          listener(event)
        } catch (err) {
          console.error(`Error in event listener for ${type}:`, err)
        }
      })
    }

    // Notify wildcard listeners
    const wildcardListeners = this.listeners.get('*')
    if (wildcardListeners) {
      wildcardListeners.forEach(listener => {
        try {
          listener(event)
        } catch (err) {
          console.error('Error in wildcard event listener:', err)
        }
      })
    }

    return event
  }

  public getHistory(): ParkingEvent[] {
    return [...this.eventHistory]
  }

  public clearHistory(): void {
    this.eventHistory = []
  }
}

export const eventBus = new EventBusService()
