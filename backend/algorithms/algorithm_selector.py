"""
Intelligent Algorithm Selector
Implements Mode A (Manual selection) and Mode B (Automatic strategy selection)
based on incoming vehicle, urgency, occupancy, congestion, and batch size.
"""
from typing import Dict, Any, List, Optional, Tuple
from .models import VehicleRequest, ParkingSlotData, VehiclePurpose
from .algorithm_registry import AlgorithmRegistry


class AlgorithmSelector:
    """
    Evaluates operating environment and incoming vehicle to select optimal strategy.
    """

    @staticmethod
    def auto_select_strategy(
        vehicle: VehicleRequest,
        inventory: List[ParkingSlotData],
        batch_size: int = 1,
        zone_occupancy: Optional[Dict[str, float]] = None,
        zone_congestion: Optional[Dict[str, float]] = None,
    ) -> Tuple[str, Dict[str, Any]]:
        """
        Determines the most appropriate algorithm and returns:
        (algorithm_key, reason_metadata)
        """
        # Rule 1: Batch arrival of multiple vehicles
        if batch_size > 1:
            return "batch_optimizer", {
                "algorithm": "Batch Optimizer",
                "reason": f"Batch of {batch_size} incoming vehicles detected. Hungarian Bipartite matching provides global cost optimality.",
                "trigger_condition": "SIMULTANEOUS_ARRIVALS",
            }

        # Rule 2: Emergency Vehicles & Ambulances
        if vehicle.is_emergency or vehicle.purpose in [VehiclePurpose.AMBULANCE, VehiclePurpose.EMERGENCY]:
            return "nearest_feasible", {
                "algorithm": "Nearest Feasible",
                "reason": "Emergency vehicle detected. Prioritizing nearest emergency/ambulance bay with minimal route distance.",
                "trigger_condition": "EMERGENCY_PRIORITY",
            }

        # Calculate current overall facility occupancy
        total_slots = len(inventory)
        available_slots = sum(1 for s in inventory if s.current_status == "available")
        occupancy_rate = (total_slots - available_slots) / total_slots if total_slots > 0 else 0.0

        # Rule 3: High overall occupancy (> 75%) or high zone variance -> Zone Balancing
        if occupancy_rate > 0.75:
            return "zone_balancing", {
                "algorithm": "Zone Balancing",
                "reason": f"Facility occupancy is high ({occupancy_rate*100:.1f}%). Selecting Zone Balancing to prevent congestion hot spots.",
                "trigger_condition": "PEAK_OCCUPANCY",
            }

        # Rule 4: Compact or Small Vehicle with limited capacity -> Best Fit
        if vehicle.category in ["COMPACT", "HATCHBACK", "TWO_WHEELER"] or (vehicle.length_mm <= 4200 and vehicle.width_mm <= 1750):
            return "best_fit", {
                "algorithm": "Best Fit",
                "reason": f"Compact vehicle dimensions ({vehicle.length_mm}x{vehicle.width_mm}mm). Best-Fit preserves larger bays for forthcoming SUVs/Ambulances.",
                "trigger_condition": "COMPACT_AREA_CONSERVATION",
            }

        # Rule 5: Normal Patient or Visitor -> Weighted Multi-Objective (or Nearest if close to entrance)
        if vehicle.purpose in [VehiclePurpose.PATIENT, VehiclePurpose.VISITOR]:
            return "weighted_multi_objective", {
                "algorithm": "Weighted Multi-Objective",
                "reason": "Standard patient/visitor arrival. Balancing driving route, walking distance to hospital elevator, and bay suitability.",
                "trigger_condition": "BALANCED_VISITOR_ARRIVAL",
            }

        # Default fallback
        return "weighted_multi_objective", {
            "algorithm": "Weighted Multi-Objective",
            "reason": "Default operating profile: Pareto-optimal scoring across all operational objectives.",
            "trigger_condition": "DEFAULT_PROFILE",
        }
