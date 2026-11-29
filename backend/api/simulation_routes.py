"""
Simulation & Comparison Routes
Endpoints for side-by-side algorithm comparison and batch scenario simulation.
"""
from fastapi import APIRouter
from typing import Dict, Any
from ..schemas.allocation_schemas import CompareRequest
from ..schemas.simulation_schemas import BatchSimulationRequest
from ..services.simulation_service import SimulationService

router = APIRouter(prefix="/api/parking", tags=["Simulation & Comparison"])


@router.post("/algorithms/compare", summary="Compare multiple algorithms on identical vehicle and snapshot")
def compare_algorithms(req: CompareRequest) -> Dict[str, Any]:
    return SimulationService.compare_algorithms(
        algorithms=req.algorithms,
        vehicle=req.vehicle,
        weights=req.weights,
    )


@router.post("/algorithms/batch-simulate", summary="Execute batch multi-vehicle hospital simulation")
def batch_simulate(req: BatchSimulationRequest) -> Dict[str, Any]:
    return SimulationService.run_batch_simulation(
        algorithm=req.algorithm,
        scenario_preset=req.scenario_preset,
        num_vehicles=req.num_vehicles,
        custom_vehicles=req.custom_vehicles,
        weights=req.weights,
        seed=req.seed,
    )
