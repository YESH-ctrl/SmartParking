# DATA FLOW ARCHITECTURE

## 1. End-to-End Vehicle Lifecycle Data Flow

The following sequence outlines how data flows across Frontend, Backend Services, Pure Algorithms, and Supabase PostgreSQL.

```mermaid
sequenceDiagram
    autonumber
    actor Driver as Driver / ANPR Camera
    participant UI as Frontend (React / Kiosk)
    participant Svc as Backend Business Service
    participant Algo as Pure Algorithm Engine
    participant DB as Supabase PostgreSQL

    %% Step 1: Vehicle Entry
    Driver->>UI: Approaches Ingreso Entry Gate (ANPR Scan)
    UI->>Svc: POST /api/v1/entries (plate, category, dimensions)
    Svc->>DB: INSERT INTO vehicles ... ON CONFLICT RETURNING id
    DB-->>Svc: Persisted vehicle UUID & timestamp

    %% Step 2: Allocation & Scoring
    Svc->>DB: Query available slots for Floor B1
    DB-->>Svc: 111 CAD Candidate Bays
    Svc->>Algo: AllocationEngine.evaluate(vehicleDims, candidates)
    Algo->>Algo: Validate envelope & check door buffer (lateral clearance)
    Algo->>Algo: Calculate multi-objective score (Snug fit + Proximity - Scarcity)
    Algo-->>Svc: Best slot chosen (e.g. B1-CN100, Score 94.5)

    %% Step 3: Atomic Database Reservation
    Svc->>DB: CALL allocate_slot_atomic(vehicle_id, slot_id, session_id)
    Note over DB: PostgreSQL executes atomic lock;<br/>Enforces partial unique index mutex.
    DB-->>Svc: Success: Slot status -> 'allocated', session -> 'allocated'

    %% Step 4: Route Guidance & QR Ticket
    Svc->>Algo: Dijkstra Navigation Graph (Start Gate -> Target Bay)
    Algo-->>Svc: Waypoint coordinates & turn-by-turn steps
    Svc->>DB: INSERT INTO parking_tickets (qr_hash, token, fee_rule)
    DB-->>Svc: Ticket ID & QR Token
    Svc-->>UI: Complete Allocation Decision + Ticket Pass
    UI-->>Driver: Displays QR Ticket & Driving Path on Mobile Pass

    %% Step 5: Overhead Sensor Confirmation
    Driver->>UI: Vehicle arrives at Bay B1-CN100
    UI->>Svc: Ingest Overhead Camera Event (Plate match)
    Svc->>DB: UPDATE parking_slots SET current_status = 'occupied'
    Svc->>DB: UPDATE parking_sessions SET session_status = 'occupied_confirmed'
    DB-->>UI: Realtime Subscription: Map slot turns RED
```

---

## 2. Key Data Flow Guarantees

1. **Single Source of Truth:** The frontend never modifies local slot availability in isolation. All state changes originate from PostgreSQL.
2. **Concurrency Mutex Protection:** If two vehicles request the exact same bay concurrently, PostgreSQL rejects the second transaction with error code `23505` (`unique_violation`), triggering an immediate automatic recalculation for the runner-up slot.
3. **Audit Trail Persistence:** Every state change logs an immutable entry into `occupancy_events` and `audit_logs` with microsecond-precision timestamps.

