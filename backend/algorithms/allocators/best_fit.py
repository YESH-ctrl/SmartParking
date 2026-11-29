"""
Algorithm 2: Best-Fit Allocation
Minimizes wasted parking bay footprint while safely accommodating the vehicle.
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
from ..constraints import PhysicalConstraintsEngine
from ..navigation_graph import nav_graph


class BestFitAllocator:
    name = "Best Fit"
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
            wasted_sqm = PhysicalConstraintsEngine.calculate_capacity_waste(vehicle, slot)
            approach = nav_graph.resolve_slot_approach_node(slot)
            route = nav_graph.calculate_vehicular_route(vehicle.entry_point, approach)
            route_dist = route.total_distance_meters if route else slot.entry_distance_meters

            # Fit ratio = vehicle area / slot area
            vehicle_area = (vehicle.length_mm * vehicle.width_mm) / 1_000_000.0
            slot_area = (slot.length_mm * slot.width_mm) / 1_000_000.0
            fit_ratio = round((vehicle_area / slot_area) * 100.0, 1)

            eval_item = CandidateEvaluation(
                slot_id=slot.id,
                slot_code=slot.slot_code,
                floor_id=slot.floor_id,
                zone_id=slot.zone_id,
                parking_category=slot.parking_category.value if hasattr(slot.parking_category, "value") else str(slot.parking_category),
                slot_type=slot.slot_type,
                is_compatible=is_compat,
                rejection_reasons=reasons,
                capacity_waste_sqm=round(wasted_sqm, 2),
                route_distance_meters=route_dist,
                total_score=round(wasted_sqm, 2),
                score_breakdown={
                    "wasted_sqm": round(wasted_sqm, 2),
                    "fit_ratio_pct": fit_ratio,
                    "slot_area_sqm": round(slot_area, 2),
                },
            )

            if is_compat:
                eligible.append((wasted_sqm, slot, eval_item))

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
                rejection_reason="No compatible parking bay safely accommodates vehicle dimensions.",
                execution_duration_ms=duration_ms,
            )

        # Sort eligible strictly by lowest wasted area, then tiebreak by slot_code
        eligible.sort(key=lambda item: (item[0], item[1].slot_code))

        selected_slot = eligible[0][1]
        eligible[0][2].is_selected = True

        for idx, (_, _, item) in enumerate(eligible, start=1):
            item.rank = idx

        approach = nav_graph.resolve_slot_approach_node(selected_slot)
        nav_route = nav_graph.calculate_vehicular_route(vehicle.entry_point, approach)

        wasted = eligible[0][0]
        explanation = AllocationExplanation(
            winning_factors=[
                f"Minimizes bay wastage: only {wasted:.2f} m² unused space in bay {selected_slot.slot_code}.",
                f"Preserves larger {selected_slot.slot_type} bays for forthcoming ambulances and larger SUVs.",
            ],
            tradeoffs_considered=[
                f"Route distance ({eligible[0][2].route_distance_meters}m) was secondary to dimensional snug fit.",
            ],
            alternative_summary=f"Evaluated {len(eligible)} compatible bays; best fit achieved {wasted:.2f} m² surplus.",
            hospital_policy_notes=[
                f"Complied with hospital category policy: {selected_slot.parking_category.value}.",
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
