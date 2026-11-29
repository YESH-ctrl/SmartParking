# API REFERENCE & REQUEST/RESPONSE CONTRACTS

**API Root:** `/api/v1`  
**Communication Protocol:** HTTPS / JSON & Supabase Direct RPC  
**Database Source:** Supabase PostgreSQL

---

## 1. Health & Database Diagnostic Endpoints

### `GET /api/v1/health`
Checks backend and Supabase connectivity.
- **Request:** None
- **Response Schema:**
```json
{
  "connected": true,
  "databaseStatus": "HEALTHY",
  "latencyMs": 28,
  "lastChecked": "2026-11-15T01:20:00.000Z",
  "projectUrl": "https://ilubuplvenvebygvpyep.supabase.co",
  "environment": "DEVELOPMENT"
}
```

### `GET /api/v1/inspector/counts`
Retrieves live exact table row counts directly from PostgreSQL.
- **Response Schema:**
```json
[
  { "table": "organizations", "label": "Organizations", "count": 1, "status": "CONNECTED" },
  { "table": "parking_slots", "label": "Parking Slots", "count": 111, "status": "CONNECTED" },
  { "table": "vehicles", "label": "Registered Vehicles", "count": 6, "status": "CONNECTED" }
]
```

---

## 2. Vehicle Management Endpoints

### `POST /api/v1/vehicles`
Registers or updates a vehicle profile.
- **Request Body:**
```json
{
  "organizationId": "00000000-0000-0000-0000-000000000001",
  "registrationNumber": "SIM-SED-001",
  "categoryId": "sedan",
  "lengthMm": 4600,
  "widthMm": 1780,
  "heightMm": 1450
}
```
- **Response (201 Created):**
```json
{
  "success": true,
  "data": {
    "id": "e7e754ae-a790-4ddd-8cfc-236c87a37ad1",
    "registrationNumber": "SIM-SED-001",
    "categoryId": "sedan",
    "createdAt": "2026-11-15T01:22:34.000Z"
  },
  "source": "postgresql"
}
```

---

## 3. Allocation & Slot Reservation Endpoints

### `POST /api/v1/allocations`
Evaluates physical candidate slots using multi-objective algorithms and executes an atomic reservation lock.
- **Request Body:**
```json
{
  "organizationId": "00000000-0000-0000-0000-000000000001",
  "facilityId": "00000000-0000-0000-0000-000000000002",
  "floorId": "00000000-0000-0000-0000-000000000003",
  "vehicleCategory": "SEDAN",
  "dimensionsMm": {
    "length": 4600,
    "width": 1780,
    "height": 1450
  },
  "registrationNumber": "SIM-SED-001"
}
```
- **Response (200 OK):**
```json
{
  "success": true,
  "allocationId": "406db830-5e33-48b6-91bc-ad9c81f5e3b5",
  "sessionId": "5e6d1f05-1392-4bb9-8bb6-6c65ed73865d",
  "slotId": "00000000-0000-0000-0002-000000000066",
  "slotCode": "B1-S66",
  "allocationScore": 94.5,
  "scoringBreakdown": {
    "distanceScore": 92.0,
    "snugFitScore": 96.0,
    "navigationScore": 95.0,
    "scarcityPenalty": 0.0,
    "summary": "Optimal bay B1-S66 allocated via PostgreSQL atomic lock with snug fit and proximity optimization."
  },
  "reservationExpiresAt": "2026-11-15T01:37:00.000Z"
}
```
- **Rejection Response (422 Unprocessable Entity):**
```json
{
  "success": false,
  "code": "NO_COMPATIBLE_SLOTS",
  "error": "No physically compatible parking slots available meeting vehicle dimensional envelope."
}
```

