import { ParkingFloor, ParkingZone, ParkingSlot, ParkingSlotType, ParkingSlotStatus } from '@/types/parking'
import { ParkingDevice } from '@/types/device'
import { ParkingTicket } from '@/types/ticket'
import { ParkingSession, CameraEvent } from '@/types/session'
import { VehicleCategory } from '@/types/vehicle'

export const MOCK_FLOORS: ParkingFloor[] = [
  {
    id: 'B1',
    name: 'Floor B1 - Main Parking (Blueprint CAD)',
    levelNumber: -1,
    maxClearanceHeight: 2.40,
    totalSlots: 111,
    zones: ['EAST', 'NORTH', 'WEST', 'SOUTH', 'CN', 'CS'],
    entryPoint: { x: 645, y: 395, label: 'INGRESO Entrance Gate' },
    exitPoint: { x: 95, y: 395, label: 'SALIDA Exit Gate' },
    elevatorPoints: [
      { x: 367, y: 178, label: 'Central Mall Atrium Lift' },
      { x: 50, y: 40, label: 'North-West Lift Lobby' },
      { x: 685, y: 40, label: 'North-East Lift Lobby' }
    ]
  },
  {
    id: 'B2',
    name: 'Floor B2 - Extended Parking',
    levelNumber: -2,
    maxClearanceHeight: 2.30,
    totalSlots: 111,
    zones: ['EAST', 'NORTH', 'WEST', 'SOUTH', 'CN', 'CS'],
    entryPoint: { x: 645, y: 395, label: 'Ramp Entry from B1' },
    exitPoint: { x: 95, y: 395, label: 'Ramp Exit' },
    elevatorPoints: [
      { x: 367, y: 178, label: 'Central Mall Atrium Lift' }
    ]
  },
  {
    id: 'B3',
    name: 'Floor B3 - High Clearance & Economy',
    levelNumber: -3,
    maxClearanceHeight: 2.70,
    totalSlots: 111,
    zones: ['EAST', 'NORTH', 'WEST', 'SOUTH', 'CN', 'CS'],
    entryPoint: { x: 645, y: 395, label: 'Ramp Entry from B2' },
    exitPoint: { x: 95, y: 395, label: 'Ramp Exit to Street' },
    elevatorPoints: [
      { x: 367, y: 178, label: 'Central Mall Atrium Lift' }
    ]
  }
]

export const MOCK_ZONES: ParkingZone[] = [
  { id: 'EAST', floorId: 'B1', name: 'East Wall - Accessible & Quick Access', colorCode: '#3b82f6', description: 'Slots 1-8 near entrance with dedicated wheelchair bays', entryDoorDistanceMeters: 20 },
  { id: 'NORTH', floorId: 'B1', name: 'North Wall - Standard Long Row', colorCode: '#10b981', description: 'Slots 9-37 upper perimeter standard bays', entryDoorDistanceMeters: 45 },
  { id: 'WEST', floorId: 'B1', name: 'West Wall - Exit Perimeter', colorCode: '#f59e0b', description: 'Slots 38-47 west corridor leading to SALIDA exit', entryDoorDistanceMeters: 65 },
  { id: 'SOUTH', floorId: 'B1', name: 'South Wall - Banqueta Frontage', colorCode: '#ec4899', description: 'Slots 48-67 lower boulevard between security booths', entryDoorDistanceMeters: 55 },
  { id: 'CS', floorId: 'B1', name: 'Center Island South', colorCode: '#8b5cf6', description: 'Slots 68-89 central median facing south aisle', entryDoorDistanceMeters: 35 },
  { id: 'CN', floorId: 'B1', name: 'Center Island North', colorCode: '#06b6d4', description: 'Slots 90-111 central median facing north aisle', entryDoorDistanceMeters: 35 },
]

export function generateInitialSlots(): ParkingSlot[] {
  const slots: ParkingSlot[] = []
  const now = new Date().toISOString()
  const floors: Array<'B1' | 'B2' | 'B3'> = ['B1', 'B2', 'B3']

  floors.forEach(floorId => {

    const blueprintDefs = [{ "id": "E08", "slotNumber": "8", "row": "East Wall", "x": 657, "y": 77, "width": 41, "height": 21, "type": "COMPACT", "isAccessible": false, "orientation": "H" }, { "id": "E07", "slotNumber": "7", "row": "East Wall", "x": 657, "y": 98, "width": 41, "height": 20, "type": "COMPACT", "isAccessible": false, "orientation": "H" }, { "id": "E06", "slotNumber": "6", "row": "East Wall", "x": 657, "y": 118, "width": 41, "height": 21, "type": "STANDARD", "isAccessible": false, "orientation": "H" }, { "id": "E05", "slotNumber": "5", "row": "East Wall", "x": 657, "y": 139, "width": 41, "height": 21, "type": "STANDARD", "isAccessible": false, "orientation": "H" }, { "id": "E04", "slotNumber": "4", "row": "East Wall", "x": 657, "y": 162, "width": 41, "height": 27, "type": "LARGE", "isAccessible": true, "orientation": "H" }, { "id": "E03", "slotNumber": "3", "row": "East Wall", "x": 657, "y": 189, "width": 41, "height": 27, "type": "LARGE", "isAccessible": true, "orientation": "H" }, { "id": "E02", "slotNumber": "2", "row": "East Wall", "x": 657, "y": 216, "width": 41, "height": 21, "type": "STANDARD", "isAccessible": false, "orientation": "H" }, { "id": "E01", "slotNumber": "1", "row": "East Wall", "x": 657, "y": 237, "width": 41, "height": 27, "type": "LARGE", "isAccessible": true, "orientation": "H" }, { "id": "N09", "slotNumber": "9", "row": "North Wall", "x": 637, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N10", "slotNumber": "10", "row": "North Wall", "x": 617, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N11", "slotNumber": "11", "row": "North Wall", "x": 597, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N12", "slotNumber": "12", "row": "North Wall", "x": 577, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N13", "slotNumber": "13", "row": "North Wall", "x": 557, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N14", "slotNumber": "14", "row": "North Wall", "x": 537, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N15", "slotNumber": "15", "row": "North Wall", "x": 517, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N16", "slotNumber": "16", "row": "North Wall", "x": 497, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N17", "slotNumber": "17", "row": "North Wall", "x": 477, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N18", "slotNumber": "18", "row": "North Wall", "x": 457, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N19", "slotNumber": "19", "row": "North Wall", "x": 437, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N20", "slotNumber": "20", "row": "North Wall", "x": 417, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N21", "slotNumber": "21", "row": "North Wall", "x": 397, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N22", "slotNumber": "22", "row": "North Wall", "x": 377, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N23", "slotNumber": "23", "row": "North Wall", "x": 357, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N24", "slotNumber": "24", "row": "North Wall", "x": 337, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N25", "slotNumber": "25", "row": "North Wall", "x": 317, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N26", "slotNumber": "26", "row": "North Wall", "x": 297, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N27", "slotNumber": "27", "row": "North Wall", "x": 277, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N28", "slotNumber": "28", "row": "North Wall", "x": 257, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N29", "slotNumber": "29", "row": "North Wall", "x": 237, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N30", "slotNumber": "30", "row": "North Wall", "x": 217, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N31", "slotNumber": "31", "row": "North Wall", "x": 197, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N32", "slotNumber": "32", "row": "North Wall", "x": 177, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N33", "slotNumber": "33", "row": "North Wall", "x": 157, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N34", "slotNumber": "34", "row": "North Wall", "x": 137, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N35", "slotNumber": "35", "row": "North Wall", "x": 117, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N36", "slotNumber": "36", "row": "North Wall", "x": 97, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "N37", "slotNumber": "37", "row": "North Wall", "x": 77, "y": 35, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "W38", "slotNumber": "38", "row": "West Wall", "x": 35, "y": 77, "width": 41, "height": 21, "type": "STANDARD", "isAccessible": false, "orientation": "H" }, { "id": "W39", "slotNumber": "39", "row": "West Wall", "x": 35, "y": 98, "width": 41, "height": 20, "type": "STANDARD", "isAccessible": false, "orientation": "H" }, { "id": "W40", "slotNumber": "40", "row": "West Wall", "x": 35, "y": 118, "width": 41, "height": 21, "type": "STANDARD", "isAccessible": false, "orientation": "H" }, { "id": "W41", "slotNumber": "41", "row": "West Wall", "x": 35, "y": 139, "width": 41, "height": 21, "type": "STANDARD", "isAccessible": false, "orientation": "H" }, { "id": "W42", "slotNumber": "42", "row": "West Wall", "x": 35, "y": 175, "width": 41, "height": 21, "type": "STANDARD", "isAccessible": false, "orientation": "H" }, { "id": "W43", "slotNumber": "43", "row": "West Wall", "x": 35, "y": 196, "width": 41, "height": 21, "type": "STANDARD", "isAccessible": false, "orientation": "H" }, { "id": "W44", "slotNumber": "44", "row": "West Wall", "x": 35, "y": 217, "width": 41, "height": 21, "type": "STANDARD", "isAccessible": false, "orientation": "H" }, { "id": "W45", "slotNumber": "45", "row": "West Wall", "x": 35, "y": 238, "width": 41, "height": 21, "type": "STANDARD", "isAccessible": false, "orientation": "H" }, { "id": "W46", "slotNumber": "46", "row": "West Wall", "x": 35, "y": 259, "width": 41, "height": 21, "type": "STANDARD", "isAccessible": false, "orientation": "H" }, { "id": "W47", "slotNumber": "47", "row": "West Wall", "x": 35, "y": 280, "width": 41, "height": 21, "type": "STANDARD", "isAccessible": false, "orientation": "H" }, { "id": "S48", "slotNumber": "48", "row": "South Wall", "x": 160, "y": 296, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "S49", "slotNumber": "49", "row": "South Wall", "x": 180, "y": 296, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "S50", "slotNumber": "50", "row": "South Wall", "x": 201, "y": 296, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "S51", "slotNumber": "51", "row": "South Wall", "x": 222, "y": 296, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "S52", "slotNumber": "52", "row": "South Wall", "x": 242, "y": 296, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "S53", "slotNumber": "53", "row": "South Wall", "x": 263, "y": 296, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "S54", "slotNumber": "54", "row": "South Wall", "x": 284, "y": 296, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "S55", "slotNumber": "55", "row": "South Wall", "x": 304, "y": 296, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "S56", "slotNumber": "56", "row": "South Wall", "x": 325, "y": 296, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "S57", "slotNumber": "57", "row": "South Wall", "x": 346, "y": 296, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "S58", "slotNumber": "58", "row": "South Wall", "x": 367, "y": 296, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "S59", "slotNumber": "59", "row": "South Wall", "x": 387, "y": 296, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "S60", "slotNumber": "60", "row": "South Wall", "x": 408, "y": 296, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "S61", "slotNumber": "61", "row": "South Wall", "x": 429, "y": 296, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "S62", "slotNumber": "62", "row": "South Wall", "x": 449, "y": 296, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "S63", "slotNumber": "63", "row": "South Wall", "x": 470, "y": 296, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "S64", "slotNumber": "64", "row": "South Wall", "x": 491, "y": 296, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "S65", "slotNumber": "65", "row": "South Wall", "x": 511, "y": 296, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "S66", "slotNumber": "66", "row": "South Wall", "x": 532, "y": 296, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "S67", "slotNumber": "67", "row": "South Wall", "x": 553, "y": 296, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS68", "slotNumber": "68", "row": "Center South", "x": 575, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS69", "slotNumber": "69", "row": "Center South", "x": 554, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS70", "slotNumber": "70", "row": "Center South", "x": 533, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS71", "slotNumber": "71", "row": "Center South", "x": 512, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS72", "slotNumber": "72", "row": "Center South", "x": 492, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS73", "slotNumber": "73", "row": "Center South", "x": 471, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS74", "slotNumber": "74", "row": "Center South", "x": 450, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS75", "slotNumber": "75", "row": "Center South", "x": 430, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS76", "slotNumber": "76", "row": "Center South", "x": 409, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS77", "slotNumber": "77", "row": "Center South", "x": 388, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS78", "slotNumber": "78", "row": "Center South", "x": 368, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS79", "slotNumber": "79", "row": "Center South", "x": 347, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS80", "slotNumber": "80", "row": "Center South", "x": 326, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS81", "slotNumber": "81", "row": "Center South", "x": 305, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS82", "slotNumber": "82", "row": "Center South", "x": 285, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS83", "slotNumber": "83", "row": "Center South", "x": 264, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS84", "slotNumber": "84", "row": "Center South", "x": 243, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS85", "slotNumber": "85", "row": "Center South", "x": 223, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS86", "slotNumber": "86", "row": "Center South", "x": 202, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS87", "slotNumber": "87", "row": "Center South", "x": 181, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS88", "slotNumber": "88", "row": "Center South", "x": 161, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CS89", "slotNumber": "89", "row": "Center South", "x": 140, "y": 197, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN90", "slotNumber": "90", "row": "Center North", "x": 140, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN91", "slotNumber": "91", "row": "Center North", "x": 160, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN92", "slotNumber": "92", "row": "Center North", "x": 181, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN93", "slotNumber": "93", "row": "Center North", "x": 202, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN94", "slotNumber": "94", "row": "Center North", "x": 222, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN95", "slotNumber": "95", "row": "Center North", "x": 243, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN96", "slotNumber": "96", "row": "Center North", "x": 264, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN97", "slotNumber": "97", "row": "Center North", "x": 284, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN98", "slotNumber": "98", "row": "Center North", "x": 305, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN99", "slotNumber": "99", "row": "Center North", "x": 326, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN100", "slotNumber": "100", "row": "Center North", "x": 347, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN101", "slotNumber": "101", "row": "Center North", "x": 367, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN102", "slotNumber": "102", "row": "Center North", "x": 388, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN103", "slotNumber": "103", "row": "Center North", "x": 409, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN104", "slotNumber": "104", "row": "Center North", "x": 429, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN105", "slotNumber": "105", "row": "Center North", "x": 450, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN106", "slotNumber": "106", "row": "Center North", "x": 471, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN107", "slotNumber": "107", "row": "Center North", "x": 491, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN108", "slotNumber": "108", "row": "Center North", "x": 512, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN109", "slotNumber": "109", "row": "Center North", "x": 533, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN110", "slotNumber": "110", "row": "Center North", "x": 554, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }, { "id": "CN111", "slotNumber": "111", "row": "Center North", "x": 574, "y": 120, "width": 20, "height": 41, "type": "STANDARD", "isAccessible": false, "orientation": "V" }];

    blueprintDefs.forEach((b: any) => {
      const numStr = b.slotNumber
      const slotNum = parseInt(numStr, 10)
      const isFloorB1 = floorId === 'B1'

      // All slots default to FREE (available) in accordance with authoritative inventory state
      let status: ParkingSlotStatus = 'FREE'
      const currentTicketId: string | null = null
      const currentSessionId: string | null = null
      const currentVehicleReg: string | null = null
      const currentVehicleCategory: VehicleCategory | null = null
      const outOfServiceReason: string | undefined = undefined

      // Dimensions based on slot type
      let length = 5.0
      let width = 2.5
      let height = floorId === 'B3' ? 2.70 : 2.40

      if (b.type === 'TWO_WHEELER') {
        length = 2.3; width = 1.1;
      } else if (b.type === 'COMPACT') {
        length = 4.2; width = 2.2;
      } else if (b.type === 'LARGE') {
        length = 5.4; width = 2.8;
      } else if (b.type === 'OVERSIZED') {
        length = 6.0; width = 3.0;
      }

      // Camera mapping
      let associatedCameraId = 'CAM-03'
      if (slotNum <= 8) associatedCameraId = 'CAM-02'
      else if (slotNum <= 37) associatedCameraId = 'CAM-03'
      else if (slotNum <= 47) associatedCameraId = 'CAM-05'
      else if (slotNum <= 67) associatedCameraId = 'CAM-04'
      else if (slotNum <= 89) associatedCameraId = 'CAM-04'
      else associatedCameraId = 'CAM-03'

      const dx = Math.abs(b.x - 645)
      const dy = Math.abs(b.y - 395)
      const entryDistanceMeters = Math.max(8, Math.round(Math.hypot(dx, dy) * 0.14) + (floorId === 'B2' ? 50 : floorId === 'B3' ? 100 : 0))

      const hasEvCharging = ["10", "11", "12", "13", "70", "71", "94", "95"].includes(numStr)

      const supportedCats: VehicleCategory[] = ['SEDAN', 'HATCHBACK', 'COMPACT_CAR', 'COMPACT_SUV']
      if (b.type === 'LARGE' || b.isAccessible) {
        supportedCats.push('MIDSIZE_SUV', 'FULLSIZE_SUV', 'LARGE_SUV', 'MUV')
      }
      if (b.type === 'OVERSIZED') {
        supportedCats.push('VAN', 'OVERSIZED', 'VAN_OVERSIZED')
      }
      if (b.type === 'TWO_WHEELER') {
        supportedCats.push('TWO_WHEELER')
      }

      slots.push({
        id: floorId + '-' + b.id,
        floorId,
        zoneId: b.row === 'East Wall' ? 'EAST' : b.row === 'North Wall' ? 'NORTH' : b.row === 'West Wall' ? 'WEST' : b.row === 'South Wall' ? 'SOUTH' : b.row === 'Center South' ? 'CS' : 'CN',
        rowId: b.row === 'East Wall' ? 'ROW_E' : b.row === 'North Wall' ? 'ROW_N' : b.row === 'West Wall' ? 'ROW_W' : b.row === 'South Wall' ? 'ROW_S' : b.row === 'Center South' ? 'ROW_CS' : 'ROW_CN',
        slotNumber: numStr,
        type: b.type as ParkingSlotType,
        supportedCategories: supportedCats,
        dimensions: { length, width, height },
        status,
        isEnabled: (status as ParkingSlotStatus) !== 'OUT_OF_SERVICE',
        isAccessible: !!b.isAccessible,
        hasEvCharging,
        currentTicketId,
        currentSessionId,
        currentVehicleReg,
        currentVehicleCategory,
        associatedCameraId,
        lastStatusChangeTime: now,
        coordinates: {
          x: b.x,
          y: b.y,
          width: b.width,
          height: b.height,
          orientation: b.orientation
        },
        entryDistanceMeters,
        outOfServiceReason
      })
    })
  })

  return slots
}

export const INITIAL_MOCK_TICKETS: ParkingTicket[] = [
  {
    id: 'tkt-init-05',
    ticketNumber: 'TKT-2026-0005',
    token: 'tk_e05_cad',
    vehicleCategory: 'SEDAN',
    registrationNumber: 'TS-09-EA-1005',
    floorId: 'B1',
    zoneId: 'EAST',
    slotId: 'B1-E05',
    entryTime: new Date(Date.now() - 42 * 60 * 1000).toISOString(),
    parkedTime: new Date(Date.now() - 39 * 60 * 1000).toISOString(),
    feeAmount: 3.50,
    status: 'ACTIVE_PARKED',
    allocationReason: 'Standard bay on East Wall near INGRESO gate',
    qrUrl: '/customer/ticket/tk_e05_cad',
    paymentStatus: 'UNPAID'
  },
  {
    id: 'tkt-init-21',
    ticketNumber: 'TKT-2026-0021',
    token: 'tk_n21_cad',
    vehicleCategory: 'MIDSIZE_SUV',
    registrationNumber: 'KA-01-MJ-2021',
    floorId: 'B1',
    zoneId: 'NORTH',
    slotId: 'B1-N21',
    entryTime: new Date(Date.now() - 65 * 60 * 1000).toISOString(),
    parkedTime: new Date(Date.now() - 61 * 60 * 1000).toISOString(),
    feeAmount: 5.60,
    status: 'ACTIVE_PARKED',
    allocationReason: 'North Wall perimeter standard bay with clearance',
    qrUrl: '/customer/ticket/tk_n21_cad',
    paymentStatus: 'UNPAID'
  },
  {
    id: 'tkt-init-35',
    ticketNumber: 'TKT-2026-0035',
    token: 'tk_n35_cad',
    vehicleCategory: 'HATCHBACK',
    registrationNumber: 'MH-12-AB-3035',
    floorId: 'B1',
    zoneId: 'NORTH',
    slotId: 'B1-N35',
    entryTime: new Date(Date.now() - 88 * 60 * 1000).toISOString(),
    parkedTime: new Date(Date.now() - 84 * 60 * 1000).toISOString(),
    feeAmount: 3.50,
    status: 'ACTIVE_PARKED',
    allocationReason: 'North Wall compact/standard fit',
    qrUrl: '/customer/ticket/tk_n35_cad',
    paymentStatus: 'UNPAID'
  },
  {
    id: 'tkt-init-15',
    ticketNumber: 'TKT-2026-0015',
    token: 'tk_n15_res',
    vehicleCategory: 'SEDAN',
    registrationNumber: 'AP-09-EV-0015',
    floorId: 'B1',
    zoneId: 'NORTH',
    slotId: 'B1-N15',
    entryTime: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    feeAmount: 4.20,
    status: 'ACTIVE_RESERVED',
    allocationReason: 'Allocated via kiosk, approaching slot',
    qrUrl: '/customer/ticket/tk_n15_res',
    paymentStatus: 'UNPAID'
  }
]

export const INITIAL_MOCK_SESSIONS: ParkingSession[] = [
  {
    id: 'PS-10005',
    ticketId: 'tkt-init-05',
    token: 'tk_e05_cad',
    vehicleId: 'veh-005',
    registrationNumber: 'TS-09-EA-1005',
    vehicleCategory: 'SEDAN',
    allocatedSlotId: 'B1-E05',
    detectedSlotId: 'B1-E05',
    entryTimestamp: new Date(Date.now() - 42 * 60 * 1000).toISOString(),
    allocationTimestamp: new Date(Date.now() - 41 * 60 * 1000).toISOString(),
    approachingTimestamp: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
    parkingDetectedTimestamp: new Date(Date.now() - 39 * 60 * 1000).toISOString(),
    confirmationTimestamp: new Date(Date.now() - 39 * 60 * 1000).toISOString(),
    status: 'OCCUPIED_CONFIRMED',
    associatedCameraId: 'CAM-02',
    verificationConfidence: 98.4,
    timeline: [
      { id: 'ev-1', timestamp: new Date(Date.now() - 42 * 60 * 1000).toISOString(), state: 'ALLOCATED', description: 'Vehicle entered INGRESO gate and allocated Slot B1-E05', source: 'CAM-01' },
      { id: 'ev-2', timestamp: new Date(Date.now() - 40 * 60 * 1000).toISOString(), state: 'APPROACHING', description: 'Camera CAM-02 tracked vehicle approaching East Wall bay', source: 'CAM-02' },
      { id: 'ev-3', timestamp: new Date(Date.now() - 39 * 60 * 1000).toISOString(), state: 'OCCUPIED_CONFIRMED', description: 'License plate TS-09-EA-1005 matched session PS-10005. Occupancy confirmed.', source: 'CAM-02', confidence: 98.4 }
    ]
  },
  {
    id: 'PS-10021',
    ticketId: 'tkt-init-21',
    token: 'tk_n21_cad',
    vehicleId: 'veh-021',
    registrationNumber: 'KA-01-MJ-2021',
    vehicleCategory: 'MIDSIZE_SUV',
    allocatedSlotId: 'B1-N21',
    detectedSlotId: 'B1-N21',
    entryTimestamp: new Date(Date.now() - 65 * 60 * 1000).toISOString(),
    allocationTimestamp: new Date(Date.now() - 64 * 60 * 1000).toISOString(),
    approachingTimestamp: new Date(Date.now() - 62 * 60 * 1000).toISOString(),
    parkingDetectedTimestamp: new Date(Date.now() - 61 * 60 * 1000).toISOString(),
    confirmationTimestamp: new Date(Date.now() - 61 * 60 * 1000).toISOString(),
    status: 'OCCUPIED_CONFIRMED',
    associatedCameraId: 'CAM-03',
    verificationConfidence: 99.1,
    timeline: [
      { id: 'ev-1', timestamp: new Date(Date.now() - 65 * 60 * 1000).toISOString(), state: 'ALLOCATED', description: 'Vehicle entered INGRESO gate and allocated Slot B1-N21', source: 'CAM-01' },
      { id: 'ev-2', timestamp: new Date(Date.now() - 61 * 60 * 1000).toISOString(), state: 'OCCUPIED_CONFIRMED', description: 'License plate KA-01-MJ-2021 verified at bay B1-N21.', source: 'CAM-03', confidence: 99.1 }
    ]
  },
  {
    id: 'PS-10015',
    ticketId: 'tkt-init-15',
    token: 'tk_n15_res',
    vehicleId: 'veh-015',
    registrationNumber: 'AP-09-EV-0015',
    vehicleCategory: 'SEDAN',
    allocatedSlotId: 'B1-N15',
    entryTimestamp: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    allocationTimestamp: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    approachingTimestamp: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
    status: 'APPROACHING',
    associatedCameraId: 'CAM-03',
    verificationConfidence: 94.0,
    timeline: [
      { id: 'ev-1', timestamp: new Date(Date.now() - 5 * 60 * 1000).toISOString(), state: 'ALLOCATED', description: 'Vehicle entered INGRESO gate and allocated Slot B1-N15', source: 'CAM-01' },
      { id: 'ev-2', timestamp: new Date(Date.now() - 2 * 60 * 1000).toISOString(), state: 'APPROACHING', description: 'Vehicle navigating North lane towards Slot B1-N15', source: 'CAM-03' }
    ]
  }
]

export const INITIAL_MOCK_DEVICES: ParkingDevice[] = [
  {
    id: 'CAM-01',
    name: 'INGRESO Entry Gate ANPR Camera',
    type: 'ENTRY_CAMERA',
    floorId: 'ENTRY_GATE',
    locationName: 'South-East INGRESO Entrance Plaza',
    status: 'ONLINE',
    lastHeartbeat: new Date().toISOString(),
    firmwareVersion: 'v4.2.1-anpr',
    ipAddress: '192.168.10.15',
    metrics: { uptimePercentage: 99.9, latencyMs: 14, eventCountToday: 512 }
  },
  {
    id: 'CAM-02',
    name: 'East Aisle & Accessible Zone Camera',
    type: 'ESP32_CONTROLLER',
    floorId: 'B1',
    locationName: 'East Wall - Overhead Mount (Slots 1-8)',
    status: 'ONLINE',
    lastHeartbeat: new Date().toISOString(),
    firmwareVersion: 'v3.8.0',
    ipAddress: '192.168.10.18',
    metrics: { uptimePercentage: 99.7, latencyMs: 18, eventCountToday: 340 }
  },
  {
    id: 'CAM-03',
    name: 'North Driveway & Executive Zone Camera',
    type: 'ESP32_CONTROLLER',
    floorId: 'B1',
    locationName: 'North Ceiling Truss (Slots 9-37 & 90-111)',
    status: 'ONLINE',
    lastHeartbeat: new Date().toISOString(),
    firmwareVersion: 'v3.8.0',
    ipAddress: '192.168.10.21',
    metrics: { uptimePercentage: 100, latencyMs: 12, eventCountToday: 680 }
  },
  {
    id: 'CAM-04',
    name: 'South Driveway & SUV Zone Camera',
    type: 'ESP32_CONTROLLER',
    floorId: 'B1',
    locationName: 'South Ceiling Truss (Slots 48-89)',
    status: 'ONLINE',
    lastHeartbeat: new Date().toISOString(),
    firmwareVersion: 'v3.8.0',
    ipAddress: '192.168.10.24',
    metrics: { uptimePercentage: 99.4, latencyMs: 22, eventCountToday: 490 }
  },
  {
    id: 'CAM-05',
    name: 'West Aisle & Exit Corridor Camera',
    type: 'ESP32_CONTROLLER',
    floorId: 'B1',
    locationName: 'West Wall - Overhead Mount (Slots 38-47)',
    status: 'ONLINE',
    lastHeartbeat: new Date().toISOString(),
    firmwareVersion: 'v3.8.0',
    ipAddress: '192.168.10.27',
    metrics: { uptimePercentage: 99.8, latencyMs: 16, eventCountToday: 410 }
  },
  {
    id: 'CAM-06',
    name: 'SALIDA Exit Gate ANPR Camera',
    type: 'EXIT_CAMERA',
    floorId: 'EXIT_GATE',
    locationName: 'South-West SALIDA Exit Gate Plaza',
    status: 'ONLINE',
    lastHeartbeat: new Date().toISOString(),
    firmwareVersion: 'v4.2.1-anpr',
    ipAddress: '192.168.10.30',
    metrics: { uptimePercentage: 99.9, latencyMs: 15, eventCountToday: 480 }
  },
  {
    id: 'DEV-BAR-ENTRY-01',
    name: 'INGRESO High-Speed Boom Barrier',
    type: 'BOOM_BARRIER',
    floorId: 'ENTRY_GATE',
    locationName: 'Entry Gate Barrier Arm',
    status: 'ONLINE',
    lastHeartbeat: new Date().toISOString(),
    firmwareVersion: 'v2.1.0',
    ipAddress: '192.168.10.40',
    metrics: { uptimePercentage: 100, latencyMs: 6, eventCountToday: 512 }
  },
  {
    id: 'DEV-BAR-EXIT-01',
    name: 'SALIDA Automatic Boom Barrier',
    type: 'BOOM_BARRIER',
    floorId: 'EXIT_GATE',
    locationName: 'Exit Gate Barrier Arm',
    status: 'ONLINE',
    lastHeartbeat: new Date().toISOString(),
    firmwareVersion: 'v2.1.0',
    ipAddress: '192.168.10.42',
    metrics: { uptimePercentage: 100, latencyMs: 7, eventCountToday: 480 }
  }
]

export const INITIAL_CAMERA_EVENTS: CameraEvent[] = [
  {
    id: 'evt-01',
    cameraId: 'CAM-01',
    cameraName: 'INGRESO Entry Gate ANPR',
    eventType: 'PLATE_RECOGNIZED',
    detectedPlate: 'AP-09-EV-0015',
    confidence: 97.8,
    timestamp: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    processingStatus: 'PROCESSED',
    details: 'Incoming Sedan detected at INGRESO gate. Allocated Slot B1-N15.'
  },
  {
    id: 'evt-02',
    cameraId: 'CAM-02',
    cameraName: 'East Aisle Camera',
    eventType: 'OCCUPANCY_CONFIRMED',
    detectedPlate: 'TS-09-EA-1005',
    detectedSlotId: 'B1-E05',
    confidence: 98.4,
    timestamp: new Date(Date.now() - 39 * 60 * 1000).toISOString(),
    processingStatus: 'PROCESSED',
    details: 'Vehicle confirmed parked in Slot B1-E05. Plate matches active ticket.'
  },
  {
    id: 'evt-03',
    cameraId: 'CAM-03',
    cameraName: 'North Driveway Camera',
    eventType: 'OCCUPANCY_CONFIRMED',
    detectedPlate: 'KA-01-MJ-2021',
    detectedSlotId: 'B1-N21',
    confidence: 99.1,
    timestamp: new Date(Date.now() - 61 * 60 * 1000).toISOString(),
    processingStatus: 'PROCESSED',
    details: 'Vehicle confirmed parked in Slot B1-N21.'
  }
]
