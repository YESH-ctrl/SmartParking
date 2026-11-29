"""
Allocation Engine Interface (Python Boundary)
Implements the multi-factor scoring matching the TypeScript production engine.
"""

from typing import List, Dict, Optional
from schemas import (
    VehicleDimensionsMm,
    ParkingSlotCandidate,
    AllocationResult,
    AllocationScoreBreakdown,
)


class AllocationEngine:
    """
    Python implementation of the multi-objective slot allocation algorithm.
    Callable via microservice or direct sub-process.
    """

    @staticmethod
    def evaluate(
        vehicle_dims: VehicleDimensionsMm,
        candidates: List[ParkingSlotCandidate],
        distances_meters: Optional[Dict[str, float]] = None,
    ) -> AllocationResult:
        if not candidates:
            return AllocationResult(
                success=False,
                rejection_reason="No compatible parking slots supplied."
            )

        best_slot: Optional[ParkingSlotCandidate] = None
        highest_score = -1.0
        best_breakdown: Optional[AllocationScoreBreakdown] = None

        distances = distances_meters or {}

        for slot in candidates:
            if not slot.is_enabled or slot.current_status != "available":
                continue

            dist = distances.get(slot.id, 25.0)
            dist_score = max(0.0, min(100.0, 100.0 - (dist / 80.0) * 100.0))

            vehicle_area = vehicle_dims.length_mm * vehicle_dims.width_mm
            slot_area = slot.length_mm * slot.width_mm
            snug_fit = min(100.0, (vehicle_area / slot_area) * 100.0)

            nav_score = 95.0 - min(30.0, dist * 0.2)
            total = round(dist_score * 0.35 + snug_fit * 0.30 + nav_score * 0.20, 1)

            if total > highest_score:
                highest_score = total
                best_slot = slot
                best_breakdown = AllocationScoreBreakdown(
                    total_score=total,
                    distance_score=round(dist_score, 1),
                    snug_fit_score=round(snug_fit, 1),
                    navigation_score=round(nav_score, 1),
                    scarcity_penalty=0.0,
                    summary=f"Slot {slot.slot_code} scored {total}/100."
                )

        if best_slot:
            return AllocationResult(
                success=True,
                best_slot_id=best_slot.id,
                best_slot_code=best_slot.slot_code,
                total_score=highest_score,
                score_breakdown=best_breakdown,
            )

        return AllocationResult(
            success=False,
            rejection_reason="No available slots met physical and distance criteria."
        )

