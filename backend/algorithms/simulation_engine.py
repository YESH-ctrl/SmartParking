"""
Batch Simulation Engine
Provides repeatable, configurable simulation scenarios for hospital parking operations.
Operates on isolated in-memory clones to protect live PostgreSQL database state.
"""
import random
import copy
import time
from typing import List, Dict, Any, Optional
from .models import (
    VehicleRequest,
    ParkingSlotData,
    VehiclePurpose,
    BatchAllocationResult,
    AllocationDecision,
)
from .allocators.batch_optimizer import BatchOptimizer
from .allocators.first_fit import FirstFitAllocator
from .allocators.best_fit import BestFitAllocator
from .allocators.nearest_feasible import NearestFeasibleAllocator
from .allocators.weighted_multi_objective import WeightedMultiObjectiveAllocator
from .allocators.zone_balancing import ZoneBalancingAllocator
from .algorithm_registry import AlgorithmRegistry


HOSPITAL_PRESET_SCENARIOS = {
    "normal_hospital_day": {
        "name": "Normal Hospital Day",
        "description": "Standard mix of outpatient visitors, doctors, staff, and occasional emergencies.",
        "num_vehicles": 12,
        "purpose_weights": {"PATIENT": 0.40, "VISITOR": 0.30, "DOCTOR": 0.15, "STAFF": 0.10, "AMBULANCE": 0.05},
        "category_weights": {"SEDAN": 0.45, "SUV": 0.35, "COMPACT": 0.15, "AMBULANCE": 0.05},
    },
    "morning_peak": {
        "name": "Morning Peak Arrival",
        "description": "Heavy morning wave of outpatients and visiting specialists arriving at Opening.",
        "num_vehicles": 25,
        "purpose_weights": {"PATIENT": 0.60, "VISITOR": 0.20, "DOCTOR": 0.15, "STAFF": 0.05},
        "category_weights": {"SEDAN": 0.50, "SUV": 0.40, "COMPACT": 0.10},
    },
    "staff_shift_change": {
        "name": "Staff Shift Change",
        "description": "Surge of nursing staff and resident doctors checking in during shift turnover.",
        "num_vehicles": 18,
        "purpose_weights": {"STAFF": 0.60, "DOCTOR": 0.30, "PATIENT": 0.10},
        "category_weights": {"SEDAN": 0.60, "COMPACT": 0.25, "SUV": 0.15},
    },
    "ambulance_surge": {
        "name": "Emergency Ambulance Surge",
        "description": "Emergency trauma incident: multiple rapid ambulance arrivals requiring priority bays.",
        "num_vehicles": 6,
        "purpose_weights": {"AMBULANCE": 0.70, "EMERGENCY": 0.30},
        "category_weights": {"AMBULANCE": 0.80, "SUV": 0.20},
    },
    "accessible_mobility_surge": {
        "name": "Accessibility Mobility Surge",
        "description": "High proportion of mobility-impaired visitors and patients needing accessible bays.",
        "num_vehicles": 10,
        "purpose_weights": {"PATIENT": 0.70, "VISITOR": 0.30},
        "category_weights": {"SEDAN": 0.50, "SUV": 0.30, "VAN": 0.20},
        "accessible_rate": 0.60,
    },
}


class SimulationEngine:
    @staticmethod
    def generate_synthetic_vehicles(
        num_vehicles: int,
        preset_key: Optional[str] = None,
        seed: int = 42,
    ) -> List[VehicleRequest]:
        rng = random.Random(seed)
        preset = HOSPITAL_PRESET_SCENARIOS.get(preset_key, HOSPITAL_PRESET_SCENARIOS["normal_hospital_day"])

        purposes = list(preset["purpose_weights"].keys())
        p_weights = list(preset["purpose_weights"].values())

        categories = list(preset["category_weights"].keys())
        c_weights = list(preset["category_weights"].values())

        accessible_rate = preset.get("accessible_rate", 0.10)

        vehicles: List[VehicleRequest] = []
        for i in range(num_vehicles):
            chosen_purpose_str = rng.choices(purposes, weights=p_weights, k=1)[0]
            chosen_cat = rng.choices(categories, weights=c_weights, k=1)[0]
            chosen_purpose = VehiclePurpose(chosen_purpose_str)

            is_emerg = chosen_purpose in [VehiclePurpose.AMBULANCE, VehiclePurpose.EMERGENCY]
            is_acc = rng.random() < accessible_rate and not is_emerg

            # Assign realistic physical dimensions
            if chosen_cat == "AMBULANCE":
                length = rng.randint(5200, 5800)
                width = rng.randint(2000, 2200)
                height = rng.randint(2200, 2400)
            elif chosen_cat == "SUV":
                length = rng.randint(4800, 5100)
                width = rng.randint(1880, 2000)
                height = rng.randint(1700, 1850)
            elif chosen_cat == "COMPACT":
                length = rng.randint(3800, 4100)
                width = rng.randint(1680, 1750)
                height = rng.randint(1450, 1550)
            else:  # SEDAN
                length = rng.randint(4600, 4850)
                width = rng.randint(1800, 1860)
                height = rng.randint(1450, 1500)

            v_code = f"MED-{rng.randint(100, 999)}-{i+1:02d}"
            vehicles.append(
                VehicleRequest(
                    registration_number=v_code,
                    category=chosen_cat,
                    length_mm=length,
                    width_mm=width,
                    height_mm=height,
                    purpose=chosen_purpose,
                    is_accessible=is_acc,
                    is_emergency=is_emerg,
                    entry_point="ENTRY",
                )
            )

        return vehicles

    @classmethod
    def run_simulation(
        cls,
        algorithm_key: str,
        inventory: List[ParkingSlotData],
        vehicles: List[VehicleRequest],
        weights: Optional[Dict[str, float]] = None,
    ) -> Dict[str, Any]:
        """
        Executes sequential or batch allocation over an isolated in-memory inventory copy.
        """
        t0 = time.perf_counter()
        sim_inventory = copy.deepcopy(inventory)

        if algorithm_key == "batch_optimizer":
            batch_result = BatchOptimizer.optimize_batch(
                vehicles=vehicles,
                inventory=sim_inventory,
                weights=weights,
            )
            assignments_dump = [a.model_dump() for a in batch_result.assignments]
            success_rate = round((batch_result.assigned_count / max(1, batch_result.total_vehicles)) * 100, 1)
            return {
                "algorithm": "Batch Optimizer",
                "batch_result": batch_result.model_dump(),
                "decisions": assignments_dump,
                "assigned_count": batch_result.assigned_count,
                "unassigned_count": batch_result.unassigned_count,
                "total_vehicles": batch_result.total_vehicles,
                "success_rate_pct": success_rate,
                "execution_duration_ms": batch_result.execution_duration_ms,
                "duration_ms": batch_result.execution_duration_ms,
            }

        algo_cls = AlgorithmRegistry.get(algorithm_key)
        if not algo_cls:
            algo_cls = WeightedMultiObjectiveAllocator

        decisions: List[AllocationDecision] = []
        assigned_count = 0
        unassigned_count = 0

        for veh in vehicles:
            dec = algo_cls.allocate(
                vehicle=veh,
                inventory=sim_inventory,
                weights=weights,
            )
            decisions.append(dec)

            if dec.success and dec.selected_slot:
                assigned_count += 1
                # Mark slot as occupied in simulated inventory
                for s in sim_inventory:
                    if s.id == dec.selected_slot.id:
                        s.current_status = "occupied"
                        break
            else:
                unassigned_count += 1

        duration_ms = round((time.perf_counter() - t0) * 1000, 2)

        # Compute summary metrics
        total_dist = sum(d.route.total_distance_meters for d in decisions if d.route)
        avg_dist = total_dist / assigned_count if assigned_count > 0 else 0.0

        return {
            "algorithm": algo_cls.name,
            "total_vehicles": len(vehicles),
            "assigned_count": assigned_count,
            "unassigned_count": unassigned_count,
            "success_rate_pct": round((assigned_count / len(vehicles)) * 100.0, 1) if vehicles else 0.0,
            "average_route_distance_meters": round(avg_dist, 1),
            "total_route_distance_meters": round(total_dist, 1),
            "execution_duration_ms": duration_ms,
            "decisions": [d.model_dump() for d in decisions],
            "final_simulated_slots": [
                {"id": s.id, "slot_code": s.slot_code, "status": s.current_status, "zone_id": s.zone_id}
                for s in sim_inventory
            ],
        }
