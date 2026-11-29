import { NavNode, NavEdge, NavRouteResult, NavRouteStep } from '@/types/navigation'
import { ParkingSlot } from '@/types/parking'

export interface GraphData {
  nodes: Record<string, NavNode>
  adjacencyList: Record<string, Array<{ to: string; distance: number; label?: string }>>
}

// Build indoor navigation graph for a specific floor (CAD Blueprint coordinate system 736 x 434)
export function buildFloorGraph(floorId: 'B1' | 'B2' | 'B3', slots: ParkingSlot[]): GraphData {
  const nodes: Record<string, NavNode> = {}
  const adjacencyList: Record<string, Array<{ to: string; distance: number; label?: string }>> = {}

  function addNode(node: NavNode) {
    nodes[node.id] = node
    if (!adjacencyList[node.id]) {
      adjacencyList[node.id] = []
    }
  }

  function addEdge(from: string, to: string, distance: number, bidirectional = true, label?: string) {
    if (!adjacencyList[from]) adjacencyList[from] = []
    if (!adjacencyList[to]) adjacencyList[to] = []

    adjacencyList[from].push({ to, distance, label })
    if (bidirectional) {
      adjacencyList[to].push({ to: from, distance, label })
    }
  }

  // 1. Core Gate Nodes
  addNode({ id: 'ENTRY', floorId, x: 645, y: 395, type: 'ENTRY', label: 'INGRESO Entrance Gate' })
  addNode({ id: 'EXIT', floorId, x: 95, y: 395, type: 'EXIT', label: 'SALIDA Exit Gate' })

  // 2. East Vertical Lane (Circulation from Ingreso Gate upwards)
  addNode({ id: 'N_EAST_ENTRY', floorId, x: 635, y: 360, type: 'LANE_INTERSECTION', label: 'East Gate Aisle' })
  addNode({ id: 'N_EAST_SOUTH_JCT', floorId, x: 635, y: 265, type: 'LANE_INTERSECTION', label: 'East-South Lane Junction' })
  addNode({ id: 'N_EAST_MID', floorId, x: 635, y: 180, type: 'LANE_INTERSECTION', label: 'East Mid Aisle (Accessible Zone)' })
  addNode({ id: 'N_EAST_NORTH_JCT', floorId, x: 635, y: 95, type: 'LANE_INTERSECTION', label: 'East-North Lane Junction' })

  // 3. North Horizontal Lane (Y = 95, between North Row 9-37 and Center North Row 90-111)
  addNode({ id: 'N_NORTH_E', floorId, x: 615, y: 95, type: 'LANE_INTERSECTION', label: 'North Lane East' })
  addNode({ id: 'N_NORTH_MID_E', floorId, x: 490, y: 95, type: 'LANE_INTERSECTION', label: 'North Lane Mid-East' })
  addNode({ id: 'N_NORTH_CENTER', floorId, x: 367, y: 95, type: 'LANE_INTERSECTION', label: 'North Central Junction' })
  addNode({ id: 'N_NORTH_MID_W', floorId, x: 240, y: 95, type: 'LANE_INTERSECTION', label: 'North Lane Mid-West' })
  addNode({ id: 'N_NORTH_W', floorId, x: 110, y: 95, type: 'LANE_INTERSECTION', label: 'North-West Lane Turn' })

  // 4. West Vertical Lane (Circulation downwards towards Salida Gate)
  addNode({ id: 'N_WEST_NORTH_JCT', floorId, x: 110, y: 95, type: 'LANE_INTERSECTION', label: 'West-North Turn' })
  addNode({ id: 'N_WEST_MID', floorId, x: 110, y: 180, type: 'LANE_INTERSECTION', label: 'West Mid Aisle' })
  addNode({ id: 'N_WEST_SOUTH_JCT', floorId, x: 110, y: 265, type: 'LANE_INTERSECTION', label: 'West-South Lane Junction' })
  addNode({ id: 'N_WEST_EXIT', floorId, x: 110, y: 360, type: 'LANE_INTERSECTION', label: 'Exit Approach Aisle' })

  // 5. South Horizontal Lane (Y = 265, between Center South Row 68-89 and South Row 48-67)
  addNode({ id: 'N_SOUTH_E', floorId, x: 615, y: 265, type: 'LANE_INTERSECTION', label: 'South Lane East' })
  addNode({ id: 'N_SOUTH_MID_E', floorId, x: 490, y: 265, type: 'LANE_INTERSECTION', label: 'South Lane Mid-East' })
  addNode({ id: 'N_SOUTH_CENTER', floorId, x: 367, y: 265, type: 'LANE_INTERSECTION', label: 'South Central Junction' })
  addNode({ id: 'N_SOUTH_MID_W', floorId, x: 240, y: 265, type: 'LANE_INTERSECTION', label: 'South Lane Mid-West' })
  addNode({ id: 'N_SOUTH_W', floorId, x: 110, y: 265, type: 'LANE_INTERSECTION', label: 'South-West Lane Turn' })

  // 6. Central Crossover (Median Gap at X = 367)
  addNode({ id: 'LIFT_CENTER', floorId, x: 367, y: 178, type: 'ELEVATOR', label: 'Central Mall Atrium Elevator' })

  // 7. Connect Network Edges
  // Entry path (one-way into lot)
  addEdge('ENTRY', 'N_EAST_ENTRY', 8, false, 'Enter through INGRESO Gate')
  addEdge('N_EAST_ENTRY', 'N_EAST_SOUTH_JCT', 14, false, 'Drive North on East Aisle')
  addEdge('N_EAST_SOUTH_JCT', 'N_EAST_MID', 12, true, 'Continue North along East Wall')
  addEdge('N_EAST_MID', 'N_EAST_NORTH_JCT', 12, true, 'Reach North-East Junction')

  // North Lane spine
  addEdge('N_EAST_NORTH_JCT', 'N_NORTH_E', 4, true, 'Turn Left onto North Driveway')
  addEdge('N_NORTH_E', 'N_NORTH_MID_E', 18, true, 'Drive West down North Driveway')
  addEdge('N_NORTH_MID_E', 'N_NORTH_CENTER', 18, true, 'Continue West towards Atrium')
  addEdge('N_NORTH_CENTER', 'N_NORTH_MID_W', 18, true, 'Continue West past Atrium')
  addEdge('N_NORTH_MID_W', 'N_NORTH_W', 18, true, 'Approach North-West Corner')

  // West Lane spine (southbound towards exit)
  addEdge('N_NORTH_W', 'N_WEST_MID', 15, true, 'Turn Left down West Aisle')
  addEdge('N_WEST_MID', 'N_WEST_SOUTH_JCT', 14, true, 'Drive South down West Aisle')
  addEdge('N_WEST_SOUTH_JCT', 'N_WEST_EXIT', 14, true, 'Approach Exit Plaza')
  addEdge('N_WEST_EXIT', 'EXIT', 8, false, 'Exit through SALIDA Gate')

  // South Lane spine
  addEdge('N_EAST_SOUTH_JCT', 'N_SOUTH_E', 4, true, 'Turn Left onto South Driveway')
  addEdge('N_SOUTH_E', 'N_SOUTH_MID_E', 18, true, 'Drive West down South Driveway')
  addEdge('N_SOUTH_MID_E', 'N_SOUTH_CENTER', 18, true, 'Pass South Atrium Crossover')
  addEdge('N_SOUTH_CENTER', 'N_SOUTH_MID_W', 18, true, 'Continue West down South Driveway')
  addEdge('N_SOUTH_MID_W', 'N_WEST_SOUTH_JCT', 18, true, 'Reach West-South Junction')

  // Central Crossover (Bidirectional)
  addEdge('N_NORTH_CENTER', 'LIFT_CENTER', 11, true, 'Walk to Central Elevator')
  addEdge('LIFT_CENTER', 'N_SOUTH_CENTER', 11, true, 'Walk to South Mall Entrance')
  addEdge('N_NORTH_CENTER', 'N_SOUTH_CENTER', 22, true, 'Crossover Central Median')

  // 8. Dynamically connect each of the 111 slots on this floor to its closest driving lane!
  const floorSlots = slots.filter(s => s.floorId === floorId)

  floorSlots.forEach(slot => {
    const slotNodeId = `SLOT_NODE_${slot.id}`
    const { x, y, width, height } = slot.coordinates
    let accessX = x + width / 2
    let accessY = y + height / 2

    // Determine access point on the adjacent driving aisle
    if (slot.rowId === 'ROW_E') {
      accessX = 635
      accessY = y + height / 2
    } else if (slot.rowId === 'ROW_N') {
      accessX = x + width / 2
      accessY = 95
    } else if (slot.rowId === 'ROW_W') {
      accessX = 110
      accessY = y + height / 2
    } else if (slot.rowId === 'ROW_S') {
      accessX = x + width / 2
      accessY = 265
    } else if (slot.rowId === 'ROW_CS') {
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
      zoneId: slot.zoneId
    })

    // Find nearest main lane node to connect
    const laneNodes = [
      'N_EAST_ENTRY', 'N_EAST_SOUTH_JCT', 'N_EAST_MID', 'N_EAST_NORTH_JCT',
      'N_NORTH_E', 'N_NORTH_MID_E', 'N_NORTH_CENTER', 'N_NORTH_MID_W', 'N_NORTH_W',
      'N_WEST_MID', 'N_WEST_SOUTH_JCT', 'N_WEST_EXIT',
      'N_SOUTH_E', 'N_SOUTH_MID_E', 'N_SOUTH_CENTER', 'N_SOUTH_MID_W'
    ]

    let closestNodeId = 'N_NORTH_CENTER'
    let minDistance = Infinity

    laneNodes.forEach(nodeId => {
      const n = nodes[nodeId]
      if (n) {
        const d = Math.hypot(n.x - accessX, n.y - accessY)
        if (d < minDistance) {
          minDistance = d
          closestNodeId = nodeId
        }
      }
    })

    const meterDist = Math.max(2, Math.round(minDistance * 0.14))
    addEdge(closestNodeId, slotNodeId, meterDist, true, `Pull into Bay ${slot.slotNumber}`)
  })

  return { nodes, adjacencyList }
}
