import { eventBus, ParkingEvent, ParkingEventType } from '../events/eventBus'

export interface WebSocketConfig {
  url?: string
  mallId: string
  enabled: boolean
  reconnectIntervalMs: number
  maxReconnectAttempts: number
}

export type ConnectionState = 'CONNECTED' | 'CONNECTING' | 'DISCONNECTED' | 'RECONNECTING'

export class ParkingWebSocketClient {
  private socket: WebSocket | null = null
  private state: ConnectionState = 'DISCONNECTED'
  private reconnectAttempts = 0
  private config: WebSocketConfig
  private stateChangeListeners: Set<(state: ConnectionState) => void> = new Set()

  constructor(config: Partial<WebSocketConfig> = {}) {
    this.config = {
      url: 'ws://localhost:8000/ws/parking',
      mallId: 'xyz-mall-main',
      enabled: false, // Default to mock event bus mode in prototype
      reconnectIntervalMs: 3000,
      maxReconnectAttempts: 10,
      ...config,
    }

    // In prototype mock mode, we bridge eventBus to our state
    if (!this.config.enabled) {
      this.state = 'CONNECTED' // Simulated real-time connected state
    }
  }

  public onStateChange(listener: (state: ConnectionState) => void): () => void {
    this.stateChangeListeners.add(listener)
    listener(this.state)
    return () => this.stateChangeListeners.delete(listener)
  }

  private setState(newState: ConnectionState) {
    this.state = newState
    this.stateChangeListeners.forEach(listener => listener(this.state))
  }

  public getState(): ConnectionState {
    return this.state
  }

  public connect(): void {
    if (!this.config.enabled) {
      this.setState('CONNECTED')
      return
    }

    try {
      this.setState('CONNECTING')
      const targetUrl = `${this.config.url}/${this.config.mallId}`
      this.socket = new WebSocket(targetUrl)

      this.socket.onopen = () => {
        this.setState('CONNECTED')
        this.reconnectAttempts = 0
        console.log(`[WebSocket] Connected to ${targetUrl}`)
      }

      this.socket.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data) as ParkingEvent
          if (parsed.type) {
            // Forward received WebSocket message to internal event bus
            eventBus.publish(parsed.type, parsed.payload, 'WEBSOCKET')
          }
        } catch (err) {
          console.error('[WebSocket] Message parse error:', err)
        }
      }

      this.socket.onclose = () => {
        this.setState('DISCONNECTED')
        this.attemptReconnect()
      }

      this.socket.onerror = (err) => {
        console.warn('[WebSocket] Connection error:', err)
        this.socket?.close()
      }
    } catch (e) {
      console.warn('[WebSocket] Failed to initialize socket, falling back to local bus:', e)
      this.setState('DISCONNECTED')
      this.attemptReconnect()
    }
  }

  private attemptReconnect(): void {
    if (!this.config.enabled) return
    if (this.reconnectAttempts >= this.config.maxReconnectAttempts) {
      console.error('[WebSocket] Maximum reconnect attempts reached.')
      return
    }

    this.reconnectAttempts++
    this.setState('RECONNECTING')
    const delay = Math.min(30000, this.config.reconnectIntervalMs * Math.pow(1.5, this.reconnectAttempts - 1))

    setTimeout(() => {
      this.connect()
    }, delay)
  }

  public send(type: ParkingEventType, payload: any): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify({ type, payload, timestamp: new Date().toISOString() }))
    } else {
      // In prototype mock mode, publish directly to local event bus!
      eventBus.publish(type, payload, 'CLIENT_UI')
    }
  }

  public disconnect(): void {
    if (this.socket) {
      this.socket.close()
      this.socket = null
    }
    this.setState('DISCONNECTED')
  }
}

export const parkingWebSocket = new ParkingWebSocketClient()
