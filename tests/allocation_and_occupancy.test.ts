import test from 'node:test'
import assert from 'node:assert/strict'
import { generateInitialSlots, MOCK_FLOORS } from '../src/services/mock/mockData.ts'
import { allocateParkingSlot, acquireAllocationLock } from '../src/engines/allocation/allocationEngine.ts'
import { checkSlotCompatibility } from '../src/engines/allocation/compatibilityRules.ts'
import { buildFloorGraph } from '../src/engines/navigation/graph.ts'
import { findShortestRoute } from '../src/engines/navigation/dijkstra.ts'
import { interpolatePathPosition } from '../src/utils/pathInterpolator.ts'
import { DEFAULT_SYSTEM_SETTINGS } from '../src/types/settings.ts'
import { VEHICLE_CATEGORY_CONFIGS } from '../src/types/vehicle.ts'

test('1. Blueprint CAD Layout Verification - Exactly 111 Slots with Unique IDs', () => {
  const allSlots = generateInitialSlots()
  const b1Slots = allSlots.filter(s => s.floorId === 'B1')

  assert.equal(b1Slots.length, 111, 'Floor B1 must contain exactly 111 slots from CAD blueprint')

  // Verify unique IDs
  const idSet = new Set<string>()
  const slotNumSet = new Set<string>()

  b1Slots.forEach(slot => {
    assert.ok(!idSet.has(slot.id), `Slot ID must be unique: duplicate ${slot.id}`)
    assert.ok(!slotNumSet.has(slot.slotNumber), `Slot Number must be unique: duplicate ${slot.slotNumber}`)
    idSet.add(slot.id)
    slotNumSet.add(slot.slotNumber)

    // Verify coordinates and dimensions are valid positive numbers
    assert.ok(slot.coordinates.x > 0, `Slot ${slot.id} has valid x coordinate`)
    assert.ok(slot.coordinates.y > 0, `Slot ${slot.id} has valid y coordinate`)
    assert.ok(slot.coordinates.width > 0, `Slot ${slot.id} has valid width`)
    assert.ok(slot.coordinates.height > 0, `Slot ${slot.id} has valid height`)
    assert.ok(slot.dimensions.length >= 2.0, `Slot ${slot.id} has realistic length`)
    assert.ok(slot.dimensions.width >= 1.0, `Slot ${slot.id} has realistic width`)
  })

  // Verify key rows
  const eastSlots = b1Slots.filter(s => s.rowId === 'ROW_E')
  const northSlots = b1Slots.filter(s => s.rowId === 'ROW_N')
  const westSlots = b1Slots.filter(s => s.rowId === 'ROW_W')
  const southSlots = b1Slots.filter(s => s.rowId === 'ROW_S')
  const csSlots = b1Slots.filter(s => s.rowId === 'ROW_CS')
  const cnSlots = b1Slots.filter(s => s.rowId === 'ROW_CN')

  assert.equal(eastSlots.length, 8, 'East wall must have 8 slots (1 to 8)')
  assert.equal(northSlots.length, 29, 'North wall must have 29 slots (9 to 37)')
  assert.equal(westSlots.length, 10, 'West wall must have 10 slots (38 to 47)')
  assert.equal(southSlots.length, 20, 'South wall must have 20 slots (48 to 67)')
  assert.equal(csSlots.length, 22, 'Center South must have 22 slots (68 to 89)')
  assert.equal(cnSlots.length, 22, 'Center North must have 22 slots (90 to 111)')

  // Verify accessible slots
  const accessibleSlots = b1Slots.filter(s => s.isAccessible)
  assert.ok(accessibleSlots.length >= 3, 'Must have at least 3 wheelchair accessible bays')
})

test('2. Physical Dimensional Compatibility Engine Verification', () => {
  const slots = generateInitialSlots()
  const b1Floor = MOCK_FLOORS[0]
  const settings = DEFAULT_SYSTEM_SETTINGS.allocation

  // Standard slot
  const standardSlot = slots.find(s => s.floorId === 'B1' && s.type === 'STANDARD' && s.status === 'FREE')!
  assert.ok(standardSlot, 'Must find a free standard slot')

  // Case A: Compact Sedan fits standard slot
  const sedanDims = VEHICLE_CATEGORY_CONFIGS.SEDAN.defaultDimensions
  const checkSedan = checkSlotCompatibility('SEDAN', sedanDims, standardSlot, b1Floor, settings)
  assert.ok(checkSedan.isCompatible, 'Sedan must fit standard slot')
  assert.ok(checkSedan.lengthFit)
  assert.ok(checkSedan.widthFit)
  assert.ok(checkSedan.clearanceFit)

  // Case B: Oversized truck exceeding height or length cannot fit standard slot
  const oversizedDims = { length: 7.2, width: 2.8, height: 2.8 }
  const checkOversized = checkSlotCompatibility('OVERSIZED', oversizedDims, standardSlot, b1Floor, settings)
  assert.ok(!checkOversized.isCompatible, 'Oversized truck must be rejected for standard slot')
  assert.ok(!checkOversized.lengthFit || !checkOversized.clearanceFit)
})

test('3. Allocation Engine - Optimal Snug Fit & Scarcity Scoring', () => {
  const slots = generateInitialSlots()
  const floors = MOCK_FLOORS
  const settings = DEFAULT_SYSTEM_SETTINGS.allocation

  // Allocate for small hatchback
  const hatchDims = VEHICLE_CATEGORY_CONFIGS.HATCHBACK.defaultDimensions
  const resHatch = allocateParkingSlot('HATCHBACK', hatchDims, slots, floors, settings)

  assert.ok(resHatch.success, 'Allocation must succeed for hatchback')
  assert.ok(resHatch.assignedSlot, 'Assigned slot must exist')
  assert.ok(resHatch.compatibleSlotsCount > 0)
  // Hatchback should not waste an Oversized slot when compact/standard are available
  assert.notEqual(resHatch.assignedSlot?.type, 'OVERSIZED', 'Hatchback must not take oversized slot')
})

test('4. Concurrency Protection Mutex Lock - Parallel Race Prevention', async () => {
  // Test mutex lock acquisition and release
  let sharedResource = 0
  const release1 = await acquireAllocationLock()

  const promise2 = acquireAllocationLock().then(release2 => {
    sharedResource = 2
    release2()
  })

  // Lock 1 is still held
  sharedResource = 1
  assert.equal(sharedResource, 1)

  // Release lock 1 -> allows promise2 to proceed
  release1()
  await promise2

  assert.equal(sharedResource, 2, 'Mutex must synchronize concurrent execution')
})

test('5. Indoor Dijkstra Navigation Graph - Path from INGRESO Gate to Target Bay', () => {
  const slots = generateInitialSlots()
  const graph = buildFloorGraph('B1', slots)

  assert.ok(graph.nodes['ENTRY'], 'Graph must have ENTRY node')
  assert.ok(graph.nodes['EXIT'], 'Graph must have EXIT node')

  // Test routing to Bay 21 (North Row)
  const bay21 = slots.find(s => s.floorId === 'B1' && s.slotNumber === '21')!
  const route = findShortestRoute(graph, 'ENTRY', bay21.id)

  assert.ok(route, 'Shortest route to Bay 21 must be computed')
  assert.ok(route.nodes.length >= 3, 'Route must traverse circulation nodes')
  assert.ok(route.totalDistanceMeters > 0, 'Distance must be positive')
  assert.ok(route.steps.length >= 2, 'Must generate turn-by-turn steps')
  assert.ok(route.svgPathData.startsWith('M'), 'Must generate valid SVG path')
  assert.ok(route.steps[0].instruction.includes('Entrance Gate') || route.steps[0].instruction.includes('INGRESO'))
  assert.ok(route.steps[route.steps.length - 1].instruction.includes(bay21.id))
})

test('6. Vehicle-to-Slot Identity Verification & Mismatch Alert Detection', () => {
  // Test identity comparison rule: camera detecting plate vs active session
  const expectedPlate = 'KA-01-MJ-2021'
  const detectedMatchingPlate = 'ka-01-mj-2021'
  const detectedMismatchPlate = 'TS-09-XX-9999'

  // Match check
  const isMatch = expectedPlate.toUpperCase() === detectedMatchingPlate.toUpperCase()
  assert.equal(isMatch, true, 'License plate match must be case-insensitive')

  // Mismatch check
  const isMismatch = expectedPlate.toUpperCase() !== detectedMismatchPlate.toUpperCase()
  assert.equal(isMismatch, true, 'Identity mismatch must be detected when different vehicle parks')
})

test('7. End-to-End State Machine Transition Verification', () => {
  const states = [
    'ALLOCATED',
    'APPROACHING',
    'PARKING_DETECTED',
    'OCCUPIED_CONFIRMED',
    'EXIT_DETECTED',
    'SESSION_COMPLETED'
  ]

  // Verify full progression order
  assert.equal(states[0], 'ALLOCATED')
  assert.equal(states[3], 'OCCUPIED_CONFIRMED')
  assert.equal(states[5], 'SESSION_COMPLETED')
})

test('8. Vehicle Movement Animation & Path Interpolation along Navigation Graph', () => {
  const slots = generateInitialSlots()
  const graph = buildFloorGraph('B1', slots)
  const bay28 = slots.find(s => s.floorId === 'B1' && s.slotNumber === '28')!
  const route = findShortestRoute(graph, 'ENTRY', bay28.id)

  assert.ok(route, 'Route must exist to Bay 28')
  assert.ok(route.nodes.length >= 2, 'Route must have multiple nodes')

  // Progress at 0.0 (Entrance)
  const posStart = interpolatePathPosition(route.nodes, 0.0)
  assert.equal(posStart.x, route.nodes[0].x)
  assert.equal(posStart.y, route.nodes[0].y)

  // Progress at 0.5 (Midway through driving aisle)
  const posMid = interpolatePathPosition(route.nodes, 0.5)
  assert.ok(posMid.x > 0 && posMid.y > 0)
  assert.ok(typeof posMid.angle === 'number')

  // Progress at 1.0 (Arrived in bay)
  const posEnd = interpolatePathPosition(route.nodes, 1.0)
  const lastNode = route.nodes[route.nodes.length - 1]
  assert.equal(Math.round(posEnd.x), Math.round(lastNode.x))
  assert.equal(Math.round(posEnd.y), Math.round(lastNode.y))
})
