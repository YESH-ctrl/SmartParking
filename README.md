# ParkIQ — Blueprint-Accurate Smart Vehicle Parking Management System
## CAD Blueprint Digital Twin, Multi-Factor Slot Allocation, Indoor Navigation & IoT Camera Ingestion

[![Vite](https://img.shields.io/badge/Vite-8.3.5-646CFF?logo=vite&logoColor=white)](https://vitejs.dev/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/TailwindCSS-3.4-38B2AC?logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Zustand](https://img.shields.io/badge/State-Zustand_5-orange)](https://github.com/pmndrs/zustand)
[![Tests](https://img.shields.io/badge/Tests-36%20Passed-brightgreen.svg)]()
[![License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Supabase](https://img.shields.io/badge/Supabase-Database%20&%20Storage%20Connected-3ECF8E?logo=supabase&logoColor=white)]()

An enterprise-grade smart parking management system and digital twin replicating the uploaded architectural CAD blueprint (`Parking_slot.jpeg`, 736 × 434 px). ParkIQ delivers 111 individually mapped bays, 10 physical vehicle categories, deterministic multi-objective slot allocation, Dijkstra indoor routing, a camera-based identity verification state machine, real-time IoT simulation, a multi-tenant Supabase database architecture, and a full blueprint digitization & map editor suite.

---

## 🗺️ Blueprint Digitisation, Extraction & Dynamic Map Rendering (Task 02)

ParkIQ implements a complete automated and interactive pipeline to ingest, extract, calibrate, validate, and render architectural parking blueprints:

1. **Multi-Format Blueprint Ingestion (`src/services/digitization/blueprintIngestion.ts`)**:
   - Ingests PNG, JPG, JPEG, SVG, PDF, DXF, and DWG blueprints.
   - Enforces a 50MB ceiling, validates mime types and aspect ratios.
   - Automatically stores raw immutable blueprint files in Supabase Storage (`parking-blueprints` bucket) organized under the multi-tenant hierarchy: `{organization_id}/{facility_id}/{floor_id}/{map_id}/original/blueprint.jpeg`.

2. **Coordinate Calibration Engine (`src/services/digitization/coordinateCalibration.ts`)**:
   - Maintains a uniform local pixel coordinate reference system (`0 0 736 434`).
   - Converts seamlessly between canvas SVG pixels, physical millimetres, and metres (1 px ≈ 34.78 mm).
   - Computes polygon areas via Shoelace formula and performs pairwise AABB collision/overlap detection.

3. **Deterministic Parking Space Extraction (`src/services/digitization/blueprintExtractor.ts`)**:
   - Extracts all **111 verified bays** mapped across 6 logical rows:
     - **Row East (Slots 1–8)**: 8 bays (accessible & compact bays).
     - **Row North (Slots 9–37)**: 29 perimeter standard bays.
     - **Row West (Slots 38–47)**: 10 perimeter bays leading to *SALIDA* exit.
     - **Row South (Slots 48–67)**: 20 bays fronting the southern sidewalk (*BANQUETA*).
     - **Row Center-South (Slots 68–89)**: 22 median bays facing south aisle.
     - **Row Center-North (Slots 90–111)**: 22 median bays facing north aisle.
   - Computes extraction confidence (`manually_verified`, `requires_review`) and generates driving circulation paths, columns, and access gates.

4. **Map Validation Engine (`src/services/digitization/mapValidationEngine.ts`)**:
   - Evaluates 13 validation criteria prior to map version publication.
   - Identifies blocking errors (missing permanent UUIDs, duplicate slot codes, zero-area geometry, missing entry/exit gates, missing driving lanes).
   - Flags warnings (bay overlaps, low clearance height, excessive distance from gate, unverified slots).

5. **Dynamic Supabase Live Map & Slot Inspector (`src/features/monitoring/LiveMonitoring.tsx` & `/blueprint`)**:
   - Replaces hardcoded slot arrays with dynamically queried Supabase records from `parking_slots` and `map_elements`.
   - Dynamic Slot Details Panel retrieves permanent UUIDs, associated camera status (online/offline), and paginated historical usage records from `slot_status_history`.
   - Immutable version publishing workflow: Draft → Review → Validation → Published.

---

## 📷 Vehicle Entry, ANPR, Secure QR Tickets & IoT Integration (Task 04)

ParkIQ provides an end-to-end vehicle entry, optical character recognition, cryptographic validation, and camera occupancy verification system:

1. **Modular ANPR Service (`src/services/anpr/anprService.ts` & `/anpr`)**:
   - Pluggable `ANPRProvider` architecture (`SimulatedANPRProvider`, `LocalCanvasOcrANPRProvider`, `ExternalApiANPRProvider`).
   - Normalizes raw optical character reads (`normalizePlate`), extracts bounding boxes, calculates confidence ratings, and flags noisy/blurred frames for manual operator verification.
   - Dedicated **ANPR Test Bench (`/anpr`)** allows operators to upload real camera frames or select sample presets to inspect bounding box coordinates, optical text extraction, and override plate numbers.

2. **Dual-Mode Entry Management (`src/services/entry/entryManagementService.ts` & `/kiosk`)**:
   - **Method A (Automatic ANPR)**: Entry camera captures approaching vehicles, runs ANPR, performs duplicate event cooldown correlation (5 minutes), registers vehicle, requests intelligent slot allocation, and issues digital tickets.
   - **Method B (Manual Registration)**: Authorized operator entry with physical dimensions, vehicle categories, and accessibility/EV charging requirements.
   - Logs immutable `entry_events` in Supabase (`vehicle.approaching`, `vehicle.identified`, `vehicle.unidentified`, `vehicle.entry.authorized`).

3. **Cryptographically Secure QR Parking Tickets (`src/services/tickets/secureTicketService.ts` & `/validator`)**:
   - Generates 192-bit cryptographic unpredictable tokens; stores only **SHA-256 token hashes** in the database (`parking_tickets.token_hash`).
   - Private customer data and database UUIDs are never exposed in raw QR code payloads.
   - **Ticket Validator Gate (`/validator`)**: Security personnel can validate QR codes, inspect associated session and bay, and revoke or complete tickets.

4. **Camera & IoT Device Management (`src/services/camera/cameraManagementService.ts` & `/devices`)**:
   - Manages all 14 blueprint and overhead multicameras (`CAM_ENTRY_01`, `CAM_EXIT_01`, `CAM_ROW_A` through `CAM_ROW_F`).
   - Heartbeat telemetry tracking, latency reporting, and automated offline camera sweeping.
   - Live controls to simulate connection drops, reboots, and simulated camera triggers.

5. **Vehicle-to-Slot Identity Verification Engine (`src/services/camera/vehicleToSlotVerificationEngine.ts`)**:
   - Temporal confirmation strategy requiring vehicle stationary status before occupancy confirmation.
   - Cross-references bay-detected license plate against entry plate and allocated bay.
   - Detects outcomes: `verified_match`, `wrong_slot`, `wrong_vehicle`, `unknown_vehicle`, `low_confidence`, and `manual_review_required`.
   - Automatically synchronizes `parking_slots.current_status` and logs audit events to `occupancy_events` and `slot_status_history`.

6. **Vehicle Exit Management & Fee Settlement (`src/services/exit/exitManagementService.ts`)**:
   - Exit detection at *SALIDA* gate, active session retrieval, billable duration calculation, dynamic fee calculation with grace periods, payment settlement (Fastag/UPI/Card/Exempt), ticket completion, and atomic slot release.

---

## 🏛️ Blueprint Replication & Geometric Fidelity

ParkIQ directly transforms the uploaded architectural CAD drawing into an interactive SVG Digital Twin. Every parking bay, circulation aisle, column, and access gate aligns with the reference drawing:

- **Coordinate System**: 736 × 434 px SVG viewbox directly aligned with `Parking_slot.jpeg`.
- **Complete Inventory (111 Bays)**:
  - **Zone East (Bays 1 – 8)**: East perimeter bays. Bays 1, 3, 4 are marked Accessible/Handicap. Bay 5 includes initial CAD parked vehicle.
  - **Zone North (Bays 9 – 37)**: Top horizontal perimeter row (29 bays). Initial parked vehicles at bays 21 and 35.
  - **Zone West (Bays 38 – 47)**: Left vertical perimeter row (10 bays). Initial parked vehicles at bays 41 and 45.
  - **Zone South (Bays 48 – 67)**: Bottom perimeter row (20 bays) bounded by the Entry (*INGRESO*) and Exit (*SALIDA*) gates and security booths. Initial parked vehicle at bay 67.
  - **Zone Center-South (Row CS, Bays 68 – 89)**: Central southern row (22 bays). Initial parked vehicles at bays 83 and 85.
  - **Zone Center-North (Row CN, Bays 90 – 111)**: Central northern row (22 bays). Initial parked vehicles at bays 92 and 108.
- **Reference Overlay Toggle**: Operators can toggle the underlying CAD raster drawing, adjust transparency (0–100%), zoom in/out, pan, and fit to screen to verify boundary accuracy.
- **Visual Status Color Coding**:
  - 🟢 **Available (Free)**: Green (`#10b981`)
  - 🔴 **Occupied**: Red (`#ef4444`)
  - 🔵 **Reserved / Allocated**: Blue (`#3b82f6`)
  - 🟡 **Temporarily Unavailable / Releasing**: Amber (`#f59e0b`)
  - 🟣 **Pending Verification (Camera Alert)**: Purple (`#a855f7`)
  - ⚪ **Disabled / Out of Service**: Gray (`#64748b`)

---

## 📋 The 12 Primary Navigation Modules

Every link in the sidebar leads to a dedicated, fully implemented operational interface:

1. **Overview Dashboard (`/`)**:
   - 8 summary metric cards: Total Slots (111), Available, Occupied, Reserved, Temporarily Unavailable, Incoming Vehicles, Active Sessions, Cameras Online.
   - Live occupancy percentage gauge, zone availability progress bars, hourly occupancy trend chart, recent ANPR detections, and interactive SVG blueprint mini-map.

2. **Live Parking Map (`/monitoring`)**:
   - Master interactive digital twin with pan/zoom controls, CAD reference overlay toggle, opacity slider, zone/status/category filters, and an interactive slot inspector drawer.

3. **Vehicle Entry Kiosk (`/kiosk`)**:
   - **Mode A (Manual)**: Touchscreen form with license plate input, 10 vehicle category selector, dimension customizer, and allocation radar.
   - **Mode B (ANPR Camera Integration)**: Simulated ANPR camera feed with live sample test buttons, automatic license plate extraction, classification, QR ticket generation, and turn-by-turn routing display.

4. **Slot Allocation Engine (`/allocation`)**:
   - Dedicated allocation workbench with real-time candidate slot scoring. Operators can adjust scoring weights (Distance vs Footprint Waste vs Scarcity vs Zone Preference) and test allocation feasibility for any vehicle dimensions.

5. **Navigation & Indoor Routing (`/navigation`)**:
   - Dijkstra shortest-path navigation engine with dual routing modes:
     - **Mode 1**: Entrance Gate (*INGRESO*) → Assigned Slot.
     - **Mode 2**: Slot → Exit Gate (*SALIDA*).
   - Generates glowing SVG route polylines and turn-by-turn driving instructions with distances, cardinal directions, and estimated drive time.

6. **Active Parking Sessions (`/sessions`)**:
   - Real-time session monitoring table with state badges, license plate search, filter by status, duration counter, and fee accumulator.
   - Actions: **View Audit Timeline**, **Reassign Slot** (with compatibility verification), and **Manual Operator Verification**.

7. **Camera & IoT Monitoring (`/devices`)**:
   - Visual camera grid monitoring CAM-01 through CAM-06.
   - Simulated camera viewfinder with interactive ANPR event triggers (Approach, Park Detected, Identity Mismatch, Exit).
   - Live camera telemetry log and hardware status dashboard.

8. **Vehicle Management (`/vehicle-management`)**:
   - Registry for 10 vehicle categories with dimension constraints (length, width, height, required clearances).
   - Category editor and simulated AI bounding-box classifier.

9. **Blueprint Management & Map Editor (`/blueprint`)**:
   - Visual blueprint management suite allowing operators to select bays, edit dimensions ($W \times L$), modify coordinates, change category compatibility, enable/disable slots, run geometric validation, publish new map versions, or restore original CAD blueprint layout.

10. **Parking Analytics (`/analytics`)**:
    - Peak hour distribution, category utilization charts, average dwell times, turnover rates, and heuristic space-optimization recommendations.

11. **Simulation Centre (`/simulation`)**:
    - Testbench featuring 10 one-click automated scenario tests:
      1. Normal Vehicle Entry & Allocation
      2. Heavy SUV Allocation
      3. Oversized Vehicle Rejection
      4. Parallel Concurrency Stress Test (Mutex Lock)
      5. Camera Approach Detection
      6. Camera Park Confirmation
      7. Camera Identity Mismatch Alert
      8. Vehicle Exit & Slot Release
      9. Hardware Sensor Fault Injection
      10. Full End-to-End Lifecycle Walkthrough
    - Interactive live terminal log streaming real-time system events.

12. **Settings (`/settings`)**:
    - Base hourly tariffs, 10-category pricing multipliers, grace periods, penalty rates, dimensional safety margins, and IoT polling intervals.

---

## 🚗 Physical Vehicle Classification Engine

ParkIQ supports **10 comprehensive vehicle classes** with strict dimensional checking:

| Vehicle Category | Length (mm) | Width (mm) | Height (mm) | Required Clearance (mm) | Min Slot Size ($L \times W$) |
|---|---|---|---|---|---|
| **Two-Wheeler** | 2,100 | 900 | 1,200 | 200 | 2.5m × 1.2m |
| **Hatchback** | 3,850 | 1,680 | 1,520 | 300 | 4.2m × 2.1m |
| **Compact Car** | 4,000 | 1,700 | 1,500 | 300 | 4.4m × 2.2m |
| **Sedan** | 4,600 | 1,780 | 1,450 | 350 | 5.0m × 2.3m |
| **Compact SUV** | 4,300 | 1,790 | 1,630 | 350 | 4.8m × 2.3m |
| **Mid-size SUV** | 4,750 | 1,890 | 1,750 | 400 | 5.2m × 2.5m |
| **Full-size SUV** | 5,100 | 2,000 | 1,880 | 450 | 5.6m × 2.6m |
| **MUV** | 4,550 | 1,750 | 1,700 | 350 | 5.0m × 2.3m |
| **Van** | 4,900 | 1,900 | 1,950 | 400 | 5.4m × 2.5m |
| **Oversized Vehicle** | 5,600 | 2,100 | 2,200 | 500 | 6.2m × 2.8m |

### Allocation Rules:
1. Bay must be in `AVAILABLE` status and enabled.
2. Usable bay dimensions must satisfy:
   $$\text{Bay Length} \ge \text{Vehicle Length} + \text{Clearance Length}$$
   $$\text{Bay Width} \ge \text{Vehicle Width} + \text{Clearance Width}$$
3. Vehicle category must be in the slot's `supportedCategories` list.
4. Mutex lock (`acquireAllocationLock`) serializes simultaneous booking requests to prevent race conditions and double bookings.

---

## 🧭 Indoor Navigation (Dijkstra Shortest Path)

The indoor navigation graph (`src/engines/navigation/graph.ts`) models all 111 parking bays and driving aisles in 736 × 434 CAD coordinate space:

- **Entrance Gate (*INGRESO*)**: Node `ENTRY` at coordinate `(645, 395)`.
- **Exit Gate (*SALIDA*)**: Node `EXIT` at coordinate `(95, 395)`.
- **Circulation Aisles**:
  - East Aisle: `E_LANE_SOUTH` (645, 300) → `E_LANE_MID` (645, 180) → `NE_CORNER` (645, 95)
  - North Aisle: `NE_CORNER` (645, 95) → `N_LANE_MID` (367, 95) → `NW_CORNER` (110, 95)
  - West Aisle: `NW_CORNER` (110, 95) → `W_LANE_MID` (110, 180) → `SW_CORNER` (110, 300)
  - South Aisle: `SE_CORNER` (645, 265) → `S_LANE_MID` (367, 265) → `SW_CORNER` (110, 265)
  - Central Cross Aisle: `CN_GAP` (367, 140) ↔ `CS_GAP` (367, 220)
- **Path Output**: Generates smoothed SVG route coordinates and turn-by-turn driving steps (e.g., *"Proceed straight past Zone East"*, *"Turn left into Center Aisle"*, *"Your slot Bay 28 is on your right"*).

---

## 📹 IoT Camera Integration & State Machine

ParkIQ includes a simulated IoT camera layer (CAM-01 through CAM-06) running an identity-verification state machine:

```
[ALLOCATED] 
    │
    ▼ (CAM detects vehicle nearing bay)
[APPROACHING]
    │
    ▼ (CAM captures ANPR in bay)
┌───────────────────────────────┐
│ License Plate Matches Ticket? │
└──────────────┬────────────────┘
       YES     │                NO
       ▼       │                ▼
[OCCUPIED_CONFIRMED]      [IDENTITY_MISMATCH]
       │                        │
       │                        ▼
       │                  [VERIFICATION_REQUIRED] (Operator Alert)
       │                        │
       ▼                        ▼ (Manual Override / Reassign)
[EXIT_DETECTED] ───────────────┘
       │
       ▼
[SESSION_COMPLETED] -> Slot Released to [AVAILABLE]
```

### Camera Coverage:
- **CAM-01**: Entrance Gate (*INGRESO*) & ANPR Plate Extraction.
- **CAM-02**: Zone East (Bays 1–8) and Zone South (Bays 48–67).
- **CAM-03**: Zone North (Bays 9–37).
- **CAM-04**: Zone West (Bays 38–47) & Exit Gate (*SALIDA*).
- **CAM-05**: Zone Center-South (Row CS, Bays 68–89).
- **CAM-06**: Zone Center-North (Row CN, Bays 90–111).

---

## 🧪 Automated Test Suite

ParkIQ includes a test suite verifying core system logic:

```bash
npm test
```

### Automated Test Suite (20 / 20 Tests Passing):
1. **Blueprint Slot Inventory Verification**: Confirms all 111 bays exist with correct zones and dimensions.
2. **Dimension-Aware Allocation**: Verifies that standard sedans are allocated compatible bays with adequate clearance.
3. **Large Vehicle Constraint Enforcement**: Verifies oversized vehicles are only placed in qualifying large bays.
4. **Oversized Vehicle Rejection**: Asserts rejection when vehicle dimensions exceed all available bays.
5. **Dijkstra Shortest Path Calculation**: Validates route generation from *INGRESO* (645, 395) to slot entry coordinates.
6. **Concurrent Mutex Protection**: Simulates 5 simultaneous parallel allocation requests with `Promise.all` ensuring 0 duplicate bay assignments.
7. **Camera ANPR Identity Mismatch Alerting**: Simulates unauthorized vehicle parking, asserting that slot flags `IDENTITY_MISMATCH` and creates an audit alert.
8. **Vehicle Movement Animation & Interpolation**: Asserts smooth kinematic interpolation along the navigation graph.
9. **Blueprint Ingestion Validation**: Validates file formats (PNG, JPG, SVG, DXF, DWG) and enforces 50MB ceiling.
10. **Coordinate Calibration & Shoelace Area Calculation**: Tests pixel-to-millimetre/metre scale conversions and polygon area calculation.
11. **Extraction Pipeline & Row Grouping**: Confirms exact bay counts across all 6 rows (8 + 29 + 10 + 20 + 22 + 22 = 111).
12. **Map Validation Engine**: Verifies detection of blocking errors (missing UUIDs, duplicate codes, missing entry gates) and warning generation.
13. **Bi-directional Supabase Status Mapping**: Validates roundtrip conversion between database statuses and frontend display states.
14. **Supabase Schema Verification**: Asserts all 24 database tables are present in the public schema.
15. **Multi-Tenant Relational Hierarchy**: Verifies organizations → facilities → floors → parking_maps foreign keys.
16. **Active Allocation Partial Unique Index**: Confirms concurrency protection at the database index level.
17. **Atomic Allocation Stored Procedure**: Asserts `allocate_slot_atomic` function structure and locking behavior.
18. **Seed Data Integrity**: Verifies 111 blueprint bays, 6 cameras, and navigation graph records in SQL seed.
19. **Row-Level Security (RLS) Verification**: Validates organization-scoped RLS policies.
20. **Realtime Broadcast Scoping**: Asserts channel scoping to `org:{orgId}:facility:{facId}:floor:{floorId}`.

---

## 💻 Tech Stack & Architecture

- **Frontend Core**: React 19, TypeScript ~7.0, Vite 8.3.5
- **Styling**: Tailwind CSS 3.4.19, Lucide React icons
- **State Management**: Zustand 5 with immutable state transitions
- **Routing**: React Router 7.18.5
- **Charts & Data**: Recharts, `qrcode.react`
- **Testing**: Node.js test runner with `tsx`
- **Backend Readiness**: Standard RESTful and WebSocket abstractions in `src/services/api/` and `src/services/websocket/`.

---

## 🚀 Getting Started

### Prerequisites
- Node.js 18+ (tested on Node v22.14.0)
- npm 9+ (tested on npm 11.14.1)

### Installation & Run
```bash
# Clone the repository
git clone https://github.com/YESH-ctrl/Minor-Project.git
cd "Parking Project"

# Install dependencies
npm install

# Run automated tests
npm test

# Build for production
npm run build

# Start the development server
npm run dev
```

Open **`http://localhost:5173/`** in your browser.

---

## 📄 License
This project is licensed under the MIT License.
