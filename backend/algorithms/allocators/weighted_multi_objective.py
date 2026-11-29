"""
Algorithm 4: Weighted Multi-Objective Optimization
Balances multiple competing operational objectives with user-configurable normalized weights.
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
from ..scoring import AllocationScoringEngine, DEFAULT_WEIGHTS
from ..navigation_graph import nav_graph


class WeightedMultiObjectiveAllocator:
    name = "Weighted Multi-Objective"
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

        w_dict = weights if weights else DEFAULT_WEIGHTS
        norm_weights = AllocationScoringEngine.normalize_weights(w_dict)
        occ_dict = zone_occupancy or {}
        cong_dict = zone_congestion or {}

        evaluations: List[CandidateEvaluation] = []
        eligible: List[tuple[float, ParkingSlotData, CandidateEvaluation]] = []

        for slot in inventory:
            is_compat, reasons = CompatibilityEngine.evaluate(vehicle, slot)
            if not is_compat:
                # Add rejected candidate evaluation
                eval_item = CandidateEvaluation(
                    slot_id=slot.id,
                    slot_code=slot.slot_code,
                    floor_id=slot.floor_id,
                    zone_id=slot.zone_id,
                    parking_category=slot.parking_category.value if hasattr(slot.parking_category, "value") else str(slot.parking_category),
                    slot_type=slot.slot_type,
                    is_compatible=False,
                    rejection_reasons=reasons,
                    total_score=999.0,
                )
                evaluations.append(eval_item)
                continue

            eval_item = AllocationScoringEngine.evaluate_candidate(
                vehicle=vehicle,
                slot=slot,
                zone_occupancy_rates=occ_dict,
                zone_congestion_scores=cong_dict,
                weights=norm_weights,
                entry_node=vehicle.entry_point,
            )

            eligible.append((eval_item.total_score, slot, eval_item))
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
                rejection_reason="No compatible slots met hospital policy and dimensional safety margins.",
                execution_duration_ms=duration_ms,
            )

        # Sort strictly by lowest total weighted cost
        eligible.sort(key=lambda item: (item[0], item[1].slot_code))

        selected_slot = eligible[0][1]
        best_eval = eligible[0][2]
        best_eval.is_selected = True

        for idx, (_, _, item) in enumerate(eligible, start=1):
            item.rank = idx

        approach = nav_graph.resolve_slot_approach_node(selected_slot)
        nav_route = nav_graph.calculate_vehicular_route(vehicle.entry_point, approach)

        explanation = AllocationExplanation(
            winning_factors=[
                f"Lowest overall weighted cost: {best_eval.total_score:.2f} / 100 (Suitability: {best_eval.suitability_score:.1f}%).",
                f"Balanced driving ({best_eval.route_distance_meters}m) vs pedestrian walking ({best_eval.walking_distance_meters}m to elevator).",
                f"Minimal footprint waste: {best_eval.capacity_waste_sqm:.2f} m².",
            ],
            tradeoffs_considered=[
                f"Zone balance cost: {best_eval.score_breakdown.get('zone_imbalance_cost', 0):.1f} vs route cost: {best_eval.score_breakdown.get('route_cost', 0):.1f}.",
                f"Normalized active weights: {norm_weights}",
            ],
            alternative_summary=f"Ranked {len(eligible)} eligible bays. Next best was {eligible[1][1].slot_code} (score: {eligible[1][0]:.2f})." if len(eligible) > 1 else "Only 1 eligible bay.",
            hospital_policy_notes=[
                f"Approved for category: {selected_slot.parking_category.value}.",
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
            score_breakdown=best_eval.score_breakdown,
            route=nav_route,
            execution_duration_ms=duration_ms,
            explanation=explanation,
        )
