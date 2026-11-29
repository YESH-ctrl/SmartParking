"""
Algorithm 3: Nearest Feasible Slot Allocation
Minimizes vehicular driving distance from the entry gate along the actual indoor aisle graph.
"""
import time
from typing import List, Dict, Optional
from ..models import (
    VehicleRequest,
    ParkingSlotData,
    CandidateEvaluation,
    AllocationDecision,
    AllocationExplanation,
)
from ..compatibility import CompatibilityEngine
from ..navigation_graph import nav_graph


class NearestFeasibleAllocator:
    name = "Nearest Feasible"
    version = "2.4.0"

    @classmethod
    def allocate(
        cls,
        vehicle: VehicleRequest,
        inventory: List[ParkingSlotData],
        zone_occupancy: Optional[Dict[str, float]] = None,
        zone_congestion: Optional[Dict[str, float]] = None,
        weights: Optional[Dict[str, float]] = None,
    ) -> AllocationDecision:
        t0 = time.perf_counter()

        evaluations: List[CandidateEvaluation] = []
        eligible: List[tuple[float, ParkingSlotData, CandidateEvaluation]] = []

        for slot in inventory:
            is_compat, reasons = CompatibilityEngine.evaluate(vehicle, slot)
            approach = nav_graph.resolve_slot_approach_node(slot)
            route = nav_graph.calculate_vehicular_route(vehicle.entry_point, approach)

            if not route and is_compat:
                is_compat = False
                reasons.append(f"ROUTE_UNAVAILABLE: No feasible vehicular driving path from {vehicle.entry_point} to {approach}")

            route_dist = route.total_distance_meters if route else 999.0

            eval_item = CandidateEvaluation(
                slot_id=slot.id,
                slot_code=slot.slot_code,
                floor_id=slot.floor_id,
                zone_id=slot.zone_id,
                parking_category=slot.parking_category.value if hasattr(slot.parking_category, "value") else str(slot.parking_category),
                slot_type=slot.slot_type,
                is_compatible=is_compat,
                rejection_reasons=reasons,
                route_distance_meters=route_dist,
                total_score=round(route_dist, 1),
                score_breakdown={
                    "route_distance_meters": round(route_dist, 1),
                    "estimated_seconds": route.estimated_time_seconds if route else 0,
                    "approach_node": approach,
                },
            )

            if is_compat and route:
                eligible.append((route_dist, slot, eval_item))

            evaluations.append(eval_item)

        duration_ms = round((time.perf_counter() - t0) * 1000, 2)

        if not eligible:
            return AllocationDecision(
                algorithm_name=cls.name,
                algorithm_version=cls.version,
                vehicle_request=vehicle,
                selected_slot=None,
                success=False,
                total_candidates=len(inventory),
                eligible_candidates=0,
                rejected_candidates=len(inventory),
                candidate_evaluations=evaluations,
                rejection_reason="No compatible bay with an accessible vehicular route from entry.",
                execution_duration_ms=duration_ms,
            )

        # Sort eligible strictly by shortest distance, then tiebreak by slot_code
        eligible.sort(key=lambda item: (item[0], item[1].slot_code))

        selected_slot = eligible[0][1]
        eligible[0][2].is_selected = True

        for idx, (_, _, item) in enumerate(eligible, start=1):
            item.rank = idx

        approach = nav_graph.resolve_slot_approach_node(selected_slot)
        nav_route = nav_graph.calculate_vehicular_route(vehicle.entry_point, approach)

        explanation = AllocationExplanation(
            winning_factors=[
                f"Shortest vehicular route: {eligible[0][0]:.1f} meters from {vehicle.entry_point} barrier.",
                f"Estimated travel time: {nav_route.estimated_time_seconds if nav_route else 0:.1f} seconds.",
                f"Assigned bay: {selected_slot.slot_code} in {selected_slot.zone_id}.",
            ],
            tradeoffs_considered=[
                "Nearest-feasible minimizes driving distance, which can cause heavy congestion in initial aisles during peak periods.",
            ],
            alternative_summary=f"Compared {len(eligible)} reachable bays. Shortest was {eligible[0][0]:.1f}m, longest was {eligible[-1][0]:.1f}m.",
            hospital_policy_notes=[
                f"Verified hospital category: {selected_slot.parking_category.value}.",
            ],
        )

        return AllocationDecision(
            algorithm_name=cls.name,
            algorithm_version=cls.version,
            vehicle_request=vehicle,
            selected_slot=selected_slot,
            success=True,
            total_candidates=len(inventory),
            eligible_candidates=len(eligible),
            rejected_candidates=len(inventory) - len(eligible),
            candidate_evaluations=evaluations,
            score_breakdown=eligible[0][2].score_breakdown,
            route=nav_route,
            execution_duration_ms=duration_ms,
            explanation=explanation,
        )
