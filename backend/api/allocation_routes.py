"""
Allocation & Reservation Routes
Endpoints for running single-vehicle simulation and confirming real PostgreSQL reservations.
"""
from fastapi import APIRouter, HTTPException
from typing import Dict, Any
from ..schemas.allocation_schemas import (
    SimulationRequest,
    ConfirmReservationRequest,
    ConfirmReservationResponse,
)
from ..services.parking_allocation_service import ParkingAllocationService
from ..services.reservation_service import ReservationService

router = APIRouter(prefix="/api/parking", tags=["Allocations"])

# In-memory execution history store
EXECUTION_HISTORY: list = []


@router.post("/algorithms/simulate", summary="Execute allocation algorithm in simulation mode")
def simulate_allocation(req: SimulationRequest) -> Dict[str, Any]:
    decision = ParkingAllocationService.run_allocation(
        vehicle=req.vehicle,
        algorithm_key=req.algorithm,
        weights=req.weights,
        occupied_slot_ids=req.occupied_slot_ids,
    )
    result = decision.model_dump()
    EXECUTION_HISTORY.insert(0, {
        "execution_id": decision.execution_id,
        "timestamp": decision.timestamp,
        "algorithm": decision.algorithm_name,
        "vehicle_plate": req.vehicle.registration_number,
        "purpose": req.vehicle.purpose.value,
        "success": decision.success,
        "slot_code": decision.selected_slot.slot_code if decision.selected_slot else "NONE",
        "route_distance": decision.route.total_distance_meters if decision.route else 0.0,
        "duration_ms": decision.execution_duration_ms,
    })
    return result


@router.get("/algorithms/history", summary="Retrieve algorithm execution history")
def get_history(limit: int = 50) -> list:
    return EXECUTION_HISTORY[:limit]


@router.post("/allocations/confirm", response_model=ConfirmReservationResponse, summary="Confirm atomic database reservation")
def confirm_allocation(req: ConfirmReservationRequest):
    result = ReservationService.confirm_reservation(
        slot_id=req.slot_id,
        vehicle=req.vehicle,
        algorithm_used=req.algorithm_used,
    )
    return ConfirmReservationResponse(**result)


@router.get("/inventory/live", summary="Fetch current live parking slot inventory from PostgreSQL")
def get_live_inventory():
    slots = ParkingAllocationService.fetch_live_inventory()
    
    total = len(slots)
    available = sum(1 for s in slots if s.current_status == "available")
    occupied = sum(1 for s in slots if s.current_status in ["occupied", "allocated"])
    blocked = sum(1 for s in slots if s.current_status in ["temporarily_unavailable", "disabled", "verification_required"])
    
    # Zone stats
    zone_stats = {}
    for s in slots:
        z = s.zone_id or "ZONE_OTHER"
        if z not in zone_stats:
            zone_stats[z] = {"total": 0, "available": 0, "occupied": 0}
        zone_stats[z]["total"] += 1
        if s.current_status == "available":
            zone_stats[z]["available"] += 1
        else:
            zone_stats[z]["occupied"] += 1

    # Category stats
    cat_stats = {}
    for s in slots:
        c = s.parking_category.value
        cat_stats[c] = cat_stats.get(c, 0) + 1

    return {
        "total_slots": total,
        "available_slots": available,
        "occupied_slots": occupied,
        "blocked_slots": blocked,
        "occupancy_rate_pct": round(((total - available) / total) * 100.0, 1) if total > 0 else 0.0,
        "zone_breakdown": zone_stats,
        "category_breakdown": cat_stats,
        "slots": [s.model_dump() for s in slots],
    }
