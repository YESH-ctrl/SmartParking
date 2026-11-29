# CODEBASE DIRECTORY GUIDE

This guide explains the purpose of every primary directory and highlights which files developers should edit when implementing new features.

---

## 1. Directory Tree & Ownership

```text
c:\Users\yeswa\Desktop\Parking Project\
│
├── src/
│   ├── algorithms/               # PURE ALGORITHM LAYER (Zero UI dependencies)
│   │   ├── compatibility/        # Physical dimensional & slot envelope checks
│   │   ├── allocation/           # Candidate generation & multi-objective scoring
│   │   ├── spatial/              # Lateral door clearance & neighbor interference
│   │   ├── navigation/           # Route feasibility along driving aisles
│   │   └── python_contracts/     # Python dataclasses & microservice boundary
│   │
│   ├── app/                      # APPLICATION SHELL
│   │   └── router.tsx            # Global route mappings, portal routes & layouts
│   │
│   ├── components/               # REUSABLE UI COMPONENTS
│   │   ├── common/               # Header, Sidebar, RoleSwitcher, StatusPill
│   │   ├── navigation/           # FloorMapSVG (CAD vector blueprint renderer)
│   │   └── tickets/              # PrintableTicket QR pass
│   │
│   ├── features/                 # FEATURE PAGES & PORTAL VIEWS
│   │   ├── dashboard/            # Admin Overview (10 real KPIs, recent entries)
│   │   ├── map/                  # LiveParkingMapPage (111-bay interactive CAD map)
│   │   ├── sessions/             # VehiclesAndSessionsPage (11-step visual stepper)
│   │   ├── entry/                # EntryManagementPage (ANPR & kiosk simulation)
│   │   ├── simulation/           # SimulationCentrePage (8 presets, Scenarios A-L)
│   │   ├── customer/             # CustomerPortal (mobile driver QR pass)
│   │   ├── shopkeeper/           # ShopkeeperPortal (merchant validation desk)
│   │   └── developer/            # DatabaseInspectorPage & DevelopmentAccessPage
│   │
│   ├── services/                 # BUSINESS SERVICES & API CLIENTS
│   │   ├── allocation/           # Intelligent allocation & session state machine
│   │   ├── api/                  # inspectorApi, parkingApi, vehicleApi
│   │   ├── supabase/             # supabaseClient (anon client, real-time channels)
│   │   └── events/               # eventBus (pub/sub internal sensor telemetry)
│   │
│   ├── store/                    # CLIENT STATE
│   │   └── parkingStore.ts       # Unified store syncing local actions to Supabase
│   │
│   └── types/                    # TYPED CONTRACTS & SCHEMAS
│       ├── parking.ts            # ParkingSlot, Floor, Zone interfaces
│       ├── vehicle.ts            # Vehicle, VehicleCategory, Dimensions
│       ├── session.ts            # ParkingSession, SessionState lifecycle
│       └── ticket.ts             # ParkingTicket, QR payload
│
├── scripts/                      # UTILITY & VERIFICATION SCRIPTS
│   ├── verify_remote_db.mjs      # Live check of 37 tables, 111 CAD bays, 14 cams
│   ├── seed_controlled_dev_data.ts # Seeds SIM-TWO-001 through SIM-VAN-001
│   └── audit_deep_verification.mjs # Live PostgreSQL concurrent mutex verification
│
├── supabase/                     # DATABASE INFRASTRUCTURE
│   ├── full_schema_and_seed.sql  # Canonical SQL DDL (tables, indexes, RLS, CAD bays)
│   └── migrations/               # Incremental schema migration scripts
│
├── tests/                        # AUTOMATED TEST SUITE (86 TESTS)
│   ├── database_persistence.test.ts # Live PostgreSQL persistence & algorithm tests
│   ├── allocation.test.ts        # Snug fit, physical constraints, concurrency
│   └── rbac.test.ts              # RBAC least privilege & tenant isolation
│
└── docs/                         # SYSTEM DOCUMENTATION
    ├── SYSTEM_ARCHITECTURE.md
    ├── DATA_FLOW.md
    ├── DATABASE_SCHEMA.md
    ├── API_REFERENCE.md
    ├── ALGORITHM_ARCHITECTURE.md
    └── DEVELOPMENT_GUIDE.md
```

---

## 2. Where to Make Changes

| If You Are Adding / Modifying... | Edit These Files |
|---|---|
| A new vehicle category or physical limits | `src/types/vehicle.ts`, `src/algorithms/compatibility/vehicleDimensionValidator.ts` |
| Slot scoring formulas or weights | `src/algorithms/allocation/allocationScorer.ts` |
| Door clearance or neighbor rules | `src/algorithms/spatial/neighbouringSlotAnalyzer.ts` |
| Navigation graph nodes or driving aisles | `src/components/navigation/FloorMapSVG.tsx`, `src/services/navigation/` |
| Database schema or table columns | `supabase/full_schema_and_seed.sql`, run migration script |
| Operations dashboard KPIs or feeds | `src/features/dashboard/AdminDashboard.tsx`, `src/services/admin/` |
| Database verification checks | `src/services/api/inspectorApi.ts`, `src/features/developer/DatabaseInspectorPage.tsx` |
| Regression or persistence tests | `tests/database_persistence.test.ts`, `tests/` |

