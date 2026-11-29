"""
Explainability Engine
Generates clear operational rationales for hospital leadership, explaining why the chosen bay won,
what tradeoffs were made, and why alternative candidates were ranked lower or rejected.
"""
from typing import Dict, Any, List, Optional
from .models import (
    AllocationDecision,
    CandidateEvaluation,
    AllocationExplanation,
    VehicleRequest,
    ParkingSlotData,
)


class ExplainabilityEngine:
    @staticmethod
    def generate_explanation(
        algorithm_name: str,
        vehicle: VehicleRequest,
        selected_slot: Optional[ParkingSlotData],
        evaluations: List[CandidateEvaluation],
        score_breakdown: Optional[Dict[str, float]] = None,
    ) -> AllocationExplanation:
        if not selected_slot:
            # Explain failure
            rejected_reasons_summary = {}
            for ev in evaluations:
                for r in ev.rejection_reasons:
                    prefix = r.split(":")[0]
                    rejected_reasons_summary[prefix] = rejected_reasons_summary.get(prefix, 0) + 1

            reasons_text = ", ".join([f"{k} ({v} bays)" for k, v in rejected_reasons_summary.items()])
            return AllocationExplanation(
                winning_factors=["No allocation was feasible."],
                tradeoffs_considered=["All candidate bays violated either physical dimensions or hospital policy rules."],
                alternative_summary=f"Rejection breakdown: {reasons_text}",
                hospital_policy_notes=["Hospital policies strictly prevented compromising safety or reserved categories."],
            )

        # Winning slot evaluation
        win_eval = next((e for e in evaluations if e.slot_id == selected_slot.id), None)

        winning_factors = [
            f"Assigned Bay: {selected_slot.slot_code} in {selected_slot.zone_id} ({selected_slot.slot_type}).",
            f"Hospital Category: {selected_slot.parking_category.value} matched request purpose '{vehicle.purpose.value}'.",
        ]

        if win_eval:
            winning_factors.append(f"Route Distance: {win_eval.route_distance_meters:.1f}m from {vehicle.entry_point} gate.")
            winning_factors.append(f"Walking Distance: {win_eval.walking_distance_meters:.1f}m to central hospital elevators.")
            if win_eval.capacity_waste_sqm > 0:
                winning_factors.append(f"Wasted Space: {win_eval.capacity_waste_sqm:.2f} m² surplus.")

        # Identify why runner-up lost
        eligible_evals = [e for e in evaluations if e.is_compatible and e.slot_id != selected_slot.id]
        eligible_evals.sort(key=lambda e: e.total_score)

        alternative_summary = ""
        tradeoffs = []

        if eligible_evals:
            runner_up = eligible_evals[0]
            diff_score = runner_up.total_score - (win_eval.total_score if win_eval else 0)
            alternative_summary = (
                f"Runner-up was bay {runner_up.slot_code} in {runner_up.zone_id} "
                f"({runner_up.route_distance_meters:.1f}m route, score: {runner_up.total_score:.2f}, "
                f"+{diff_score:.2f} difference)."
            )
            if runner_up.route_distance_meters < (win_eval.route_distance_meters if win_eval else 0):
                tradeoffs.append(
                    f"Bay {runner_up.slot_code} was {runner_up.route_distance_meters:.1f}m closer, but lost due to higher capacity waste or zone congestion."
                )
        else:
            alternative_summary = "Bay was the only fully compatible candidate in the facility."

        hospital_notes = [
            f"Adheres to hospital policy for {vehicle.purpose.value} access.",
            "Emergency bays and accessible permits were strictly guarded.",
        ]

        return AllocationExplanation(
            winning_factors=winning_factors,
            tradeoffs_considered=tradeoffs if tradeoffs else ["Optimized across configured algorithm parameters."],
            alternative_summary=alternative_summary,
            hospital_policy_notes=hospital_notes,
        )
