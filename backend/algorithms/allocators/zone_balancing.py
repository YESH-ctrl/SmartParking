"""
Algorithm 5: Zone-Balanced Allocation
Distributes parking demand across zones to prevent bottlenecking and hot-spots.
"""
import time
from typing import List, Dict, Optional
from collections import defaultdict
from ..models import (
    VehicleRequest,
    ParkingSlotData,
    CandidateEvaluation,
    AllocationDecision,
    AllocationExplanation,
)
from ..compatibility import CompatibilityEngine
from ..navigation_graph import nav_graph


class ZoneBalancingAllocator:
    name = "Zone Balancing"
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

        # Compute zone metrics from actual inventory snapshot
        zone_total = defaultdict(int)
        zone_occupied = defaultdict(int)

        for s in inventory:
            z = s.zone_id or "ZONE_OTHER"
            zone_total[z] += 1
            if s.current_status != "available":
                zone_occupied[z] += 1

        computed_occ = {}
        for z, tot in zone_total.items():
            computed_occ[z] = zone_occupied[z] / tot if tot > 0 else 0.0

        active_zone_occ = zone_occupancy if zone_occupancy else computed_occ

        evaluations: List[CandidateEvaluation] = []
        eligible: List[tuple[float, ParkingSlotData, CandidateEvaluation]] = []

        for slot in inventory:
            is_compat, reasons = CompatibilityEngine.evaluate(vehicle, slot)
            z = slot.zone_id or "ZONE_OTHER"
            occ_rate = active_zone_occ.get(z, 0.5)

            approach = nav_graph.resolve_slot_approach_node(slot)
            route = nav_graph.calculate_vehicular_route(vehicle.entry_point, approach)
            route_dist = route.total_distance_meters if route else slot.entry_distance_meters

            # Zone Balancing Score:
            # Heavily weight occupancy rate (70%) + moderate route penalty (30%)
            # This pushes vehicles into less-utilized zones while still avoiding absurd detours.
            zone_penalty = occ_rate * 70.0
            route_penalty = min(30.0, (route_dist / 100.0) * 30.0)
            composite_score = round(zone_penalty + route_penalty, 2)

            eval_item = CandidateEvaluation(
                slot_id=slot.id,
                slot_code=slot.slot_code,
                floor_id=slot.floor_id,
                zone_id=slot.zone_id,
                parking_category=slot.parking_category.value if hasattr(slot.parking_category, "value") else str(slot.parking_category),
                slot_type=slot.slot_type,
                is_compatible=is_compat,
                rejection_reasons=reasons,
                zone_imbalance_score=round(occ_rate * 100.0, 1),
                route_distance_meters=route_dist,
                total_score=composite_score,
                score_breakdown={
                    "zone_occupancy_pct": round(occ_rate * 100.0, 1),
                    "zone_penalty": round(zone_penalty, 2),
                    "route_penalty": round(route_penalty, 2),
                    "total_score": composite_score,
                },
            )

            if is_compat:
                eligible.append((composite_score, slot, eval_item))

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
                rejection_reason="No compatible slots available for zone distribution.",
                execution_duration_ms=duration_ms,
            )

        # Sort strictly by lowest zone composite score
        eligible.sort(key=lambda item: (item[0], item[1].slot_code))

        selected_slot = eligible[0][1]
        best_eval = eligible[0][2]
        best_eval.is_selected = True

        for idx, (_, _, item) in enumerate(eligible, start=1):
            item.rank = idx

        approach = nav_graph.resolve_slot_approach_node(selected_slot)
        nav_route = nav_graph.calculate_vehicular_route(vehicle.entry_point, approach)

        target_zone = selected_slot.zone_id
        target_occ = active_zone_occ.get(target_zone, 0.0) * 100.0

        explanation = AllocationExplanation(
            winning_factors=[
                f"Selected {selected_slot.slot_code} in lowest occupancy zone: {target_zone} ({target_occ:.1f}% occupied).",
                f"Avoids exacerbating congestion in high-traffic zones.",
                f"Balancing composite cost: {best_eval.total_score:.2f}.",
            ],
            tradeoffs_considered=[
                f"Driving distance is {best_eval.route_distance_meters}m to achieve even hospital load dispersion.",
            ],
            alternative_summary=f"Compared {len(eligible)} bays across {len(active_zone_occ)} zones.",
            hospital_policy_notes=[
                f"Preserved accessibility and hospital category rules ({selected_slot.parking_category.value}).",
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
