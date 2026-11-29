"""
Algorithm 1: First-Fit Allocation
Selects the first compatible slot based on a deterministic canonical ordering.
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


class FirstFitAllocator:
    name = "First Fit"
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

        # Deterministic canonical ordering: Floor -> Zone -> Slot Code
        sorted_inventory = sorted(
            inventory,
            key=lambda s: (s.floor_id, s.zone_id or "", s.slot_code),
        )

        evaluations: List[CandidateEvaluation] = []
        eligible: List[ParkingSlotData] = []
        selected_slot: Optional[ParkingSlotData] = None

        for slot in sorted_inventory:
            is_compat, reasons = CompatibilityEngine.evaluate(vehicle, slot)
            approach_node = nav_graph.resolve_slot_approach_node(slot)
            route = nav_graph.calculate_vehicular_route(vehicle.entry_point, approach_node)
            route_dist = route.total_distance_meters if route else slot.entry_distance_meters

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
                total_score=0.0,
            )

            if is_compat:
                eligible.append(slot)
                if selected_slot is None:
                    selected_slot = slot
                    eval_item.is_selected = True
                    eval_item.rank = 1
                else:
                    eval_item.rank = len(eligible)

            evaluations.append(eval_item)

        duration_ms = round((time.perf_counter() - t0) * 1000, 2)

        if not selected_slot:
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
                rejection_reason="No compatible parking bay found adhering to dimensions and hospital policies.",
                execution_duration_ms=duration_ms,
            )

        approach = nav_graph.resolve_slot_approach_node(selected_slot)
        nav_route = nav_graph.calculate_vehicular_route(vehicle.entry_point, approach)

        explanation = AllocationExplanation(
            winning_factors=[
                f"Selected first deterministically ordered compatible bay: {selected_slot.slot_code}",
                f"Location: {selected_slot.zone_id} ({selected_slot.parking_category.value})",
            ],
            tradeoffs_considered=[
                "First-Fit does not minimize route distance or optimize bay size, which can lead to spatial fragmentation.",
            ],
            alternative_summary=f"Found {len(eligible)} compatible bays out of {len(inventory)} total inventory.",
            hospital_policy_notes=[
                f"Enforced hospital category: {selected_slot.parking_category.value}",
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
            route=nav_route,
            execution_duration_ms=duration_ms,
            explanation=explanation,
        )
