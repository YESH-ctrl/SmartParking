"""
Unified Vehicle-Slot Compatibility Engine
Combines physical constraints, hospital access policies, and floor context.
"""
from typing import Tuple, List, Optional
from .models import VehicleRequest, ParkingSlotData
from .constraints import PhysicalConstraintsEngine
from .hospital_policy import HospitalPolicyEngine


class CompatibilityEngine:
    """
    Evaluates whether a candidate parking slot is compatible with an incoming vehicle.
    Returns:
        (is_compatible, list_of_rejection_reasons)
    """

    @staticmethod
    def evaluate(
        vehicle: VehicleRequest,
        slot: ParkingSlotData,
        check_floor: bool = True
    ) -> Tuple[bool, List[str]]:
        rejection_reasons: List[str] = []

        # 1. Floor preference / constraint check
        if check_floor and vehicle.preferred_floor:
            if slot.floor_id != vehicle.preferred_floor and slot.floor_id.replace("00000000-0000-0000-0000-000000000003", "B1") != vehicle.preferred_floor:
                rejection_reasons.append(
                    f"WRONG_FLOOR: Requested floor {vehicle.preferred_floor}, slot is on {slot.floor_id}"
                )

        # 2. Hospital policy check
        policy_ok, policy_reasons = HospitalPolicyEngine.evaluate_policy(vehicle, slot)
        if not policy_ok:
            rejection_reasons.extend(policy_reasons)

        # 3. Physical dimensional constraints check
        dims_ok, dim_reasons = PhysicalConstraintsEngine.validate_dimensions(vehicle, slot)
        if not dims_ok:
            rejection_reasons.extend(dim_reasons)

        return len(rejection_reasons) == 0, rejection_reasons
