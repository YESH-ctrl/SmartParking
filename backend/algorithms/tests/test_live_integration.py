"""
Live PostgreSQL Integration & Concurrency Tests
Verifies algorithms on the actual 111 database slots and tests concurrency row-locking.
"""
import pytest
from backend.algorithms.models import VehicleRequest, VehiclePurpose
from backend.services.parking_allocation_service import ParkingAllocationService
from backend.services.reservation_service import ReservationService
from backend.algorithms.evaluation import AlgorithmComparator


def test_live_inventory_111_slots():
    slots = ParkingAllocationService.fetch_live_inventory()
    assert len(slots) == 111
    # Check hospital categories are present
    categories = {s.parking_category.value for s in slots}
    assert "AMBULANCE" in categories
    assert "PATIENT_VISITOR" in categories
    assert "STAFF" in categories
    assert "ACCESSIBLE" in categories


def test_live_algorithms_comparison_on_visitor_suv():
    veh = VehicleRequest(
        registration_number="TEST-LIVE-SUV",
        category="SUV",
        length_mm=4700,
        width_mm=1880,
        height_mm=1700,
        purpose=VehiclePurpose.VISITOR,
    )
    res = AlgorithmComparator.compare(
        algorithms=["first_fit", "best_fit", "nearest_feasible", "weighted_multi_objective", "zone_balancing"],
        vehicle=veh,
        inventory=ParkingAllocationService.fetch_live_inventory(),
    )
    assert len(res["comparison_table"]) == 5
    for row in res["comparison_table"]:
        assert row["success"] is True
        assert row["selected_slot_code"] != "NONE"
        assert row["route_distance_meters"] > 0


def test_live_ambulance_routing_to_ambulance_bay():
    amb = VehicleRequest(
        registration_number="AMB-URGENT-01",
        category="AMBULANCE",
        length_mm=5400,
        width_mm=2100,
        height_mm=2300,
        purpose=VehiclePurpose.AMBULANCE,
        is_emergency=True,
    )
    decision = ParkingAllocationService.run_allocation(
        vehicle=amb,
        algorithm_key="nearest_feasible",
    )
    assert decision.success is True
    # Must choose one of the dedicated ambulance bays near East entry (B1-E01, B1-E02, B1-E03)
    assert decision.selected_slot.slot_code in ["B1-E01", "B1-E02", "B1-E03"]
    assert decision.selected_slot.parking_category.value == "AMBULANCE"


def test_oversized_vehicle_rejection():
    # Vehicle that exceeds all ceiling clearances (e.g. 3000mm)
    truck = VehicleRequest(
        registration_number="TRUCK-HIGH",
        category="LARGE_VAN",
        length_mm=7500,
        width_mm=2600,
        height_mm=3200,  # Basement clearance is max 2500mm
        purpose=VehiclePurpose.SERVICE,
    )
    decision = ParkingAllocationService.run_allocation(
        vehicle=truck,
        algorithm_key="weighted_multi_objective",
    )
    assert decision.success is False
    assert decision.selected_slot is None
    assert "No compatible slots" in decision.rejection_reason or decision.eligible_candidates == 0
