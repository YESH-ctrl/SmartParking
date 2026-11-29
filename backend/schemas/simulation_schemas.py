"""
API Schemas for Simulation
"""
from typing import List, Dict, Optional, Any
from pydantic import BaseModel, Field
from ..algorithms.models import VehicleRequest


class BatchSimulationRequest(BaseModel):
    scenario_preset: Optional[str] = None
    num_vehicles: int = Field(default=10, ge=1, le=50)
    algorithm: str = Field(default="batch_optimizer")
    weights: Optional[Dict[str, float]] = None
    custom_vehicles: Optional[List[VehicleRequest]] = None
    seed: int = 42
