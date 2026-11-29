"""
Normalized Scoring Engine for Parking Allocation
Computes multi-objective metrics and normalized scores.
Lower score indicates superior placement.
"""
from typing import Dict, Any, List
from .models import VehicleRequest, ParkingSlotData, CandidateEvaluation
from .constraints import PhysicalConstraintsEngine
from .navigation_graph import nav_graph


DEFAULT_WEIGHTS = {
    "route_distance": 0.25,
    "walking_distance": 0.20,
    "capacity_waste": 0.20,
    "congestion": 0.15,
    "zone_imbalance": 0.10,
    "future_capacity": 0.10,
}


class AllocationScoringEngine:
    """
    Evaluates individual candidate slots across normalized cost dimensions (0 to 100).
    Lower score is better.
    """

    @staticmethod
    def normalize_weights(raw_weights: Dict[str, float]) -> Dict[str, float]:
        """
        Validates non-negativity and normalizes weights so they sum to 1.0.
        """
        cleaned = {}
        for k in DEFAULT_WEIGHTS:
            val = float(raw_weights.get(k, DEFAULT_WEIGHTS[k]))
            cleaned[k] = max(0.0, val)

        total = sum(cleaned.values())
        if total <= 0:
            return DEFAULT_WEIGHTS.copy()

        return {k: round(v / total, 4) for k, v in cleaned.items()}

    @staticmethod
    def evaluate_candidate(
        vehicle: VehicleRequest,
        slot: ParkingSlotData,
        zone_occupancy_rates: Dict[str, float],
        zone_congestion_scores: Dict[str, float],
        weights: Dict[str, float],
        entry_node: str = "ENTRY",
    ) -> CandidateEvaluation:
        """
        Scores a single compatible candidate.
        """
        # 1. Route distance calculation via Dijkstra graph
        approach_node = nav_graph.resolve_slot_approach_node(slot)
        nav_route = nav_graph.calculate_vehicular_route(entry_node, approach_node)
        route_dist = nav_route.total_distance_meters if nav_route else (slot.entry_distance_meters or 35.0)

        # Normalized Route Cost: 0m -> 0, 100m+ -> 100
        norm_route_cost = min(100.0, (route_dist / 100.0) * 100.0)

        # 2. Walking distance to central hospital lobby / elevator
        walk_dist = nav_graph.calculate_walking_distance_to_elevator(approach_node)
        # Normalized Walking Cost: 0m -> 0, 80m+ -> 100
        norm_walk_cost = min(100.0, (walk_dist / 80.0) * 100.0)

        # 3. Capacity wastage
        wasted_sqm = PhysicalConstraintsEngine.calculate_capacity_waste(vehicle, slot)
        # Normalized Waste Cost: 0 sqm waste -> 0, 10 sqm+ -> 100
        norm_waste_cost = min(100.0, (wasted_sqm / 10.0) * 100.0)

        # 4. Congestion cost in slot's zone
        zone = slot.zone_id or "ZONE_CENTER_NORTH"
        raw_congestion = zone_congestion_scores.get(zone, 20.0)
        norm_congestion_cost = min(100.0, max(0.0, raw_congestion))

        # 5. Zone imbalance cost (higher occupancy zone = higher penalty to encourage dispersion)
        zone_occ = zone_occupancy_rates.get(zone, 0.40)
        norm_zone_imbalance_cost = min(100.0, zone_occ * 100.0)

        # 6. Future capacity penalty:
        # If a small compact car parks in an OVERSIZED or LARGE slot, penalize future capacity
        norm_future_penalty = 0.0
        if vehicle.category in ["COMPACT", "HATCHBACK", "SEDAN"] and slot.slot_type in ["LARGE", "OVERSIZED"]:
            norm_future_penalty = 70.0
        elif slot.has_ev_charging and not vehicle.category == "EV":
            # Reserve EV chargers for EV
            norm_future_penalty = 50.0

        # Weighted total score calculation
        norm_weights = AllocationScoringEngine.normalize_weights(weights)
        total_score = (
            norm_weights["route_distance"] * norm_route_cost
            + norm_weights["walking_distance"] * norm_walk_cost
            + norm_weights["capacity_waste"] * norm_waste_cost
            + norm_weights["congestion"] * norm_congestion_cost
            + norm_weights["zone_imbalance"] * norm_zone_imbalance_cost
            + norm_weights["future_capacity"] * norm_future_penalty
        )

        score_breakdown = {
            "route_cost": round(norm_route_cost, 2),
            "walking_cost": round(norm_walk_cost, 2),
            "waste_cost": round(norm_waste_cost, 2),
            "congestion_cost": round(norm_congestion_cost, 2),
            "zone_imbalance_cost": round(norm_zone_imbalance_cost, 2),
            "future_penalty": round(norm_future_penalty, 2),
            "total_weighted_cost": round(total_score, 2),
        }

        return CandidateEvaluation(
            slot_id=slot.id,
            slot_code=slot.slot_code,
            floor_id=slot.floor_id,
            zone_id=slot.zone_id,
            parking_category=slot.parking_category.value if hasattr(slot.parking_category, "value") else str(slot.parking_category),
            slot_type=slot.slot_type,
            is_compatible=True,
            rejection_reasons=[],
            route_distance_meters=round(route_dist, 1),
            walking_distance_meters=round(walk_dist, 1),
            capacity_waste_sqm=round(wasted_sqm, 2),
            congestion_score=round(raw_congestion, 1),
            zone_imbalance_score=round(norm_zone_imbalance_cost, 1),
            suitability_score=round(100.0 - total_score, 1),
            total_score=round(total_score, 2),
            score_breakdown=score_breakdown,
        )
