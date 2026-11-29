"""
Python Algorithm Contract Definitions
Provides standard dataclass schemas and boundaries for future Python microservice algorithm deployment.
"""

from dataclasses import dataclass
from typing import List, Optional, Dict, Any


@dataclass
class VehicleDimensionsMm:
    length_mm: float
    width_mm: float
    height_mm: float
    wheelbase_mm: Optional[float] = None


@dataclass
class ParkingSlotCandidate:
    id: str
    slot_code: str
    floor_id: str
    slot_type: str
    length_mm: float
    width_mm: float
    height_clearance_mm: float
    is_accessible: bool
    has_ev_charger: bool
    is_enabled: bool
    current_status: str


@dataclass
class AllocationScoreBreakdown:
    total_score: float
    distance_score: float
    snug_fit_score: float
    navigation_score: float
    scarcity_penalty: float
    summary: str


@dataclass
class AllocationResult:
    success: bool
    best_slot_id: Optional[str] = None
    best_slot_code: Optional[str] = None
    total_score: Optional[float] = None
    score_breakdown: Optional[AllocationScoreBreakdown] = None
    rejection_reason: Optional[str] = None

