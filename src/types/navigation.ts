export type NodeType =
  | 'ENTRY'
  | 'EXIT'
  | 'LANE_INTERSECTION'
  | 'SLOT_ENTRY'
  | 'ELEVATOR'
  | 'RAMP_DOWN'
  | 'RAMP_UP'
  | 'PEDESTRIAN_DOOR'

export interface NavNode {
  id: string
  floorId: string
  x: number // SVG coordinates
  y: number // SVG coordinates
  type: NodeType
  label: string
  slotId?: string // Attached slot if type === 'SLOT_ENTRY'
  zoneId?: string
  metadata?: Record<string, any>
}

export interface NavEdge {
  id?: string
  from: string
  to: string
  distanceMeters: number
  isOneWay?: boolean
  directionLabel?: string // e.g. "Drive straight", "Turn left"
  maxHeightMm?: number
  maxWidthMm?: number
  isBlocked?: boolean
  blockedReason?: string
  vehicleRestrictions?: string[]
  floorId?: string
  speedLimitKmh?: number
}

export interface NavRouteStep {
  stepNumber: number
  instruction: string
  icon: 'straight' | 'left' | 'right' | 'arrive' | 'ramp' | 'u-turn'
  distanceMeters: number
  nodeId: string
  floorTransition?: string
}

export interface NavRouteResult {
  routeId?: string
  mapVersionId?: string
  originNodeId: string
  destinationNodeId: string
  destinationSlotCode: string
  pathNodeIds: string[]
  nodes: NavNode[]
  edges?: NavEdge[]
  totalDistanceMeters: number
  estimatedDriveSeconds: number
  estimatedWalkSeconds?: number
  steps: NavRouteStep[]
  svgPathData: string // 'M 100 200 L 150 200 ...'
  floorTransitions?: Array<{
    fromFloor: string
    toFloor: string
    transitionNodeId: string
  }>
  warnings?: string[]
}

export interface RouteCalculationRequest {
  facilityId: string
  floorId: string
  mapVersionId?: string
  originNodeId?: string // default: 'ENTRY' (INGRESO Gate)
  destinationSlotCode: string
  vehicleDimensionsMm?: {
    length: number
    width: number
    height: number
  }
  vehicleCategory?: string
  sessionId?: string
  avoidBlockedEdges?: boolean
}

export interface FloorTransitionRecord {
  id: string
  facilityId: string
  fromFloorId: string
  toFloorId: string
  fromNodeId: string
  toNodeId: string
  transitionType: 'RAMP' | 'DRIVEWAY' | 'SPIRAL_RAMP'
  distanceMeters: number
  maxHeightMm: number
  maxWidthMm: number
  isBidirectional: boolean
  isEnabled: boolean
}

export interface GraphValidationResult {
  isValid: boolean
  errors: string[]
  warnings: string[]
  totalNodes: number
  totalEdges: number
  unreachableSlots: string[]
  disconnectedNodes: string[]
}
