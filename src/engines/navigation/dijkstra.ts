import { GraphData } from './graph'
import { NavRouteResult, NavRouteStep, NavNode } from '@/types/navigation'

interface PriorityQueueItem {
  nodeId: string
  priority: number
}

// Dijkstra shortest path algorithm implementation
export function findShortestRoute(
  graph: GraphData,
  startNodeId: string,
  targetSlotId: string
): NavRouteResult | null {
  const actualStartNodeId = graph.nodes[startNodeId] ? startNodeId : `SLOT_NODE_${startNodeId}`
  const actualTargetNodeId = graph.nodes[targetSlotId] ? targetSlotId : `SLOT_NODE_${targetSlotId}`

  if (!graph.nodes[actualStartNodeId] || !graph.nodes[actualTargetNodeId]) {
    return null
  }

  const distances: Record<string, number> = {}
  const previous: Record<string, string | null> = {}
  const edgeLabels: Record<string, string> = {}
  const visited = new Set<string>()

  // Initialize
  for (const nodeId in graph.nodes) {
    distances[nodeId] = Infinity
    previous[nodeId] = null
  }
  distances[actualStartNodeId] = 0

  const pq: PriorityQueueItem[] = [{ nodeId: actualStartNodeId, priority: 0 }]

  while (pq.length > 0) {
    // Sort by priority (min-heap simulation)
    pq.sort((a, b) => a.priority - b.priority)
    const current = pq.shift()!

    if (visited.has(current.nodeId)) continue
    visited.add(current.nodeId)

    if (current.nodeId === actualTargetNodeId) break

    const neighbors = graph.adjacencyList[current.nodeId] || []
    for (const neighbor of neighbors) {
      if (visited.has(neighbor.to)) continue

      const alt = distances[current.nodeId] + neighbor.distance
      if (alt < distances[neighbor.to]) {
        distances[neighbor.to] = alt
        previous[neighbor.to] = current.nodeId
        if (neighbor.label) {
          edgeLabels[`${current.nodeId}->${neighbor.to}`] = neighbor.label
        }
        pq.push({ nodeId: neighbor.to, priority: alt })
      }
    }
  }

  // Reconstruct path
  const pathNodeIds: string[] = []
  let curr: string | null = actualTargetNodeId

  while (curr !== null) {
    pathNodeIds.unshift(curr)
    curr = previous[curr]
  }

  if (pathNodeIds.length === 0 || pathNodeIds[0] !== actualStartNodeId) {
    return null
  }

  const pathNodes = pathNodeIds.map(id => graph.nodes[id])
  const totalDistanceMeters = distances[actualTargetNodeId]

  // Construct SVG path string (e.g. "M 60 310 L 100 310 L 100 215 ...")
  const svgPathData = pathNodes
    .map((node, index) => `${index === 0 ? 'M' : 'L'} ${node.x} ${node.y}`)
    .join(' ')

  // Generate turn-by-turn navigation steps
  const steps: NavRouteStep[] = []

  for (let i = 0; i < pathNodes.length; i++) {
    const currentNode = pathNodes[i]
    if (i === 0) {
      steps.push({
        stepNumber: 1,
        instruction: 'Enter parking lot through Entrance Gate',
        icon: 'straight',
        distanceMeters: 0,
        nodeId: currentNode.id,
      })
    } else if (i === pathNodes.length - 1) {
      steps.push({
        stepNumber: steps.length + 1,
        instruction: `Arrive at assigned parking space ${targetSlotId}`,
        icon: 'arrive',
        distanceMeters: Math.round(distances[currentNode.id] - distances[pathNodes[i - 1].id]),
        nodeId: currentNode.id,
      })
    } else {
      const prevNode = pathNodes[i - 1]
      const nextNode = pathNodes[i + 1]

      const dx1 = currentNode.x - prevNode.x
      const dy1 = currentNode.y - prevNode.y
      const dx2 = nextNode.x - currentNode.x
      const dy2 = nextNode.y - currentNode.y

      // Calculate turn angle
      const crossProduct = dx1 * dy2 - dy1 * dx2
      const stepDist = Math.round(distances[currentNode.id] - distances[prevNode.id])

      let icon: 'straight' | 'left' | 'right' = 'straight'
      let turnDesc = 'Continue straight'

      if (crossProduct > 50) {
        icon = 'right'
        turnDesc = `Turn Right toward ${currentNode.label}`
      } else if (crossProduct < -50) {
        icon = 'left'
        turnDesc = `Turn Left toward ${currentNode.label}`
      } else {
        turnDesc = `Drive straight past ${currentNode.label}`
      }

      steps.push({
        stepNumber: steps.length + 1,
        instruction: `${turnDesc} (${stepDist}m)`,
        icon,
        distanceMeters: stepDist,
        nodeId: currentNode.id,
      })
    }
  }

  // Driving speed ~ 10 km/h = 2.7 m/s; Walking speed ~ 4 km/h = 1.1 m/s
  const estimatedDriveSeconds = Math.max(15, Math.round(totalDistanceMeters / 2.5))
  const estimatedWalkSeconds = Math.max(20, Math.round(totalDistanceMeters / 1.1))

  return {
    originNodeId: actualStartNodeId,
    destinationNodeId: actualTargetNodeId,
    destinationSlotCode: targetSlotId,
    pathNodeIds,
    nodes: pathNodes,
    totalDistanceMeters,
    estimatedDriveSeconds,
    estimatedWalkSeconds,
    steps,
    svgPathData,
  }
}
