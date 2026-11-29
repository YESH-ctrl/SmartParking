"""
Physical Constraints and Safety Margins Engine
Enforces physical fit requirements between vehicle dimensions and slot dimensions.
"""
from typing import Tuple, List, Optional
from .models import VehicleRequest, ParkingSlotData


# Configurable Safety Margins (in millimeters)
SAFETY_MARGINS_MM = {
    "length_buffer_mm": 200,   # 100mm front, 100mm rear
    "width_buffer_mm": 150,    # 75mm each side for door clearance
    "height_buffer_mm": 50,    # 50mm overhead clearance
}


class PhysicalConstraintsEngine:
    """
    Validates dimensional compatibility strictly enforcing length, width, and height.
    """

    @staticmethod
    def validate_dimensions(
        vehicle: VehicleRequest,
        slot: ParkingSlotData,
        length_buffer: int = SAFETY_MARGINS_MM["length_buffer_mm"],
        width_buffer: int = SAFETY_MARGINS_MM["width_buffer_mm"],
        height_buffer: int = SAFETY_MARGINS_MM["height_buffer_mm"],
    ) -> Tuple[bool, List[str]]:
        reasons: List[str] = []

        # Validate input validity
        if vehicle.length_mm <= 0 or vehicle.width_mm <= 0 or vehicle.height_mm <= 0:
            return False, ["INVALID_VEHICLE_DIMENSIONS"]

        if slot.length_mm <= 0 or slot.width_mm <= 0 or slot.height_clearance_mm <= 0:
            return False, ["INVALID_SLOT_DIMENSIONS"]

        # 1. Length check
        required_length = vehicle.length_mm + length_buffer
        if required_length > slot.length_mm:
            reasons.append(
                f"INSUFFICIENT_LENGTH: Vehicle requires {required_length}mm (incl {length_buffer}mm buffer), bay length is {slot.length_mm}mm"
            )

        # 2. Width check
        required_width = vehicle.width_mm + width_buffer
        if required_width > slot.width_mm:
            reasons.append(
                f"INSUFFICIENT_WIDTH: Vehicle requires {required_width}mm (incl {width_buffer}mm buffer), bay width is {slot.width_mm}mm"
            )

        # 3. Height clearance check
        required_height = vehicle.height_mm + height_buffer
        if required_height > slot.height_clearance_mm:
            reasons.append(
                f"HEIGHT_CLEARANCE_INSUFFICIENT: Vehicle requires {required_height}mm (incl {height_buffer}mm buffer), bay clearance is {slot.height_clearance_mm}mm"
            )

        return len(reasons) == 0, reasons

    @staticmethod
    def calculate_capacity_waste(vehicle: VehicleRequest, slot: ParkingSlotData) -> float:
        """
        Calculates physical bay area wasted in square meters:
        (slot_length * slot_width) - (vehicle_length * vehicle_width) converted to sqm.
        """
        slot_area_sqm = (slot.length_mm * slot.width_mm) / 1_000_000.0
        vehicle_area_sqm = (vehicle.length_mm * vehicle.width_mm) / 1_000_000.0
        return max(0.0, slot_area_sqm - vehicle_area_sqm)
