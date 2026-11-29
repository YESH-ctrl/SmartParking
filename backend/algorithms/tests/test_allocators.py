"""
Unit Tests: Allocation Algorithms Execution & Discrepancies
Verifies that each algorithm exhibits its distinct mathematical behavior on the same dataset.
"""
import pytest
from backend.algorithms.models import VehicleRequest, ParkingSlotData, ParkingCategory, VehiclePurpose
from backend.algorithms.allocators.first_fit import FirstFitAllocator
from backend.algorithms.allocators.best_fit import BestFitAllocator
from backend.algorithms.allocators.nearest_feasible import NearestFeasibleAllocator
from backend.algorithms.allocators.weighted_multi_objective import WeightedMultiObjectiveAllocator
from backend.algorithms.allocators.zone_balancing import ZoneBalancingAllocator
from backend.algorithms.allocators.batch_optimizer import BatchOptimizer


@pytest.fixture
def mock_inventory():
    return [
        ParkingSlotData(
            id="slot-1",
            slot_code="B1-E08",
            facility_id="fac-1",
            floor_id="B1",
            zone_id="ZONE_EAST",
            row_code="ROW_E",
            slot_number="8",
            parking_category=ParkingCategory.GENERAL,
            slot_type="STANDARD",
            length_mm=5500,
            width_mm=2600,
            height_clearance_mm=2500,
            current_status="available",
            entry_distance_meters=14.0,  # Close to entrance
        ),
        ParkingSlotData(
            id="slot-2",
            slot_code="B1-CN100",
            facility_id="fac-1",
            floor_id="B1",
            zone_id="ZONE_CENTER_NORTH",
            row_code="ROW_CN",
            slot_number="100",
            parking_category=ParkingCategory.PATIENT_VISITOR,
            slot_type="COMPACT",
            length_mm=4200,
            width_mm=2100,  # Snug compact fit
            height_clearance_mm=2400,
            current_status="available",
            entry_distance_meters=58.0,
        ),
        ParkingSlotData(
            id="slot-3",
            slot_code="B1-W40",
            facility_id="fac-1",
            floor_id="B1",
            zone_id="ZONE_WEST",  # Empty zone
            row_code="ROW_W",
            slot_number="40",
            parking_category=ParkingCategory.GENERAL,
            slot_type="STANDARD",
            length_mm=5000,
            width_mm=2500,
            height_clearance_mm=2400,
            current_status="available",
            entry_distance_meters=85.0,
        ),
    ]


def test_first_fit_selects_first_in_sort(mock_inventory):
    veh = VehicleRequest(
        registration_number="TEST-COMPACT",
        category="COMPACT",
        length_mm=3900,
        width_mm=1700,
        height_mm=1500,
        purpose=VehiclePurpose.VISITOR,
    )
    # Sorted order by floor, zone, slot_code:
    # slot-2 (ZONE_CENTER_NORTH), slot-1 (ZONE_EAST), slot-3 (ZONE_WEST)
    dec = FirstFitAllocator.allocate(veh, mock_inventory)
    assert dec.success is True
    assert dec.selected_slot.slot_code == "B1-CN100"


def test_best_fit_selects_smallest_bay(mock_inventory):
    veh = VehicleRequest(
        registration_number="TEST-COMPACT",
        category="COMPACT",
        length_mm=3900,
        width_mm=1700,
        height_mm=1500,
        purpose=VehiclePurpose.VISITOR,
    )
    # Slot 2 is 4200x2100 (8.82 sqm), Slot 1 is 5500x2600 (14.3 sqm), Slot 3 is 5000x2500 (12.5 sqm)
    # Best-Fit MUST choose slot-2 (B1-CN100) because it wastes the least area!
    dec = BestFitAllocator.allocate(veh, mock_inventory)
    assert dec.success is True
    assert dec.selected_slot.slot_code == "B1-CN100"
    assert dec.selected_slot.slot_type == "COMPACT"


def test_nearest_feasible_selects_closest_route(mock_inventory):
    veh = VehicleRequest(
        registration_number="TEST-SEDAN",
        length_mm=4800,  # Cannot fit in Slot 2 (length 4200)
        width_mm=1850,
        height_mm=1500,
        purpose=VehiclePurpose.VISITOR,
    )
    # Slot 1 is 14m, Slot 3 is 85m
    dec = NearestFeasibleAllocator.allocate(veh, mock_inventory)
    assert dec.success is True
    assert dec.selected_slot.slot_code == "B1-E08"


def test_zone_balancing_prefers_lower_occupancy_zone(mock_inventory):
    veh = VehicleRequest(
        registration_number="TEST-SEDAN",
        length_mm=4800,
        width_mm=1850,
        height_mm=1500,
        purpose=VehiclePurpose.VISITOR,
    )
    # Zone EAST is heavily crowded (90%), Zone WEST is empty (10%)
    zone_occ = {"ZONE_EAST": 0.90, "ZONE_WEST": 0.10, "ZONE_CENTER_NORTH": 0.80}
    dec = ZoneBalancingAllocator.allocate(veh, mock_inventory, zone_occupancy=zone_occ)
    assert dec.success is True
    assert dec.selected_slot.slot_code == "B1-W40"
    assert dec.selected_slot.zone_id == "ZONE_WEST"


def test_batch_optimizer_assigns_without_collision(mock_inventory):
    v1 = VehicleRequest(registration_number="CAR-1", length_mm=3900, width_mm=1700, height_mm=1500, purpose=VehiclePurpose.VISITOR)
    v2 = VehicleRequest(registration_number="CAR-2", length_mm=4800, width_mm=1850, height_mm=1500, purpose=VehiclePurpose.VISITOR)

    batch_res = BatchOptimizer.optimize_batch([v1, v2], mock_inventory)
    assert batch_res.assigned_count == 2
    assigned_slots = [a.selected_slot.slot_code for a in batch_res.assignments]
    assert len(assigned_slots) == len(set(assigned_slots)), "Duplicate slot assignment in batch optimization!"
