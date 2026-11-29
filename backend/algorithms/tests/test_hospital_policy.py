"""
Unit Tests: Hospital Parking Policy Engine
"""
import pytest
from backend.algorithms.models import VehicleRequest, ParkingSlotData, ParkingCategory, VehiclePurpose
from backend.algorithms.hospital_policy import HospitalPolicyEngine


@pytest.fixture
def ambulance_slot():
    return ParkingSlotData(
        id="00000000-0000-0000-0002-000000000002",
        slot_code="B1-E01",
        facility_id="00000000-0000-0000-0000-000000000002",
        floor_id="00000000-0000-0000-0000-000000000003",
        zone_id="ZONE_EAST",
        parking_category=ParkingCategory.AMBULANCE,
        slot_type="LARGE",
        length_mm=6000,
        width_mm=3000,
        height_clearance_mm=2800,
        current_status="available",
    )


@pytest.fixture
def accessible_slot():
    return ParkingSlotData(
        id="00000000-0000-0000-0002-000000000003",
        slot_code="B1-E06",
        facility_id="00000000-0000-0000-0000-000000000002",
        floor_id="00000000-0000-0000-0000-000000000003",
        zone_id="ZONE_EAST",
        parking_category=ParkingCategory.ACCESSIBLE,
        slot_type="STANDARD",
        is_accessible=True,
        length_mm=5500,
        width_mm=3500,
        height_clearance_mm=2400,
        current_status="available",
    )


@pytest.fixture
def staff_slot():
    return ParkingSlotData(
        id="00000000-0000-0000-0002-000000000004",
        slot_code="B1-S50",
        facility_id="00000000-0000-0000-0000-000000000002",
        floor_id="00000000-0000-0000-0000-000000000003",
        zone_id="ZONE_SOUTH",
        parking_category=ParkingCategory.STAFF,
        slot_type="STANDARD",
        length_mm=5000,
        width_mm=2500,
        height_clearance_mm=2400,
        current_status="available",
    )


def test_unauthorized_ambulance_rejection(ambulance_slot):
    # General visitor car requesting ambulance bay
    veh = VehicleRequest(
        registration_number="VISITOR-1",
        purpose=VehiclePurpose.VISITOR,
        is_emergency=False,
    )
    ok, reasons = HospitalPolicyEngine.evaluate_policy(veh, ambulance_slot)
    assert ok is False
    assert any("AMBULANCE_BAY_RESTRICTED" in r for r in reasons)


def test_authorized_ambulance_allowed(ambulance_slot):
    veh = VehicleRequest(
        registration_number="AMB-911",
        category="AMBULANCE",
        purpose=VehiclePurpose.AMBULANCE,
        is_emergency=True,
    )
    ok, reasons = HospitalPolicyEngine.evaluate_policy(veh, ambulance_slot)
    assert ok is True
    assert len(reasons) == 0


def test_accessible_permit_required(accessible_slot):
    # Ineligible driver
    ineligible = VehicleRequest(
        registration_number="CAR-NO-PERMIT",
        is_accessible=False,
    )
    ok, reasons = HospitalPolicyEngine.evaluate_policy(ineligible, accessible_slot)
    assert ok is False
    assert any("ACCESSIBILITY_RESTRICTED" in r for r in reasons)

    # Eligible driver
    eligible = VehicleRequest(
        registration_number="CAR-WITH-PERMIT",
        is_accessible=True,
    )
    ok, reasons = HospitalPolicyEngine.evaluate_policy(eligible, accessible_slot)
    assert ok is True


def test_staff_bay_restricted(staff_slot):
    visitor = VehicleRequest(
        registration_number="VISITOR-CAR",
        purpose=VehiclePurpose.VISITOR,
    )
    ok, reasons = HospitalPolicyEngine.evaluate_policy(visitor, staff_slot)
    assert ok is False
    assert any("STAFF_ONLY" in r for r in reasons)

    doctor = VehicleRequest(
        registration_number="DOC-SURGEON",
        purpose=VehiclePurpose.DOCTOR,
    )
    ok, reasons = HospitalPolicyEngine.evaluate_policy(doctor, staff_slot)
    assert ok is True
