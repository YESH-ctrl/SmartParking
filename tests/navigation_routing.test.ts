import test from 'node:test'
import assert from 'node:assert/strict'
import { indoorNavigationService } from '../src/services/navigation/indoorNavigationService.ts'
import { supabase, isSupabaseConfigured } from '../src/services/supabase/supabaseClient.ts'

test('1. Entry Gate to Nearby Parking Bay Route Calculation', async () => {
  const result = await indoorNavigationService.calculateRoute({
    facilityId: 'fac-main',
    floorId: 'B1',
    originNodeId: 'ENTRY',
    destinationSlotCode: 'CAD_01',
    avoidBlockedEdges: true,
  })

  assert.ok(result, 'Route should be generated successfully')
  assert.equal(result.originNodeId, 'ENTRY')
  assert.ok(result.destinationNodeId.includes('CAD_01') || result.destinationSlotCode === 'CAD_01')
  assert.ok(result.totalDistanceMeters > 0, 'Distance must be positive')
  assert.ok(result.estimatedDriveSeconds > 0, 'Drive time must be positive')
  assert.ok(result.steps.length >= 2, 'Route must have turn-by-turn guidance steps')
  assert.ok(result.svgPathData.startsWith('M '), 'SVG path data must be valid SVG path string')
  assert.equal(result.steps[0].instruction.toLowerCase().includes('ingreso'), true)
})

test('2. Entry Gate to Distant Parking Bay Route Calculation', async () => {
  const result = await indoorNavigationService.calculateRoute({
    facilityId: 'fac-main',
    floorId: 'B1',
    originNodeId: 'ENTRY',
    destinationSlotCode: 'CAD_105',
    avoidBlockedEdges: true,
  })

  assert.ok(result, 'Route to distant slot CAD_105 should be generated')
  assert.ok(result.totalDistanceMeters > 20, 'Distant bay distance should be greater than nearby')
  assert.ok(result.pathNodeIds.includes('N_EAST_ENTRY'))
  assert.ok(result.pathNodeIds.includes('N_NORTH_E'))
  assert.ok(result.steps[result.steps.length - 1].instruction.toLowerCase().includes('pull into bay'))
})

test('3. Parking Slot to Exit Gate (SALIDA) Route Calculation', async () => {
  const result = await indoorNavigationService.calculateRoute({
    facilityId: 'fac-main',
    floorId: 'B1',
    originNodeId: 'SLOT_NODE_CAD_10',
    destinationSlotCode: 'EXIT',
    avoidBlockedEdges: true,
  })

  assert.ok(result, 'Exit route from CAD_10 to SALIDA gate should succeed')
  assert.equal(result.destinationNodeId, 'EXIT')
  assert.ok(result.pathNodeIds.includes('N_WEST_EXIT'))
  assert.ok(result.pathNodeIds.includes('EXIT'))
  assert.ok(result.totalDistanceMeters > 0)
  assert.ok(result.steps.some(s => s.instruction.toLowerCase().includes('salida')))
})

test('4. One-Way Directional Restrictions Enforcement', async () => {
  // SALIDA gate (EXIT) is strictly one-way OUT; attempting to route from EXIT into lot must fail
  const reverseRoute = await indoorNavigationService.calculateRoute({
    facilityId: 'fac-main',
    floorId: 'B1',
    originNodeId: 'EXIT',
    destinationSlotCode: 'CAD_01',
    avoidBlockedEdges: true,
  })

  // Since EXIT has only incoming edges, Dijkstra cannot reach any slot from EXIT
  assert.equal(reverseRoute, null, 'Cannot enter through the SALIDA exit-only gate')
})

test('5. Dynamic Re-routing via Alternative Lane when Driving Leg is Blocked', async () => {
  const facilityId = 'fac-main'
  const slotTarget = 'CAD_15' // Located along North driveway, optimal path via N_NORTH_E

  // 1. Calculate baseline optimal route
  const baselineRoute = await indoorNavigationService.calculateRoute({
    facilityId,
    floorId: 'B1',
    originNodeId: 'ENTRY',
    destinationSlotCode: slotTarget,
    avoidBlockedEdges: true,
  })
  assert.ok(baselineRoute)
  const baselineDistance = baselineRoute.totalDistanceMeters
  const baselineUsesNorth = baselineRoute.pathNodeIds.includes('N_NORTH_E')
  assert.equal(baselineUsesNorth, true, 'Baseline path should take the North driveway')

  // 2. Block the North driveway edge (N_NORTH_E -> N_NORTH_MID_E)
  await indoorNavigationService.blockEdge(
    facilityId,
    'N_NORTH_E',
    'N_NORTH_MID_E',
    'Oil spill cleaning in progress',
    'AUTOMATED_TEST'
  )

  // 3. Recalculate route to CAD_95 while North driveway is blocked
  const rerouted = await indoorNavigationService.calculateRoute({
    facilityId,
    floorId: 'B1',
    originNodeId: 'ENTRY',
    destinationSlotCode: slotTarget,
    avoidBlockedEdges: true,
  })

  assert.ok(rerouted, 'Alternative route must be computed around the obstruction')
  // Route must NOT traverse the blocked edge
  const blockedTraversed = rerouted.pathNodeIds.includes('N_NORTH_E') && rerouted.pathNodeIds.includes('N_NORTH_MID_E')
  assert.equal(blockedTraversed, false, 'Rerouted path must not traverse the blocked North leg')
  // Alternative path uses South driveway and central crossover
  assert.ok(rerouted.pathNodeIds.includes('N_SOUTH_E') || rerouted.pathNodeIds.includes('N_SOUTH_CENTER'))

  // 4. Unblock the edge and verify route returns to the optimal direct path
  await indoorNavigationService.unblockEdge(facilityId, 'N_NORTH_E', 'N_NORTH_MID_E')

  const restoredRoute = await indoorNavigationService.calculateRoute({
    facilityId,
    floorId: 'B1',
    originNodeId: 'ENTRY',
    destinationSlotCode: slotTarget,
    avoidBlockedEdges: true,
  })

  assert.ok(restoredRoute)
  assert.equal(restoredRoute.totalDistanceMeters, baselineDistance, 'Restored route should match baseline distance')
})

test('6. Vehicle Height Clearance Validation', async () => {
  // Normal vehicle (height 1900 mm <= 2200 mm clearance)
  const normalRoute = await indoorNavigationService.calculateRoute({
    facilityId: 'fac-main',
    floorId: 'B1',
    originNodeId: 'ENTRY',
    destinationSlotCode: 'CAD_20',
    vehicleDimensionsMm: { length: 4500, width: 1800, height: 1900 },
  })
  assert.ok(normalRoute, 'Vehicle within clearance height must be routed successfully')

  // Oversized truck (height 2800 mm > 2200 mm driveway clearance)
  const oversizedRoute = await indoorNavigationService.calculateRoute({
    facilityId: 'fac-main',
    floorId: 'B1',
    originNodeId: 'ENTRY',
    destinationSlotCode: 'CAD_20',
    vehicleDimensionsMm: { length: 6000, width: 2200, height: 2800 },
  })
  assert.equal(oversizedRoute, null, 'Oversized vehicle exceeding clearance height must be rejected')
})

test('7. Multi-Floor Navigation via Vehicular Ramp', async () => {
  const multiFloorRoute = await indoorNavigationService.calculateMultiFloorRoute(
    'fac-main',
    'B1',
    'B2',
    'CAD_15',
    1950 // vehicle height in mm
  )

  assert.ok(multiFloorRoute, 'Multi-floor route should be generated via vehicle ramp')
  assert.ok(multiFloorRoute.pathNodeIds.includes('RAMP_B1_SOUTH'), 'Path must utilize vehicular ramp')
  assert.ok(multiFloorRoute.steps.some(s => s.icon === 'ramp' || s.instruction.toLowerCase().includes('ramp')))
  assert.ok(multiFloorRoute.floorTransitions && multiFloorRoute.floorTransitions.length > 0)

  // Oversized vehicle for ramp (> 2400mm clearance)
  const tooTallForRamp = await indoorNavigationService.calculateMultiFloorRoute(
    'fac-main',
    'B1',
    'B2',
    'CAD_15',
    2600 // vehicle height exceeds ramp clearance
  )
  assert.equal(tooTallForRamp, null, 'Vehicle exceeding ramp clearance of 2.4m must be rejected')
})

test('8. Pedestrian Elevators Excluded from Vehicular Graph', async () => {
  const graph = await indoorNavigationService.buildGraph('fac-main', 'B1')
  
  // Verify no vehicular edges lead through pedestrian lifts for vehicle slot access
  const route = await indoorNavigationService.calculateRoute({
    facilityId: 'fac-main',
    floorId: 'B1',
    originNodeId: 'ENTRY',
    destinationSlotCode: 'CAD_50',
  })

  assert.ok(route)
  assert.equal(route.pathNodeIds.includes('LIFT_CENTER'), false, 'Vehicles must never be routed through pedestrian lifts')
})

test('9. Full Graph Validation & Blueprint Bay Reachability', async () => {
  const graph = await indoorNavigationService.buildGraph('fac-main', 'B1')
  const validation = await indoorNavigationService.validateGraph(graph)

  assert.equal(validation.isValid, true, `Graph validation should pass with 0 errors. Errors: ${validation.errors.join('; ')}`)
  assert.equal(validation.errors.length, 0)
  assert.equal(validation.unreachableSlots.length, 0, 'All 111 parking bays must be reachable from ENTRY gate')
  assert.ok(validation.totalNodes >= 120, 'Graph must include gates, junctions, ramps, and all 111 bay approach nodes')
  assert.ok(validation.totalEdges >= 120, 'Graph must contain sufficient navigable edges')
})

test('10. Supabase Navigation Routes & Floor Transitions Verification', async () => {
  if (isSupabaseConfigured()) {
    // 1. Verify floor transitions table has ramp record
    const { data: transitions, error: trError } = await supabase
      .from('floor_transitions')
      .select('*')
      .eq('transition_type', 'RAMP')

    assert.equal(trError, null, 'Querying floor_transitions should succeed')
    assert.ok(transitions && transitions.length >= 1, 'Floor transition ramp should exist in Supabase')
    assert.equal(transitions[0].transition_type, 'RAMP')
    assert.equal(transitions[0].max_height_mm, 2400)

    // 2. Verify navigation_routes table is accessible
    const { data: routes, error: rtError } = await supabase
      .from('navigation_routes')
      .select('id, origin_node_id, destination_node_id, total_distance_meters')
      .limit(5)

    assert.equal(rtError, null, 'Querying navigation_routes in Supabase should succeed')
    assert.ok(Array.isArray(routes))
  } else {
    console.log('Skipping Supabase live DB test (mock mode)')
  }
})
