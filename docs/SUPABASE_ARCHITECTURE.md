# ParkIQ — Scalable Supabase Database Architecture
## Production-Grade PostgreSQL Schema, Atomic Allocation & Realtime Broadcast

---

## 1. System Architecture & Multi-Tenant Hierarchy

ParkIQ's database architecture is built for multi-tenancy, high scalability, and strict geometric independence:
```
Organization (Retail Group)
    └── Facility (Shopping Mall)
            └── Floor (Basement / Level)
                    └── Parking Map
                            └── Map Version (Draft / Published)
                                    ├── Map Elements (Independent SVG Geometry)
                                    └── Navigation Graph (Nodes & Edges)
                                              ▲
                                              │ (Linked via permanent UUID)
                                              ▼
                                    Parking Slots Inventory (Permanent identity)
```

```mermaid
erDiagram
    ORGANIZATIONS ||--o{ FACILITIES : owns
    ORGANIZATIONS ||--o{ ORGANIZATION_MEMBERS : has
    FACILITIES ||--o{ FLOORS : contains
    FLOORS ||--o{ PARKING_MAPS : has
    PARKING_MAPS ||--o{ MAP_VERSIONS : tracks
    MAP_VERSIONS ||--o{ MAP_ELEMENTS : renders
    MAP_VERSIONS ||--o{ NAVIGATION_NODES : routes
    MAP_VERSIONS ||--o{ NAVIGATION_EDGES : connects
    FLOORS ||--o{ PARKING_SLOTS : inventories
    MAP_ELEMENTS }o--|| PARKING_SLOTS : references
    ORGANIZATIONS ||--o{ VEHICLES : registers
    VEHICLE_CATEGORIES ||--o{ VEHICLES : classifies
    FACILITIES ||--o{ PARKING_SESSIONS : hosts
    VEHICLES ||--o{ PARKING_SESSIONS : enters
    PARKING_SESSIONS ||--o{ SLOT_ALLOCATIONS : assigns
    PARKING_SLOTS ||--o{ SLOT_ALLOCATIONS : locks
    PARKING_SLOTS ||--o{ SLOT_STATUS_HISTORY : audits
    PARKING_SLOTS ||--o{ OCCUPANCY_EVENTS : logs
    PARKING_SESSIONS ||--o{ TRANSACTIONS : bills
    TRANSACTIONS ||--o{ PAYMENTS : settles
    FACILITIES ||--o{ CAMERAS : mounts
    CAMERAS ||--o{ CAMERA_SLOT_ASSOCIATIONS : monitors
    CAMERAS ||--o{ CAMERA_EVENTS : captures
    CAMERA_EVENTS ||--o{ VEHICLE_DETECTIONS : recognizes
```

---

## 2. Table Catalog (23 Production Relational Tables)

| Domain | Table Name | Purpose & Primary Keys | Constraints & Indexes |
|---|---|---|---|
| **Multi-Tenancy** | `organizations` | Root tenant entity (e.g. XYZ Retail Group) | Unique `slug` |
| | `organization_members` | Auth users with RBAC: `owner`, `admin`, `operator`, `viewer` | `UNIQUE(organization_id, user_id)` |
| | `facilities` | Individual shopping malls / physical properties | `UNIQUE(organization_id, facility_code)` |
| | `floors` | Parking levels with clearance heights | `UNIQUE(facility_id, floor_number)` |
| **Maps & Geometry** | `parking_maps` | Logical floor map container | `UNIQUE(floor_id, map_code)` |
| | `map_versions` | Versioned CAD blueprints with calibration metadata | Status: `draft` $\to$ `published` $\to$ `archived` |
| | `map_elements` | Independent SVG geometric primitives (slots, aisles, curbs, gates) | `element_type` check, indexed by version |
| **Slot Inventory** | `parking_slots` | Permanent slot records with mm dimensions & categories | `UNIQUE(floor_id, slot_code)`, indexed by status |
| **Vehicles & Sessions** | `vehicle_categories` | 10 physical classes (Two-Wheeler to Oversized) | Dimension defaults & tariff multipliers |
| | `vehicles` | Vehicle registry with physical dimensions in mm | `UNIQUE(organization_id, registration_number)` |
| | `parking_sessions` | Active and historical parking stays | State machine: `created` $\to$ `completed` |
| **Allocation & Auditing** | `slot_allocations` | Immutable ledger of all bay reservations | **Partial Unique Index**: at most 1 active reservation per slot |
| | `slot_status_history` | Audit log of every slot status transition | Historical preservation (never deleted) |
| | `occupancy_events` | Raw physical sensor/camera occupancy events | `idempotency_key` unique constraint |
| **Billing & Payments** | `transactions` | Financial charges, refunds, and adjustments | Unique `reference_number` |
| | `payments` | Gateway payments (FASTAG, UPI, CARD, CASH) | Multi-attempt tracking |
| **Camera & IoT** | `cameras` | ANPR cameras (CAM-01 to CAM-06) | Unique `(facility_id, camera_code)` |
| | `camera_slot_associations` | FOV coverage mapping cameras to slots | Active status toggle |
| | `camera_events` | Ingested camera telemetry | `idempotency_key` deduplication |
| | `vehicle_detections` | Plate reads with OCR confidence % | Verification status check |
| **Navigation** | `navigation_nodes` | Graph vertices (gates, aisles, elevators) | `PRIMARY KEY (map_version_id, id)` |
| | `navigation_edges` | Graph edges with metric distance & direction | One-way and enabled toggles |
| **Compliance** | `audit_logs` | System modifications by actors | Full JSON before/after snapshots |

---

## 3. Concurrency Protection & Transactional Atomic Allocation

To guarantee zero double-bookings under heavy concurrent arrival loads, ParkIQ implements a **two-tier mutex protection**:

### Tier 1: Partial Unique Index
```sql
CREATE UNIQUE INDEX unique_active_slot_allocation 
    ON slot_allocations (parking_slot_id) 
    WHERE allocation_status = 'active';
```
PostgreSQL's engine physically rejects any concurrent `INSERT` attempting to allocate an already allocated bay.

### Tier 2: Atomic Stored Procedure (`allocate_slot_atomic`)
The PostgreSQL stored procedure executes inside an isolated transaction:
1. Validates the parking session state.
2. Selects candidate bays using row-level locking:
   ```sql
   SELECT s.* INTO v_slot
   FROM parking_slots s
   WHERE s.facility_id = p_facility_id
     AND s.floor_id = p_floor_id
     AND s.is_enabled = true
     AND s.current_status = 'available'
     AND s.length_mm >= (p_length_mm + 300)
     AND s.width_mm >= (p_width_mm + 300)
     AND s.height_clearance_mm >= (p_height_mm + 150)
   ORDER BY 
       ((s.length_mm * s.width_mm) - (p_length_mm * p_width_mm)) ASC,
       s.entry_distance_meters ASC
   LIMIT 1
   FOR UPDATE SKIP LOCKED;
   ```
3. Creates the active allocation record.
4. Updates slot status to `allocated` and increments `state_version`.
5. Updates session status to `allocated`.
6. Writes to `slot_status_history`.
7. Returns allocation metadata.

---

## 4. Realtime Broadcast Architecture

Rather than database-wide polling, the client subscribes to private scoped channels:

### Channel Topology
`org:{organization_id}:facility:{facility_id}:floor:{floor_id}`

### Broadcast Events
- `parking.slot.updated`: Bay status changes (Green, Red, Blue, Yellow, Purple).
- `parking.slot.allocated`: Vehicle assigned to bay.
- `parking.slot.occupied`: Camera confirmed arrival.
- `parking.slot.released`: Vehicle exited; bay available.
- `camera.event.received`: ANPR plate detection.

### Frontend Synchronization Flow
1. Fetch authoritative initial snapshot from `parking_slots` and `map_elements`.
2. Connect to the scoped Realtime Broadcast channel.
3. Apply subsequent state updates checking `state_version` to prevent out-of-order race conditions.
4. Auto-reconnect and refetch on network interruption.

---

## 5. Deployment & Execution Instructions

### Method A: Execute in Supabase Dashboard (Recommended)
1. Open your Supabase Project: **`https://supabase.com/dashboard/project/ilubuplvenvebygvpyep`**.
2. Click **SQL Editor** in the left sidebar.
3. Click **New Query**.
4. Open the generated file: [supabase/full_schema_and_seed.sql](file:///c:/Users/yeswa/Desktop/Parking%20Project/supabase/full_schema_and_seed.sql).
5. Copy the contents, paste into the SQL Editor, and click **Run**.
6. All 23 tables, indexes, views, stored procedures, RLS policies, and the complete 111-bay inventory will be created and seeded.

### Method B: Automated CLI Deployment Script
Run the automated deployment script with your database password:
```bash
node scripts/deploy_db.mjs <YOUR_DATABASE_PASSWORD>
```
Or set `SUPABASE_DB_PASSWORD` in `.env` and run:
```bash
node scripts/deploy_db.mjs
```

---

## 6. Verification & Automated Test Results

The test suite validates schema integrity, multi-tenant hierarchy, RLS security, and real-time mapping:

```bash
npm test
```

### Test Results
```
TAP version 13
ok 1 - 1. Blueprint CAD Layout Verification - Exactly 111 Slots with Unique IDs
ok 2 - 2. Physical Dimensional Compatibility Engine Verification
ok 3 - 3. Allocation Engine - Optimal Snug Fit & Scarcity Scoring
ok 4 - 4. Concurrency Protection Mutex Lock - Parallel Race Prevention
ok 5 - 5. Indoor Dijkstra Navigation Graph - Path from INGRESO Gate to Target Bay
ok 6 - 6. Vehicle-to-Slot Identity Verification & Mismatch Alert Detection
ok 7 - 7. End-to-End State Machine Transition Verification
ok 8 - 8. Vehicle Movement Animation & Path Interpolation along Navigation Graph
ok 9 - 1. Supabase Migration Schema Verification - All Required Tables Present
ok 10 - 2. Multi-Tenant Relational Hierarchy & Foreign Keys Verification
ok 11 - 3. Concurrency Protection - Partial Unique Index for Active Slot Allocation
ok 12 - 4. Atomic Allocation Transactional Stored Procedure Verification
ok 13 - 5. Seed Data Verification - 111 Verified Blueprint Bays from CAD
ok 14 - 6. Row-Level Security (RLS) Policies Verification
ok 15 - 7. Realtime Channel Scoping & State Mapping Verification
1..15
# tests 15 | pass 15 | fail 0 | duration_ms 662.6
```

