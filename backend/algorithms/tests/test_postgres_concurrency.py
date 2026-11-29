"""
PostgreSQL Concurrency Test
Verifies that two simultaneous allocation requests for the same slot cannot double-book.
"""
import pytest
import concurrent.futures
from backend.algorithms.models import VehicleRequest, VehiclePurpose
from backend.services.parking_allocation_service import ParkingAllocationService
from backend.services.reservation_service import ReservationService


def test_concurrent_slot_reservation():
    # Pick a currently available slot from the database
    slots = ParkingAllocationService.fetch_live_inventory()
    avail = [s for s in slots if s.current_status == "available" and s.parking_category.value == "GENERAL"]
    if not avail:
        pytest.skip("No available general slots in live DB for concurrency test.")

    target_slot = avail[0]

    v1 = VehicleRequest(
        registration_number="RACE-CAR-1",
        category="SEDAN",
        length_mm=4500,
        width_mm=1800,
        height_mm=1450,
        purpose=VehiclePurpose.VISITOR,
    )
    v2 = VehicleRequest(
        registration_number="RACE-CAR-2",
        category="SEDAN",
        length_mm=4500,
        width_mm=1800,
        height_mm=1450,
        purpose=VehiclePurpose.VISITOR,
    )

    results = []

    def book(v):
        return ReservationService.confirm_reservation(
            slot_id=target_slot.id,
            vehicle=v,
            algorithm_used="concurrency_test",
        )

    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
        f1 = executor.submit(book, v1)
        f2 = executor.submit(book, v2)
        results = [f1.result(), f2.result()]

    successes = [r for r in results if r["success"] is True]
    conflicts = [r for r in results if r["conflict_detected"] is True or r["success"] is False]

    # Exactly one request must succeed in booking the slot!
    assert len(successes) == 1, f"Expected exactly 1 success, got {len(successes)}"
    assert len(conflicts) == 1, f"Expected exactly 1 conflict rejection, got {len(conflicts)}"
    assert conflicts[0]["conflict_detected"] is True or "no longer available" in conflicts[0]["message"]

    # Clean up test session and release bay back to available
    conn = ParkingAllocationService.get_db_connection()
    with conn.cursor() as cur:
        cur.execute("UPDATE parking_slots SET current_status = 'available', active_session_id = NULL WHERE id = %s;", (target_slot.id,))
        cur.execute("DELETE FROM slot_allocations WHERE parking_slot_id = %s;", (target_slot.id,))
        cur.execute("DELETE FROM parking_sessions WHERE allocated_slot_id = %s;", (target_slot.id,))
        conn.commit()
    conn.close()
