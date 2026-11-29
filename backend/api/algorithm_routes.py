"""
Algorithm Routes
Endpoints for querying available algorithms, metadata, and presets.
"""
from fastapi import APIRouter
from typing import List, Dict, Any
from ..algorithms.algorithm_registry import AlgorithmRegistry
from ..algorithms.simulation_engine import HOSPITAL_PRESET_SCENARIOS

router = APIRouter(prefix="/api/parking/algorithms", tags=["Algorithms"])


@router.get("", summary="List all supported parking allocation algorithms")
def list_algorithms() -> List[Dict[str, Any]]:
    return AlgorithmRegistry.list_all()


@router.get("/presets", summary="List all hospital simulation presets")
def list_presets() -> Dict[str, Any]:
    return HOSPITAL_PRESET_SCENARIOS
