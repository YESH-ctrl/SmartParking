"""
API Schemas for Parking Allocation
"""
from typing import List, Dict, Optional, Any
from pydantic import BaseModel, Field
from ..algorithms.models import (
    VehicleRequest,
    ParkingSlotData,
    CandidateEvaluation,
    NavRoute,
    AllocationExplanation,
)


class SimulationRequest(BaseModel):
    vehicle: VehicleRequest
    algorithm: str = Field(default="weighted_multi_objective", description="Algorithm key or 'auto'")
    weights: Optional[Dict[str, float]] = None
    occupied_slot_ids: Optional[List[str]] = Field(default_factory=list, description="Currently occupied or reserved slot IDs/codes")


class CompareRequest(BaseModel):
    vehicle: VehicleRequest
    algorithms: List[str] = Field(
        default=["first_fit", "best_fit", "nearest_feasible", "weighted_multi_objective", "zone_balancing"]
    )
    weights: Optional[Dict[str, float]] = None


class ConfirmReservationRequest(BaseModel):
    slot_id: str
    vehicle: VehicleRequest
    algorithm_used: str = "weighted_multi_objective"
    execution_id: Optional[str] = None


class ConfirmReservationResponse(BaseModel):
    success: bool
    message: str
    session_id: Optional[str] = None
    allocation_id: Optional[str] = None
    slot_id: str
    slot_code: str
    ticket_token: Optional[str] = None
    conflict_detected: bool = False
    alternative_slot: Optional[Dict[str, Any]] = None
