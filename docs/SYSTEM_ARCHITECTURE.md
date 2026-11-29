# SYSTEM ARCHITECTURE: SMART VEHICLE PARKING MANAGEMENT SYSTEM

## 1. Architectural Overview

The Smart Vehicle Parking Management System is structured into distinct, modular, and loosely-coupled operational layers. The system ensures that business decisions, state persistence, and physical spatial calculations remain strictly separated from user-interface presentation.

```mermaid
flowchart TD
    subgraph ClientLayer["Frontend Presentation Layer (React 19 / Vite / Tailwind)"]
        DEV["Development Access (/dev-login)"]
        ADM["Admin / Operations Portal (/)"]
        MAP["Live CAD Map (/map)"]
        SES["Vehicles & Sessions (/sessions)"]
        CUST["Customer Driver Portal (/customer)"]
        SHOP["Shopkeeper Merchant Desk (/shopkeeper)"]
        INSP["Database Inspector (/db-inspector)"]
    end

    subgraph ServiceLayer["Business Service & API Client Layer"]
        API["Typed API Services (inspectorApi, vehicleApi, parkingApi)"]
        BUS["Live Sensor Event Bus (Realtime Pub/Sub)"]
    end

    subgraph AlgorithmLayer["Pure Algorithm Engine (src/algorithms/)"]
        VAL["Vehicle Dimension Validator"]
        COMPAT["Slot Compatibility Checker"]
        CAND["Candidate Generator"]
        SPATIAL["Spatial Clearance & Neighbor Interference"]
        SCORE["Multi-Objective Scorer"]
        NAV["Dijkstra Route Validator"]
    end

    subgraph DatabaseLayer["Data Persistence Layer (Supabase PostgreSQL)"]
        RPC["Atomic Stored Procedure (allocate_slot_atomic)"]
        LOCK["Partial Unique Index Mutex (Code 23505)"]
        RLS["Row-Level Security Policies (Tenant Isolation)"]
        CAD_DB["111 CAD Reference Blueprint Bays"]
        TABLES["Core Tables (vehicles, sessions, allocations, events)"]
    end

    ClientLayer --> ServiceLayer
    ServiceLayer --> AlgorithmLayer
    ServiceLayer --> DatabaseLayer
    AlgorithmLayer -.-> RPC
```

---

## 2. Defined Responsibilities by Layer

### 2.1 Frontend Presentation Layer
- **Ownership:** User interface rendering, interactive CAD map navigation (zoom/pan), search input, form validation, and display of database-backed telemetry.
- **Strict Boundary:** The frontend **never** decides final slot allocation, never directly alters slot occupancy without server confirmation, and never creates unpersisted operational records.

### 2.2 Backend Business Service Layer
- **Ownership:** Validation of vehicle registrations, entry/exit gate transaction lifecycles, cryptographic QR ticket generation, sensor event ingestion, and audit logging.
- **Data Flow:** Translates high-level UI intents into validated, typed database transactions.

### 2.3 Pure Algorithm Layer (`src/algorithms/`)
- **Ownership:** Pure, deterministic spatial, dimensional, and multi-objective scoring calculations.
- **Independence:** Algorithms have zero dependencies on React state, DOM elements, or UI frameworks. They take typed input objects and return structured, explainable scoring decisions.
- **Python Boundary:** Standard Python contract definitions (`src/algorithms/python_contracts/`) mirror the TypeScript interfaces, enabling transparent future migration to a standalone Python microservice.

### 2.4 Database Persistence Layer (Supabase PostgreSQL)
- **Ownership:** Single source of truth. Stores all 37 relational tables, 111 verified CAD blueprint bays, 14 IoT cameras, foreign key constraints, partial unique index mutexes, and Row-Level Security (RLS) policies.

---

## 3. Simulation & Development Isolation

- **Development Access:** Accessible via `/dev-login` without compromising production authentication or exposing service-role keys.
- **Database Inspector:** Accessible via `/db-inspector`, provides live PostgreSQL row counts, operation audit trails, record search, and automated persistence tests.
- **Simulation Tagging:** All simulated test vehicles and sessions are tagged with metadata flags (`is_controlled_seed` / `is_simulation`) so they never pollute production retail analytics.

