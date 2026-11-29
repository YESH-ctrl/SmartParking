"""
Simulation Service
Coordinates multi-algorithm comparisons and batch hospital simulation runs.
"""
from typing import List, Dict, Any, Optional
from .parking_allocation_service import ParkingAllocationService
from ..algorithms.models import VehicleRequest
from ..algorithms.evaluation import AlgorithmComparator
from ..algorithms.simulation_engine import SimulationEngine, HOSPITAL_PRESET_SCENARIOS


class SimulationService:
    @classmethod
    def compare_algorithms(
        cls,
        algorithms: List[str],
        vehicle: VehicleRequest,
        weights: Optional[Dict[str, float]] = None,
    ) -> Dict[str, Any]:
        """
        Fetches live inventory snapshot and runs all specified algorithms side-by-side.
        """
        inventory = ParkingAllocationService.fetch_live_inventory()
        return AlgorithmComparator.compare(
            algorithms=algorithms,
            vehicle=vehicle,
            inventory=inventory,
            weights=weights,
        )

    @classmethod
    def run_batch_simulation(
        cls,
        algorithm: str = "batch_optimizer",
        scenario_preset: Optional[str] = None,
        num_vehicles: int = 10,
        custom_vehicles: Optional[List[VehicleRequest]] = None,
        weights: Optional[Dict[str, float]] = None,
        seed: int = 42,
    ) -> Dict[str, Any]:
        """
        Runs isolated batch simulation across preset hospital scenarios or custom vehicle queues.
        """
        inventory = ParkingAllocationService.fetch_live_inventory()

        if custom_vehicles and len(custom_vehicles) > 0:
            vehicles = custom_vehicles
        else:
            vehicles = SimulationEngine.generate_synthetic_vehicles(
                num_vehicles=num_vehicles,
                preset_key=scenario_preset,
                seed=seed,
            )

        sim_output = SimulationEngine.run_simulation(
            algorithm_key=algorithm,
            inventory=inventory,
            vehicles=vehicles,
            weights=weights,
        )

        sim_output["scenario_preset"] = scenario_preset
        sim_output["presets_available"] = list(HOSPITAL_PRESET_SCENARIOS.keys())
        return sim_output
