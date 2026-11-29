import { NavNode } from '@/types/navigation'

export interface InterpolatedPoint {
  x: number
  y: number
  angle: number // degrees (0 = pointing right, 90 = down, 180 = left, 270 = up)
}

export function interpolatePathPosition(
  nodes: NavNode[],
  progress: number
): InterpolatedPoint {
  if (!nodes || nodes.length === 0) {
    return { x: 0, y: 0, angle: 0 }
  }

  if (nodes.length === 1) {
    return { x: nodes[0].x, y: nodes[0].y, angle: 0 }
  }

  const clampedProgress = Math.max(0, Math.min(1, progress))

  // Calculate segment lengths
  const segmentLengths: number[] = []
  let totalLength = 0

  for (let i = 0; i < nodes.length - 1; i++) {
    const dx = nodes[i + 1].x - nodes[i].x
    const dy = nodes[i + 1].y - nodes[i].y
    const len = Math.sqrt(dx * dx + dy * dy)
    segmentLengths.push(len)
    totalLength += len
  }

  if (totalLength === 0) {
    return { x: nodes[0].x, y: nodes[0].y, angle: 0 }
  }

  const targetDist = clampedProgress * totalLength
  let accumulatedDist = 0

  for (let i = 0; i < segmentLengths.length; i++) {
    const segLen = segmentLengths[i]
    if (accumulatedDist + segLen >= targetDist || i === segmentLengths.length - 1) {
      const segProgress = segLen > 0 ? (targetDist - accumulatedDist) / segLen : 0
      const n1 = nodes[i]
      const n2 = nodes[i + 1]

      const x = n1.x + (n2.x - n1.x) * segProgress
      const y = n1.y + (n2.y - n1.y) * segProgress

      const dx = n2.x - n1.x
      const dy = n2.y - n1.y
      const rad = Math.atan2(dy, dx)
      const angle = (rad * 180) / Math.PI

      return { x, y, angle }
    }
    accumulatedDist += segLen
  }

  const last = nodes[nodes.length - 1]
  const prev = nodes[nodes.length - 2]
  const angle = (Math.atan2(last.y - prev.y, last.x - prev.x) * 180) / Math.PI
  return { x: last.x, y: last.y, angle }
}

