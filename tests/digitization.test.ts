import { test } from 'node:test'
import assert from 'node:assert'
import { blueprintIngestionService, SUPPORTED_BLUEPRINT_FORMATS } from '../src/services/digitization/blueprintIngestion.js'
import { coordinateService, DEFAULT_CALIBRATION } from '../src/services/digitization/coordinateCalibration.js'
import { blueprintExtractorService } from '../src/services/digitization/blueprintExtractor.js'
import { mapValidationEngine } from '../src/services/digitization/mapValidationEngine.js'
import { mapDbStatusToFrontend, mapFrontendStatusToDb } from '../src/services/supabase/supabaseParkingService.js'

test('1. Blueprint Ingestion - File Formats & Size Limit Validation', () => {
  // Supported formats
  const validPng = blueprintIngestionService.validateFile({ name: 'mall-blueprint.png', size: 1024 * 1024, type: 'image/png' })
  assert.strictEqual(validPng.isValid, true)
  assert.strictEqual(validPng.format, 'PNG')

  const validDxf = blueprintIngestionService.validateFile({ name: 'floor-cad.dxf', size: 5 * 1024 * 1024, type: 'application/dxf' })
  assert.strictEqual(validDxf.isValid, true)
  assert.strictEqual(validDxf.format, 'DXF')

  const validSvg = blueprintIngestionService.validateFile({ name: 'vector-map.svg', size: 2 * 1024 * 1024, type: 'image/svg+xml' })
  assert.strictEqual(validSvg.isValid, true)
  assert.strictEqual(validSvg.format, 'SVG')

  // Reject oversized files (> 50MB)
  const oversized = blueprintIngestionService.validateFile({ name: 'massive.dwg', size: 55 * 1024 * 1024, type: 'application/acad' })
  assert.strictEqual(oversized.isValid, false)
  assert.match(oversized.error || '', /exceeds maximum allowable limit/i)

  // Reject unsupported mime type
  const invalid = blueprintIngestionService.validateFile({ name: 'music.mp3', size: 2 * 1024 * 1024, type: 'audio/mpeg' })
  assert.strictEqual(invalid.isValid, false)
  assert.match(invalid.error || '', /unsupported file format/i)
})

test('2. Coordinate Calibration - Conversion & Polygon Geometry', () => {
  // Conversion check
  const px = 144
  const mm = coordinateService.pxToMm(px)
  assert.ok(mm > 4900 && mm < 5100, `Expected ~5008 mm, got ${mm}`)

  const meters = coordinateService.pxToMeters(px)
  assert.ok(meters >= 4.9 && meters <= 5.1, `Expected ~5.0m, got ${meters}`)

  // Polygon area calculation using Shoelace formula
  const squarePoints = '0,0 10,0 10,10 0,10'
  const area = coordinateService.calculatePolygonArea(squarePoints)
  assert.strictEqual(area, 100)

  // Bounding box overlap detection
  const boxA = { x: 10, y: 10, width: 20, height: 40 }
  const boxB = { x: 25, y: 20, width: 20, height: 40 } // Overlaps boxA
  const boxC = { x: 100, y: 100, width: 20, height: 40 } // No overlap

  assert.strictEqual(coordinateService.checkAabbOverlap(boxA, boxB), true)
  assert.strictEqual(coordinateService.checkAabbOverlap(boxA, boxC), false)
})

test('3. Blueprint Extraction Pipeline - Exactly 111 Numbered Bays & Row Grouping', () => {
  const result = blueprintExtractorService.extractBlueprint({
    mapVersionId: '00000000-0000-0000-0000-000000000005',
    floorId: '00000000-0000-0000-0000-000000000003',
  })

  // Total slot count must be exactly 111 (matching the AutoCAD reference)
  assert.strictEqual(result.totalDetectedSlots, 111)
  assert.strictEqual(result.allSlots.length, 111)

  // Check row counts
  assert.strictEqual(result.slotsByRow['ROW_E'].length, 8, 'East wall must have exactly 8 slots (1-8)')
  assert.strictEqual(result.slotsByRow['ROW_N'].length, 29, 'North wall must have exactly 29 slots (9-37)')
  assert.strictEqual(result.slotsByRow['ROW_W'].length, 10, 'West wall must have exactly 10 slots (38-47)')
  assert.strictEqual(result.slotsByRow['ROW_S'].length, 20, 'South wall must have exactly 20 slots (48-67)')
  assert.strictEqual(result.slotsByRow['ROW_CS'].length, 22, 'Center South must have exactly 22 slots (68-89)')
  assert.strictEqual(result.slotsByRow['ROW_CN'].length, 22, 'Center North must have exactly 22 slots (90-111)')

  // Total sum of all rows = 8 + 29 + 10 + 20 + 22 + 22 = 111
  const sumRows = Object.values(result.slotsByRow).reduce((acc, row) => acc + row.length, 0)
  assert.strictEqual(sumRows, 111)

  // Every slot must have a permanent UUID and non-zero dimensions
  result.allSlots.forEach(s => {
    assert.ok(s.slotUuid.startsWith('00000000-0000-0000-0002-'), `Slot ${s.slotCode} missing valid UUID`)
    assert.ok(s.dimensionsMm.length >= 4000, `Slot ${s.slotCode} length too small: ${s.dimensionsMm.length}`)
    assert.ok(s.dimensionsMm.width >= 2000, `Slot ${s.slotCode} width too small: ${s.dimensionsMm.width}`)
    assert.ok(s.confidenceScore >= 0.95, `Confidence score too low: ${s.confidenceScore}`)
  })

  // Elements must include driving lanes, entry gate, exit gate
  const entry = result.mapElements.find(e => e.elementType === 'entry_point')
  assert.ok(entry, 'Map elements must contain INGRESO entry gate')

  const exit = result.mapElements.find(e => e.elementType === 'exit_point')
  assert.ok(exit, 'Map elements must contain SALIDA exit gate')

  const lanes = result.mapElements.filter(e => e.elementType === 'driving_lane')
  assert.ok(lanes.length >= 3, 'Must contain at least 3 circulation driving lanes')
})

test('4. Map Validation Engine - Integrity Checks & Overlap Detection', () => {
  const extraction = blueprintExtractorService.extractBlueprint({
    mapVersionId: '00000000-0000-0000-0000-000000000005',
    floorId: '00000000-0000-0000-0000-000000000003',
  })

  // 1. Valid map pass
  const validReport = mapValidationEngine.validateMap({
    slots: extraction.allSlots,
    elements: extraction.mapElements,
    mapVersionId: '00000000-0000-0000-0000-000000000005',
    floorId: 'B1',
  })

  assert.strictEqual(validReport.isValid, true, 'Original verified blueprint must pass validation')
  assert.strictEqual(validReport.blockingErrors.length, 0)
  assert.strictEqual(validReport.totalSlots, 111)

  // 2. Corrupt slot with missing UUID -> Must produce blocking error
  const corruptSlots = [
    ...extraction.allSlots.slice(0, 5).map((s, idx) => idx === 0 ? { ...s, slotUuid: '' } : s)
  ]
  const reportMissingUuid = mapValidationEngine.validateMap({
    slots: corruptSlots,
    elements: extraction.mapElements,
    mapVersionId: 'test-v1',
    floorId: 'B1',
  })
  assert.strictEqual(reportMissingUuid.isValid, false)
  assert.ok(reportMissingUuid.blockingErrors.some(e => e.code === 'ERR_MISSING_UUID'))

  // 3. Corrupt slot with duplicate slotCode -> Must produce blocking error
  const duplicateSlots = [
    ...extraction.allSlots.slice(0, 5).map((s, idx) => idx === 1 ? { ...s, slotCode: extraction.allSlots[0].slotCode } : s)
  ]
  const reportDup = mapValidationEngine.validateMap({
    slots: duplicateSlots,
    elements: extraction.mapElements,
    mapVersionId: 'test-v1',
    floorId: 'B1',
  })
  assert.strictEqual(reportDup.isValid, false)
  assert.ok(reportDup.blockingErrors.some(e => e.code === 'ERR_DUPLICATE_SLOT_CODE'))

  // 4. Missing entry gate -> Must produce blocking error
  const noEntryElements = extraction.mapElements.filter(e => e.elementType !== 'entry_point')
  const reportNoEntry = mapValidationEngine.validateMap({
    slots: extraction.allSlots.slice(0, 10),
    elements: noEntryElements,
    mapVersionId: 'test-v1',
    floorId: 'B1',
  })
  assert.strictEqual(reportNoEntry.isValid, false)
  assert.ok(reportNoEntry.blockingErrors.some(e => e.code === 'ERR_MISSING_ENTRY_POINT'))
})

test('5. Supabase Dynamic Status Mapping - Bi-directional Integrity', () => {
  assert.strictEqual(mapDbStatusToFrontend('available'), 'FREE')
  assert.strictEqual(mapDbStatusToFrontend('allocated'), 'RESERVED')
  assert.strictEqual(mapDbStatusToFrontend('occupied'), 'OCCUPIED')
  assert.strictEqual(mapDbStatusToFrontend('temporarily_unavailable'), 'RELEASING')
  assert.strictEqual(mapDbStatusToFrontend('disabled'), 'OUT_OF_SERVICE')
  assert.strictEqual(mapDbStatusToFrontend('verification_required'), 'PENDING_VERIFICATION')

  assert.strictEqual(mapFrontendStatusToDb('FREE'), 'available')
  assert.strictEqual(mapFrontendStatusToDb('RESERVED'), 'allocated')
  assert.strictEqual(mapFrontendStatusToDb('OCCUPIED'), 'occupied')
  assert.strictEqual(mapFrontendStatusToDb('RELEASING'), 'temporarily_unavailable')
  assert.strictEqual(mapFrontendStatusToDb('OUT_OF_SERVICE'), 'disabled')
  assert.strictEqual(mapFrontendStatusToDb('PENDING_VERIFICATION'), 'verification_required')
})

