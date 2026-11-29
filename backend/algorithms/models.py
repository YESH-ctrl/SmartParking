"""
Data Models for Python Parking Allocation Engine
Defines strongly typed Pydantic models for vehicles, slots, hospital policies, and evaluation results.
"""
from enum import Enum
from typing import List, Dict, Optional, Any
from pydantic import BaseModel, Field
import uuid
from datetime import datetime, timezone


class VehiclePurpose(str, Enum):
    GENERAL = "GENERAL"
    PATIENT = "PATIENT"
    VISITOR = "VISITOR"
    DOCTOR = "DOCTOR"
    STAFF = "STAFF"
    AMBULANCE = "AMBULANCE"
    SERVICE = "SERVICE"
    EMERGENCY = "EMERGENCY"
    ACCESSIBLE = "ACCESSIBLE"


class ParkingCategory(str, Enum):
    GENERAL = "GENERAL"
    PATIENT_VISITOR = "PATIENT_VISITOR"
    STAFF = "STAFF"
    ACCESSIBLE = "ACCESSIBLE"
    AMBULANCE = "AMBULANCE"
    DROP_OFF = "DROP_OFF"
    MAINTENANCE = "MAINTENANCE"


class SlotStatus(str, Enum):
    AVAILABLE = "available"
    ALLOCATED = "allocated"
    OCCUPIED = "occupied"
    TEMPORARILY_UNAVAILABLE = "temporarily_unavailable"
    DISABLED = "disabled"
    VERIFICATION_REQUIRED = "verification_required"


class VehicleRequest(BaseModel):
    vehicle_id: Optional[str] = None
    registration_number: str = Field(..., description="License plate / registration number")
    category: str = Field(default="SEDAN", description="Vehicle category: SEDAN, SUV, HATCHBACK, COMPACT, AMBULANCE, TWO_WHEELER")
    length_mm: int = Field(default=4800, ge=1000, le=15000, description="Vehicle length in millimeters")
    width_mm: int = Field(default=1850, ge=800, le=4000, description="Vehicle width in millimeters")
    height_mm: int = Field(default=1550, ge=800, le=4500, description="Vehicle height in millimeters")
    purpose: VehiclePurpose = Field(default=VehiclePurpose.VISITOR)
    is_accessible: bool = Field(default=False, description="Whether driver/passenger requires accessible parking")
    is_emergency: bool = Field(default=False, description="Emergency vehicle authorization")
    entry_point: str = Field(default="ENTRY", description="Entry gate identifier")
    preferred_floor: Optional[str] = Field(default=None, description="Preferred floor ID or code")


class ParkingSlotData(BaseModel):
    id: str = Field(..., description="Canonical database UUID")
    slot_code: str = Field(..., description="Human readable slot code, e.g. B1-CN100")
    facility_id: str
    floor_id: str
    zone_id: Optional[str] = "ZONE_CENTER_NORTH"
    row_code: str = "ROW_CN"
    slot_number: str = "100"
    parking_category: ParkingCategory = ParkingCategory.GENERAL
    slot_type: str = "STANDARD"
    length_mm: int = 5000
    width_mm: int = 2500
    height_clearance_mm: int = 2400
    current_status: str = "available"
    is_enabled: bool = True
    is_accessible: bool = False
    has_ev_charging: bool = False
    entry_distance_meters: float = 15.0
    x_coord: Optional[float] = None
    y_coord: Optional[float] = None
    approach_node_id: Optional[str] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)


class CandidateEvaluation(BaseModel):
    slot_id: str
    slot_code: str
    floor_id: str
    zone_id: Optional[str]
    parking_category: str
    slot_type: str
    is_compatible: bool
    rejection_reasons: List[str] = Field(default_factory=list)
    route_distance_meters: float = 0.0
    walking_distance_meters: float = 0.0
    capacity_waste_sqm: float = 0.0
    congestion_score: float = 0.0
    zone_imbalance_score: float = 0.0
    suitability_score: float = 0.0
    total_score: float = 0.0
    score_breakdown: Dict[str, Any] = Field(default_factory=dict)
    rank: Optional[int] = None
    is_selected: bool = False


class RouteSegment(BaseModel):
    source_node: str
    target_node: str
    distance_meters: float
    instruction: str


class NavRoute(BaseModel):
    path_nodes: List[str]
    total_distance_meters: float
    estimated_time_seconds: float
    segments: List[RouteSegment] = Field(default_factory=list)


class AllocationExplanation(BaseModel):
    winning_factors: List[str] = Field(default_factory=list)
    tradeoffs_considered: List[str] = Field(default_factory=list)
    alternative_summary: str = ""
    hospital_policy_notes: List[str] = Field(default_factory=list)


class AllocationDecision(BaseModel):
    execution_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    algorithm_name: str
    algorithm_version: str = "2.4.0"
    timestamp: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    mode: str = "SIMULATION" # SIMULATION, RECOMMENDATION, CONFIRMED
    vehicle_request: VehicleRequest
    selected_slot: Optional[ParkingSlotData] = None
    success: bool
    total_candidates: int = 0
    eligible_candidates: int = 0
    rejected_candidates: int = 0
    candidate_evaluations: List[CandidateEvaluation] = Field(default_factory=list)
    score_breakdown: Optional[Dict[str, Any]] = None
    rejection_reason: Optional[str] = None
    route: Optional[NavRoute] = None
    execution_duration_ms: float = 0.0
    explanation: Optional[AllocationExplanation] = None


class BatchAllocationResult(BaseModel):
    batch_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    timestamp: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    total_vehicles: int
    assigned_count: int
    unassigned_count: int
    total_optimization_cost: float
    assignments: List[AllocationDecision] = Field(default_factory=list)
    unassigned_vehicles: List[VehicleRequest] = Field(default_factory=list)
    execution_duration_ms: float
