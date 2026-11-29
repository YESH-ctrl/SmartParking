# ALGORITHM ARCHITECTURE & INTEGRATION BOUNDARIES

**Directory:** `src/algorithms/`  
**Python Contract Boundary:** `src/algorithms/python_contracts/`  
**Framework Dependencies:** None (Zero dependencies on React, Redux, or DOM)

---

## 1. Algorithm Module Breakdown

The algorithm layer isolates mathematical, geometric, and graph calculations from database and frontend code.

```text
src/algorithms/
│
├── compatibility/
│   ├── vehicleDimensionValidator.ts  # Validates vehicle envelope against facility ceiling/width
│   └── slotCompatibility.ts          # Physical slot length, width, height & EV/accessibility checks
│
├── allocation/
│   ├── candidateGenerator.ts         # Fast filtering of eligible floor inventory
│   ├── allocationScorer.ts           # Multi-objective optimization (Snug fit + Distance - Scarcity)
│   └── allocationEngine.ts           # Pure algorithm orchestrator returning ranked choices
│
├── spatial/
│   ├── neighbouringSlotAnalyzer.ts   # Checks adjacent bay occupancy to prevent SUV door squeeze
│   ├── clearanceValidator.ts         # Minimum 200mm lateral door swing buffers
│   └── vehicleEnvelope.ts            # Dynamic 2D polygon & turning radius computation
│
├── navigation/
│   ├── routeValidator.ts             # Validates passage width along driving aisles
│   └── routeOptimizer.ts             # Dijkstra graph shortest path calculator
│
└── python_contracts/
    ├── schemas.py                    # Standard dataclass definitions matching TypeScript types
    └── allocation_engine.py          # Standalone Python microservice implementation
```

---

## 2. Multi-Objective Scoring Formula

The allocation engine evaluates candidate slots using the following weighted objective function:

$$S_{\text{total}} = (W_d \cdot S_d) + (W_f \cdot S_f) + (W_n \cdot S_n) - (W_s \cdot P_s) - P_{\text{neighbour}}$$

Where:
- $S_d$: Walking Proximity Score ($0 - 100$). Measures physical distance from assigned bay to mall pedestrian entrances.
- $S_f$: Snug Fit Score ($0 - 100$). Measures spatial efficiency ($\frac{\text{Vehicle Area}}{\text{Slot Area}}$) to prevent small hatchbacks from occupying extra-wide SUV bays.
- $S_n$: Navigation Reachability Score ($0 - 100$). Measures driving aisle turns and corridor traversal complexity.
- $P_s$: Bay Scarcity Penalty ($0 - 30$). Discourages standard vehicles from reserving bays equipped with scarce EV chargers or accessibility ramps.
- $P_{\text{neighbour}}$: Neighbor Interference Penalty ($0 - 25$). Evaluates lateral clearance when adjacent bays are already occupied by full-size SUVs or vans.

---

## 3. Python Microservice Integration Strategy

The TypeScript `AllocationEngine` handles in-process execution for standard operations. When dedicated heavy spatial simulations or neural ANPR classifications are desired:
1. The TypeScript service sends an HTTP POST request with `VehicleDimensionsMm` and `ParkingSlotCandidate[]` to the Python microservice endpoint.
2. The Python microservice executes `AllocationEngine.evaluate()` in `src/algorithms/python_contracts/allocation_engine.py`.
3. The response is returned to the service layer, which issues the atomic database transaction.

