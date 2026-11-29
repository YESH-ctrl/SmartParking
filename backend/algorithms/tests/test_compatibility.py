"""
Unit Tests: Compatibility Engine & Dimensional Constraints
"""
import pytest
from backend.algorithms.models import VehicleRequest, ParkingSlotData, ParkingCategory, VehiclePurpose
from backend.algorithms.compatibility import CompatibilityEngine
from backend.algorithms.constraints import PhysicalConstraintsEngine


@pytest.fixture
def standard_slot():
    return ParkingSlotData(
        id="00000000-0000-0000-0002-000000000001",
        slot_code="B1-CN100",
        facility_id="00000000-0000-0000-0000-000000000002",
        floor_id="00000000-0000-0000-0000-000000000003",
        zone_id="ZONE_CENTER_NORTH",
        parking_category=ParkingCategory.GENERAL,
        slot_type="STANDARD",
        length_mm=5000,
        width_mm=2500,
        height_clearance_mm=2400,
        current_status="available",
    )


def test_correctly_fitting_vehicle(standard_slot):
    veh = VehicleRequest(
        registration_number="TEST-001",
        length_mm=4600,
        width_mm=1800,
        height_mm=1500,
        purpose=VehiclePurpose.VISITOR,
    )
    ok, reasons = CompatibilityEngine.evaluate(veh, standard_slot)
    assert ok is True
    assert len(reasons) == 0


def test_vehicle_too_long(standard_slot):
    veh = VehicleRequest(
        registration_number="TEST-LONG",
        length_mm=5200,  # exceeds 5000mm
        width_mm=1800,
        height_mm=1500,
    )
    ok, reasons = CompatibilityEngine.evaluate(veh, standard_slot)
    assert ok is False
    assert any("INSUFFICIENT_LENGTH" in r for r in reasons)


def test_vehicle_too_wide(standard_slot):
    veh = VehicleRequest(
        registration_number="TEST-WIDE",
        length_mm=4500,
        width_mm=2450,  # exceeds 2500 - 150 buffer
        height_mm=1500,
    )
    ok, reasons = CompatibilityEngine.evaluate(veh, standard_slot)
    assert ok is False
    assert any("INSUFFICIENT_WIDTH" in r for r in reasons)


def test_vehicle_too_tall(standard_slot):
    veh = VehicleRequest(
        registration_number="TEST-TALL",
        length_mm=4500,
        width_mm=1800,
        height_mm=2400,  # exceeds 2400 - 50 buffer
    )
    ok, reasons = CompatibilityEngine.evaluate(veh, standard_slot)
    assert ok is False
    assert any("HEIGHT_CLEARANCE_INSUFFICIENT" in r for r in reasons)


def test_capacity_waste_calculation(standard_slot):
    veh = VehicleRequest(
        registration_number="TEST-WASTE",
        length_mm=4000,
        width_mm=2000,
        height_mm=1500,
    )
    # slot area = 5 * 2.5 = 12.5 sqm. Vehicle = 4 * 2 = 8 sqm. Wasted = 4.5 sqm
    waste = PhysicalConstraintsEngine.calculate_capacity_waste(veh, standard_slot)
    assert pytest.approx(waste, 0.01) == 4.5
