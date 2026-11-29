"""
Backend Algorithms Package
Provides intelligent multi-objective parking allocation algorithms and hospital policy enforcement.
"""
from .models import (
    VehicleRequest,
    ParkingSlotData,
    CandidateEvaluation,
    AllocationDecision,
    VehiclePurpose,
    ParkingCategory,
    BatchAllocationResult,
    AllocationExplanation,
)
from .constraints import PhysicalConstraintsEngine
from .hospital_policy import HospitalPolicyEngine
from .compatibility import CompatibilityEngine
from .scoring import AllocationScoringEngine, DEFAULT_WEIGHTS
from .navigation_graph import nav_graph, NavigationGraph
from .algorithm_registry import AlgorithmRegistry
from .algorithm_selector import AlgorithmSelector
from .explainability import ExplainabilityEngine
from .evaluation import AlgorithmComparator
from .simulation_engine import SimulationEngine, HOSPITAL_PRESET_SCENARIOS

__all__ = [
    "VehicleRequest",
    "ParkingSlotData",
    "CandidateEvaluation",
    "AllocationDecision",
    "VehiclePurpose",
    "ParkingCategory",
    "BatchAllocationResult",
    "AllocationExplanation",
    "PhysicalConstraintsEngine",
    "HospitalPolicyEngine",
    "CompatibilityEngine",
    "AllocationScoringEngine",
    "DEFAULT_WEIGHTS",
    "nav_graph",
    "NavigationGraph",
    "AlgorithmRegistry",
    "AlgorithmSelector",
    "ExplainabilityEngine",
    "AlgorithmComparator",
    "SimulationEngine",
    "HOSPITAL_PRESET_SCENARIOS",
]
