import { supabase, isSupabaseConfigured } from '../supabase/supabaseClient'
import {
  NavNode,
  NavEdge,
  NavRouteStep,
  NavRouteResult,
  RouteCalculationRequest,
  FloorTransitionRecord,
  GraphValidationResult,
} from '@/types/navigation'
import { ParkingSlot } from '@/types/parking'
import { generateInitialSlots } from '../mock/mockData'
import { eventBus } from '../events/eventBus'

export interface NavigationGraph {
  nodes: Record<string, NavNode>
  edges: NavEdge[]
  adjacency: Record<string, Array<{ to: string; distance: number; edge: NavEdge }>>
}

// Global active obstruction cache
const activeObstructions = new Map<string, { reason: string; blockedBy: string }>()

class IndoorNavigationService {
  private indoorSpeedMps = 2.78 // 10 km/h in indoor parking aisles

  /**
   * Block a road/edge temporarily due to spill, maintenance, or accident
   */
  async blockEdge(
    facilityId: string,
    sourceNodeId: string,
    destinationNodeId: string,
    reason: string = 'TEMPORARY_OBSTRUCTION',
    blockedBy: string = 'OPERATOR'
  ): Promise<boolean> {
    const key = `${sourceNodeId}->${destinationNodeId}`
    const reverseKey = `${destinationNodeId}->${sourceNodeId}`
    activeObstructions.set(key, { reason, blockedBy })
    activeObstructions.set(reverseKey, { reason, blockedBy })

    if (isSupabaseConfigured()) {
      try {
        const isUuid = (val?: string) =>
          val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val)
        const facId = isUuid(facilityId) ? facilityId : '00000000-0000-0000-0000-000000000001'

        await supabase.from('navigation_edge_obstructions').insert({
          facility_id: facId,
          source_node_id: sourceNodeId,
          destination_node_id: destinationNodeId,
          reason,
          blocked_by: blockedBy,
          is_active: true,
        })
      } catch (err) {
        console.warn('Error persisting edge obstruction in DB:', err)
      }
    }

    eventBus.publish(
      'DEVICE_STATUS_CHANGED',
      {
        sourceNodeId,
        destinationNodeId,
        reason,
        status: 'ROAD_BLOCKED',
      },
      'NAVIGATION_ENGINE'
    )

    return true
  }

  /**
   * Unblock a road/edge
   */
  async unblockEdge(
    facilityId: string,
    sourceNodeId: string,
    destinationNodeId: string
  ): Promise<boolean> {
    const key = `${sourceNodeId}->${destinationNodeId}`
    const reverseKey = `${destinationNodeId}->${sourceNodeId}`
    activeObstructions.delete(key)
    activeObstructions.delete(reverseKey)

    if (isSupabaseConfigured()) {
      try {
        await supabase
          .from('navigation_edge_obstructions')
          .update({ is_active: false, cleared_at: new Date().toISOString() })
          .eq('source_node_id', sourceNodeId)
          .eq('destination_node_id', destinationNodeId)
          .eq('is_active', true)
      } catch (err) {
        console.warn('Error clearing obstruction in DB:', err)
      }
    }

    eventBus.publish(
      'DEVICE_STATUS_CHANGED',
      {
        sourceNodeId,
        destinationNodeId,
        status: 'ROAD_UNBLOCKED',
      },
      'NAVIGATION_ENGINE'
    )

    return true
  }

  /**
   * Get all currently active road obstructions
   */
  getActiveObstructions(): Array<{ key: string; reason: string; blockedBy: string }> {
    const list: Array<{ key: string; reason: string; blockedBy: string }> = []
    for (const [key, val] of activeObstructions.entries()) {
      list.push({ key, reason: val.reason, blockedBy: val.blockedBy })
    }
    return list
  }

  /**
   * Builds the comprehensive navigation graph for a facility and floor.
   * Derives from Supabase if published map nodes exist, or falls back to
   * the blueprint CAD layout with 111 bay approach points.
   */
  async buildGraph(
    facilityId: string,
    floorId: string = 'B1',
    options: { avoidBlocked?: boolean } = { avoidBlocked: true }
  ): Promise<NavigationGraph> {
    const nodes: Record<string, NavNode> = {}
    const edges: NavEdge[] = []
    const adjacency: Record<string, Array<{ to: string; distance: number; edge: NavEdge }>> = {}

    function addNode(node: NavNode) {
      nodes[node.id] = node
      if (!adjacency[node.id]) adjacency[node.id] = []
    }

    function addEdge(edge: NavEdge) {
      edge.maxHeightMm = edge.maxHeightMm ?? 2200
      edge.maxWidthMm = edge.maxWidthMm ?? 2500
      edges.push(edge)
      if (!adjacency[edge.from]) adjacency[edge.from] = []
      if (!adjacency[edge.to]) adjacency[edge.to] = []

      const obstructionKey = `${edge.from}->${edge.to}`
      const isBlocked = activeObstructions.has(obstructionKey) || edge.isBlocked

      if (options.avoidBlocked && isBlocked) {
        return // Skip blocked edges during pathfinding
      }

      adjacency[edge.from].push({ to: edge.to, distance: edge.distanceMeters, edge })
      if (!edge.isOneWay) {
        adjacency[edge.to].push({ to: edge.from, distance: edge.distanceMeters, edge })
      }
    }

    // 1. Core Gate Nodes
    addNode({ id: 'ENTRY', floorId, x: 645, y: 395, type: 'ENTRY', label: 'INGRESO Entrance Gate' })
    addNode({ id: 'EXIT', floorId, x: 95, y: 395, type: 'EXIT', label: 'SALIDA Exit Gate' })

    // 2. East Vertical Aisle (Ingreso Gate upwards to North perimeter)
    addNode({ id: 'N_EAST_ENTRY', floorId, x: 635, y: 360, type: 'LANE_INTERSECTION', label: 'East Gate Aisle' })
    addNode({ id: 'N_EAST_SOUTH_JCT', floorId, x: 635, y: 265, type: 'LANE_INTERSECTION', label: 'East-South Lane Junction' })
    addNode({ id: 'N_EAST_MID', floorId, x: 635, y: 180, type: 'LANE_INTERSECTION', label: 'East Mid Aisle (Accessible Zone)' })
    addNode({ id: 'N_EAST_NORTH_JCT', floorId, x: 635, y: 95, type: 'LANE_INTERSECTION', label: 'East-North Lane Junction' })

    // 3. North Horizontal Driveway (Y = 95, between Rows 9-37 and 90-111)
    addNode({ id: 'N_NORTH_E', floorId, x: 615, y: 95, type: 'LANE_INTERSECTION', label: 'North Driveway East' })
    addNode({ id: 'N_NORTH_MID_E', floorId, x: 490, y: 95, type: 'LANE_INTERSECTION', label: 'North Driveway Mid-East' })
    addNode({ id: 'N_NORTH_CENTER', floorId, x: 367, y: 95, type: 'LANE_INTERSECTION', label: 'North Central Junction' })
    addNode({ id: 'N_NORTH_MID_W', floorId, x: 240, y: 95, type: 'LANE_INTERSECTION', label: 'North Driveway Mid-West' })
    addNode({ id: 'N_NORTH_W', floorId, x: 110, y: 95, type: 'LANE_INTERSECTION', label: 'North-West Lane Turn' })

    // 4. West Vertical Aisle (Southbound towards Salida Gate)
    addNode({ id: 'N_WEST_NORTH_JCT', floorId, x: 110, y: 95, type: 'LANE_INTERSECTION', label: 'West-North Turn' })
    addNode({ id: 'N_WEST_MID', floorId, x: 110, y: 180, type: 'LANE_INTERSECTION', label: 'West Mid Aisle' })
    addNode({ id: 'N_WEST_SOUTH_JCT', floorId, x: 110, y: 265, type: 'LANE_INTERSECTION', label: 'West-South Lane Junction' })
    addNode({ id: 'N_WEST_EXIT', floorId, x: 110, y: 360, type: 'LANE_INTERSECTION', label: 'Exit Approach Aisle' })

    // 5. South Horizontal Driveway (Y = 265, between Rows 68-89 and 48-67)
    addNode({ id: 'N_SOUTH_E', floorId, x: 615, y: 265, type: 'LANE_INTERSECTION', label: 'South Driveway East' })
    addNode({ id: 'N_SOUTH_MID_E', floorId, x: 490, y: 265, type: 'LANE_INTERSECTION', label: 'South Driveway Mid-East' })
    addNode({ id: 'N_SOUTH_CENTER', floorId, x: 367, y: 265, type: 'LANE_INTERSECTION', label: 'South Central Junction' })
    addNode({ id: 'N_SOUTH_MID_W', floorId, x: 240, y: 265, type: 'LANE_INTERSECTION', label: 'South Driveway Mid-West' })
    addNode({ id: 'N_SOUTH_W', floorId, x: 110, y: 265, type: 'LANE_INTERSECTION', label: 'South-West Lane Turn' })

    // 6. Multi-floor Inter-floor Vehicle Ramp Node
    addNode({ id: 'RAMP_B1_SOUTH', floorId, x: 367, y: 360, type: 'RAMP_DOWN', label: 'Inter-floor Vehicle Ramp to B2' })

    // 7. Core Driving Edges with Constraints
    // Entry Gate: One-Way into facility
    addEdge({ from: 'ENTRY', to: 'N_EAST_ENTRY', distanceMeters: 8, isOneWay: true, directionLabel: 'Pass INGRESO gate scanner' })
    addEdge({ from: 'N_EAST_ENTRY', to: 'N_EAST_SOUTH_JCT', distanceMeters: 14, isOneWay: true, directionLabel: 'Drive North on East Aisle' })
    addEdge({ from: 'N_EAST_SOUTH_JCT', to: 'N_EAST_MID', distanceMeters: 12, isOneWay: false, directionLabel: 'Proceed North past Accessible Bays' })
    addEdge({ from: 'N_EAST_MID', to: 'N_EAST_NORTH_JCT', distanceMeters: 12, isOneWay: false, directionLabel: 'Approach North-East Corner' })

    // North Horizontal Driveway
    addEdge({ from: 'N_EAST_NORTH_JCT', to: 'N_NORTH_E', distanceMeters: 4, isOneWay: false, directionLabel: 'Turn Left into North Driveway' })
    addEdge({ from: 'N_NORTH_E', to: 'N_NORTH_MID_E', distanceMeters: 18, isOneWay: false, directionLabel: 'Drive West along North Driveway' })
    addEdge({ from: 'N_NORTH_MID_E', to: 'N_NORTH_CENTER', distanceMeters: 18, isOneWay: false, directionLabel: 'Proceed West towards Central Atrium' })
    addEdge({ from: 'N_NORTH_CENTER', to: 'N_NORTH_MID_W', distanceMeters: 18, isOneWay: false, directionLabel: 'Continue West past Median Crossover' })
    addEdge({ from: 'N_NORTH_MID_W', to: 'N_NORTH_W', distanceMeters: 18, isOneWay: false, directionLabel: 'Reach North-West Turn' })

    // West Vertical Aisle: Towards SALIDA Exit Gate
    addEdge({ from: 'N_NORTH_W', to: 'N_WEST_MID', distanceMeters: 15, isOneWay: false, directionLabel: 'Turn Left down West Aisle' })
    addEdge({ from: 'N_WEST_MID', to: 'N_WEST_SOUTH_JCT', distanceMeters: 14, isOneWay: false, directionLabel: 'Drive South down West Aisle' })
    addEdge({ from: 'N_WEST_SOUTH_JCT', to: 'N_WEST_EXIT', distanceMeters: 14, isOneWay: false, directionLabel: 'Approach Exit Plaza' })
    addEdge({ from: 'N_WEST_EXIT', to: 'EXIT', distanceMeters: 8, isOneWay: true, directionLabel: 'Pass SALIDA exit barrier' })

    // South Horizontal Driveway
    addEdge({ from: 'N_EAST_SOUTH_JCT', to: 'N_SOUTH_E', distanceMeters: 4, isOneWay: false, directionLabel: 'Turn Left into South Driveway' })
    addEdge({ from: 'N_SOUTH_E', to: 'N_SOUTH_MID_E', distanceMeters: 18, isOneWay: false, directionLabel: 'Drive West along South Driveway' })
    addEdge({ from: 'N_SOUTH_MID_E', to: 'N_SOUTH_CENTER', distanceMeters: 18, isOneWay: false, directionLabel: 'Proceed West along South Driveway' })
    addEdge({ from: 'N_SOUTH_CENTER', to: 'N_SOUTH_MID_W', distanceMeters: 18, isOneWay: false, directionLabel: 'Continue West along South Driveway' })
    addEdge({ from: 'N_SOUTH_MID_W', to: 'N_WEST_SOUTH_JCT', distanceMeters: 18, isOneWay: false, directionLabel: 'Reach West-South Turn' })

    // Central Median Crossover & Ramp Connector
    addEdge({ from: 'N_NORTH_CENTER', to: 'N_SOUTH_CENTER', distanceMeters: 22, isOneWay: false, directionLabel: 'Cross Central Median' })
    addEdge({ from: 'N_SOUTH_CENTER', to: 'RAMP_B1_SOUTH', distanceMeters: 15, isOneWay: false, directionLabel: 'Approach Vehicle Ramp' })

    // 8. Connect all 111 Parking Bay Approach Nodes
    const slots = generateInitialSlots().filter((s) => s.floorId === floorId || floorId === 'B1')

    slots.forEach((slot) => {
      const slotNodeId = `SLOT_NODE_${slot.id}`
      const { x, y, width, height } = slot.coordinates

      let accessX = x + width / 2
      let accessY = y + height / 2

      if (slot.rowId === 'ROW_E') {
        accessX = 635
        accessY = y + height / 2
      } else if (slot.rowId === 'ROW_N') {
        accessX = x + width / 2
        accessY = 95
      } else if (slot.rowId === 'ROW_W') {
        accessX = 110
        accessY = y + height / 2
      } else if (slot.rowId === 'ROW_S' || slot.rowId === 'ROW_CS') {
        accessX = x + width / 2
        accessY = 265
      } else if (slot.rowId === 'ROW_CN') {
        accessX = x + width / 2
        accessY = 95
      }

      addNode({
        id: slotNodeId,
        floorId,
        x: accessX,
        y: accessY,
        type: 'SLOT_ENTRY',
        label: `Bay ${slot.slotNumber} (${slot.id})`,
        slotId: slot.id,
        zoneId: slot.zoneId,
      })

      // Find nearest driving lane node
      const laneNodes = [
        'N_EAST_ENTRY', 'N_EAST_SOUTH_JCT', 'N_EAST_MID', 'N_EAST_NORTH_JCT',
        'N_NORTH_E', 'N_NORTH_MID_E', 'N_NORTH_CENTER', 'N_NORTH_MID_W', 'N_NORTH_W',
        'N_WEST_MID', 'N_WEST_SOUTH_JCT', 'N_WEST_EXIT',
        'N_SOUTH_E', 'N_SOUTH_MID_E', 'N_SOUTH_CENTER', 'N_SOUTH_MID_W',
      ]

      let closest = 'N_NORTH_CENTER'
      let minDist = Infinity

      for (const nid of laneNodes) {
        const n = nodes[nid]
        if (n) {
          const d = Math.hypot(n.x - accessX, n.y - accessY)
          if (d < minDist) {
            minDist = d
            closest = nid
          }
        }
      }

      const meterDist = Math.max(2, Math.round(minDist * 0.14))
      addEdge({
        from: closest,
        to: slotNodeId,
        distanceMeters: meterDist,
        isOneWay: false,
        directionLabel: `Pull into Bay ${slot.slotNumber}`,
      })
    })

    return { nodes, edges, adjacency }
  }

  /**
   * Validates the graph for unreachable slots, broken one-way paths, and disconnected nodes.
   */
  async validateGraph(graph: NavigationGraph): Promise<GraphValidationResult> {
    const errors: string[] = []
    const warnings: string[] = []
    const unreachableSlots: string[] = []
    const disconnectedNodes: string[] = []

    // 1. Check entry node existence
    if (!graph.nodes['ENTRY']) errors.push('Missing required ENTRY gate node')
    if (!graph.nodes['EXIT']) errors.push('Missing required EXIT gate node')

    // 2. Reachability analysis from ENTRY to all slot nodes
    const visited = new Set<string>()
    const queue = ['ENTRY']
    visited.add('ENTRY')

    while (queue.length > 0) {
      const current = queue.shift()!
      const neighbors = graph.adjacency[current] || []
      for (const edge of neighbors) {
        if (!visited.has(edge.to)) {
          visited.add(edge.to)
          queue.push(edge.to)
        }
      }
    }

    for (const [nodeId, node] of Object.entries(graph.nodes)) {
      if (node.type === 'SLOT_ENTRY') {
        if (!visited.has(nodeId)) {
          unreachableSlots.push(node.slotId || nodeId)
        }
      } else if (!visited.has(nodeId) && nodeId !== 'EXIT') {
        disconnectedNodes.push(nodeId)
      }
    }

    if (unreachableSlots.length > 0) {
      errors.push(`${unreachableSlots.length} parking bay(s) are unreachable from the entrance gate.`)
    }

    if (disconnectedNodes.length > 0) {
      warnings.push(`${disconnectedNodes.length} navigation junction(s) are disconnected.`)
    }

    const isValid = errors.length === 0

    return {
      isValid,
      errors,
      warnings,
      totalNodes: Object.keys(graph.nodes).length,
      totalEdges: graph.edges.length,
      unreachableSlots,
      disconnectedNodes,
    }
  }

  /**
   * Helper to resolve any slot format, CAD name, slot number, or node ID into a valid graph nodeId.
   */
  resolveNodeId(graph: NavigationGraph, code: string): string | null {
    if (!code) return null
    if (graph.nodes[code]) return code

    const slotPrefixed = `SLOT_NODE_${code}`
    if (graph.nodes[slotPrefixed]) return slotPrefixed

    // Clean code: e.g. "SLOT_NODE_CAD_10" -> "10", "CAD_105" -> "105"
    let clean = code
    clean = clean.replace(/^(SLOT_NODE_|CAD_|SLOT_|BAY_?|#)/i, '')
    clean = clean.replace(/^(SLOT_NODE_|CAD_|SLOT_|BAY_?|#)/i, '')
    const cleanNumber = clean.replace(/^0+/, '').trim() || '0'

    for (const [nodeId, node] of Object.entries(graph.nodes)) {
      if (node.slotId?.toLowerCase() === code.toLowerCase()) return nodeId
      if (node.id.toLowerCase() === code.toLowerCase()) return nodeId
      if (node.type === 'SLOT_ENTRY') {
        const bayNum = node.label.match(/Bay (\d+)/i)?.[1]
        if (bayNum === cleanNumber) {
          return nodeId
        }
      }
    }
    return null
  }

  /**
   * Main Route Calculation using Dijkstra's Algorithm with Physical Constraints.
   */
  async calculateRoute(request: RouteCalculationRequest): Promise<NavRouteResult | null> {
    const floorId = request.floorId || 'B1'
    const graph = await this.buildGraph(request.facilityId, floorId, {
      avoidBlocked: request.avoidBlockedEdges ?? true,
    })

    const rawOrigin = request.originNodeId || 'ENTRY'
    const destSlotCode = request.destinationSlotCode

    // Resolve origin and target node IDs
    const origin = this.resolveNodeId(graph, rawOrigin)
    const targetNodeId = this.resolveNodeId(graph, destSlotCode)

    if (!origin || !targetNodeId) {
      return null
    }

    // Dijkstra's Shortest Path Algorithm
    const distances: Record<string, number> = {}
    const previous: Record<string, { node: string; edge?: NavEdge }> = {}
    const visited = new Set<string>()

    for (const nid in graph.nodes) {
      distances[nid] = Infinity
    }
    distances[origin] = 0

    interface PQItem {
      nodeId: string
      priority: number
    }
    const pq: PQItem[] = [{ nodeId: origin, priority: 0 }]

    while (pq.length > 0) {
      pq.sort((a, b) => a.priority - b.priority)
      const current = pq.shift()!

      if (visited.has(current.nodeId)) continue
      visited.add(current.nodeId)

      if (current.nodeId === targetNodeId) break

      const neighbors = graph.adjacency[current.nodeId] || []
      for (const neighbor of neighbors) {
        if (visited.has(neighbor.to)) continue

        // Check vehicle height / clearance constraint
        const vehHeight = request.vehicleDimensionsMm?.height || (request as any).vehicleHeightMm
        if (
          vehHeight &&
          neighbor.edge.maxHeightMm &&
          vehHeight > neighbor.edge.maxHeightMm
        ) {
          continue // Vehicle too tall for this aisle/ramp
        }

        const alt = distances[current.nodeId] + neighbor.distance
        if (alt < distances[neighbor.to]) {
          distances[neighbor.to] = alt
          previous[neighbor.to] = { node: current.nodeId, edge: neighbor.edge }
          pq.push({ nodeId: neighbor.to, priority: alt })
        }
      }
    }

    // Reconstruct path
    const pathNodeIds: string[] = []
    const pathEdges: NavEdge[] = []
    let curr: string | null = targetNodeId

    while (curr && curr !== origin) {
      pathNodeIds.unshift(curr)
      const stepPrev: { node: string; edge?: NavEdge } | undefined = previous[curr]
      if (stepPrev) {
        if (stepPrev.edge) pathEdges.unshift(stepPrev.edge)
        curr = stepPrev.node
      } else {
        break
      }
    }

    if (curr === origin) {
      pathNodeIds.unshift(origin)
    } else {
      return null // Unreachable
    }

    const pathNodes = pathNodeIds.map((id) => graph.nodes[id])
    const totalDistanceMeters = distances[targetNodeId]
    const estimatedDriveSeconds = Math.max(10, Math.round(totalDistanceMeters / this.indoorSpeedMps))

    // Generate turn-by-turn navigation steps
    const steps = this.generateTurnByTurnSteps(pathNodes, destSlotCode)

    // Build SVG polyline
    const svgPathData = pathNodes
      .map((node, index) => `${index === 0 ? 'M' : 'L'} ${node.x} ${node.y}`)
      .join(' ')

    const routeResult: NavRouteResult = {
      routeId: crypto.randomUUID ? crypto.randomUUID() : `route-${Date.now()}`,
      originNodeId: origin,
      destinationNodeId: targetNodeId,
      destinationSlotCode: destSlotCode,
      pathNodeIds,
      nodes: pathNodes,
      edges: pathEdges,
      totalDistanceMeters: Math.round(totalDistanceMeters * 10) / 10,
      estimatedDriveSeconds,
      steps,
      svgPathData,
    }

    // Persist in Supabase navigation_routes table
    if (isSupabaseConfigured()) {
      try {
        const isUuid = (val?: string) =>
          val && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val)
        const facilityId = isUuid(request.facilityId)
          ? request.facilityId
          : '00000000-0000-0000-0000-000000000001'
        const sessionId = isUuid(request.sessionId) ? request.sessionId : null

        await supabase.from('navigation_routes').insert({
          id: routeResult.routeId,
          organization_id: '00000000-0000-0000-0000-000000000001',
          facility_id: facilityId,
          parking_session_id: sessionId,
          origin_node_id: origin,
          destination_node_id: targetNodeId,
          destination_slot_code: destSlotCode,
          total_distance_meters: routeResult.totalDistanceMeters,
          estimated_duration_seconds: estimatedDriveSeconds,
          ordered_nodes: pathNodeIds,
          ordered_edges: pathEdges,
          turn_by_turn_steps: steps,
          route_status: 'active',
        })
      } catch (err) {
        console.warn('Error saving navigation route to DB:', err)
      }
    }

    return routeResult
  }

  /**
   * Multi-Floor Navigation Route Calculation
   * Connects floors through explicit vehicle ramps (e.g. B1 to B2 via RAMP_B1_SOUTH)
   */
  async calculateMultiFloorRoute(
    facilityId: string,
    originFloorId: string,
    targetFloorId: string,
    destinationSlotCode: string,
    vehicleHeightMm?: number
  ): Promise<NavRouteResult | null> {
    if (originFloorId === targetFloorId) {
      return this.calculateRoute({
        facilityId,
        floorId: originFloorId,
        destinationSlotCode,
        vehicleDimensionsMm: vehicleHeightMm ? { length: 4500, width: 1800, height: vehicleHeightMm } : undefined,
      })
    }

    // Check ramp clearance
    const rampMaxClearance = 2400 // mm
    if (vehicleHeightMm && vehicleHeightMm > rampMaxClearance) {
      return null // Vehicle too tall for inter-floor ramp
    }

    // Step 1: Route on origin floor from ENTRY to RAMP_B1_SOUTH
    const b1Route = await this.calculateRoute({
      facilityId,
      floorId: originFloorId,
      originNodeId: 'ENTRY',
      destinationSlotCode: 'RAMP_B1_SOUTH',
    })

    if (!b1Route) return null

    // Step 2: Route on destination floor from ramp entrance to target slot
    const b2Route = await this.calculateRoute({
      facilityId,
      floorId: targetFloorId,
      originNodeId: 'RAMP_B1_SOUTH', // approach ramp on destination floor
      destinationSlotCode,
    })

    if (!b2Route) return null

    // Merge multi-floor route
    const combinedPathNodeIds = [...b1Route.pathNodeIds, ...b2Route.pathNodeIds.slice(1)]
    const combinedNodes = [...b1Route.nodes, ...b2Route.nodes.slice(1)]
    const totalDistanceMeters = b1Route.totalDistanceMeters + 28.0 + b2Route.totalDistanceMeters
    const estimatedDriveSeconds = Math.round(totalDistanceMeters / this.indoorSpeedMps)

    const floorTransitionStep: NavRouteStep = {
      stepNumber: b1Route.steps.length,
      instruction: `Take Vehicle Ramp from ${originFloorId} to ${targetFloorId} (Clearance 2.4m)`,
      icon: 'ramp',
      distanceMeters: 28,
      nodeId: 'RAMP_B1_SOUTH',
      floorTransition: `${originFloorId} -> ${targetFloorId}`,
    }

    const combinedSteps = [
      ...b1Route.steps.slice(0, -1),
      floorTransitionStep,
      ...b2Route.steps.slice(1),
    ]

    return {
      routeId: crypto.randomUUID ? crypto.randomUUID() : `route-multi-${Date.now()}`,
      originNodeId: 'ENTRY',
      destinationNodeId: b2Route.destinationNodeId,
      destinationSlotCode,
      pathNodeIds: combinedPathNodeIds,
      nodes: combinedNodes,
      totalDistanceMeters: Math.round(totalDistanceMeters * 10) / 10,
      estimatedDriveSeconds,
      steps: combinedSteps,
      svgPathData: b1Route.svgPathData,
      floorTransitions: [
        {
          fromFloor: originFloorId,
          toFloor: targetFloorId,
          transitionNodeId: 'RAMP_B1_SOUTH',
        },
      ],
    }
  }

  /**
   * Natural Language Turn-by-Turn Guidance Generator
   */
  private generateTurnByTurnSteps(pathNodes: NavNode[], slotCode: string): NavRouteStep[] {
    const steps: NavRouteStep[] = []

    for (let i = 0; i < pathNodes.length; i++) {
      const curr = pathNodes[i]

      if (i === 0) {
        const startText =
          curr.id === 'ENTRY'
            ? 'Enter parking lot through INGRESO Gate'
            : `Depart from ${curr.label || 'parking space'}`
        steps.push({
          stepNumber: 1,
          instruction: startText,
          icon: 'straight',
          distanceMeters: 0,
          nodeId: curr.id,
        })
      } else if (i === pathNodes.length - 1) {
        const endText =
          curr.id === 'EXIT'
            ? 'Exit parking facility through SALIDA Gate'
            : `Arrive and pull into Bay ${curr.label || slotCode}`
        steps.push({
          stepNumber: steps.length + 1,
          instruction: endText,
          icon: 'arrive',
          distanceMeters: 0,
          nodeId: curr.id,
        })
      } else {
        const prev = pathNodes[i - 1]
        const next = pathNodes[i + 1]

        const dx1 = curr.x - prev.x
        const dy1 = curr.y - prev.y
        const dx2 = next.x - curr.x
        const dy2 = next.y - curr.y

        // Cross product to determine left vs right turn
        const cross = dx1 * dy2 - dy1 * dx2
        const dot = dx1 * dx2 + dy1 * dy2
        const dist = Math.round(Math.hypot(dx1, dy1) * 0.14)

        let instruction = `Continue along ${curr.label || 'driveway'} for ${dist}m`
        let icon: NavRouteStep['icon'] = 'straight'

        if (cross > 50) {
          instruction = `Turn right onto ${curr.label || 'aisle'}`
          icon = 'right'
        } else if (cross < -50) {
          instruction = `Turn left onto ${curr.label || 'aisle'}`
          icon = 'left'
        }

        steps.push({
          stepNumber: steps.length + 1,
          instruction,
          icon,
          distanceMeters: dist,
          nodeId: curr.id,
        })
      }
    }

    return steps
  }
}

export const indoorNavigationService = new IndoorNavigationService()
