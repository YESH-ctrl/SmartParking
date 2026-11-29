"""
Algorithm Registry
Central registry for all parking allocation algorithms in the system.
"""
from typing import Dict, Any, Type, List, Optional
from .allocators.first_fit import FirstFitAllocator
from .allocators.best_fit import BestFitAllocator
from .allocators.nearest_feasible import NearestFeasibleAllocator
from .allocators.weighted_multi_objective import WeightedMultiObjectiveAllocator
from .allocators.zone_balancing import ZoneBalancingAllocator
from .allocators.batch_optimizer import BatchOptimizer


class AlgorithmRegistry:
    _registry: Dict[str, Any] = {
        "first_fit": FirstFitAllocator,
        "best_fit": BestFitAllocator,
        "nearest_feasible": NearestFeasibleAllocator,
        "weighted_multi_objective": WeightedMultiObjectiveAllocator,
        "zone_balancing": ZoneBalancingAllocator,
        "batch_optimizer": BatchOptimizer,
    }

    _metadata: Dict[str, Dict[str, Any]] = {
        "first_fit": {
            "name": "First Fit",
            "code": "first_fit",
            "version": "2.4.0",
            "description": "Selects the first compatible slot in deterministic canonical order.",
            "primary_objective": "Baseline speed & deterministic simplicity",
            "complexity": "O(N)",
            "supports_weights": False,
        },
        "best_fit": {
            "name": "Best Fit",
            "code": "best_fit",
            "version": "2.4.0",
            "description": "Minimizes wasted parking bay footprint, preserving large bays.",
            "primary_objective": "Dimensional area conservation",
            "complexity": "O(N log N)",
            "supports_weights": False,
        },
        "nearest_feasible": {
            "name": "Nearest Feasible",
            "code": "nearest_feasible",
            "version": "2.4.0",
            "description": "Calculates Dijkstra indoor route distance and picks the closest bay.",
            "primary_objective": "Minimizing vehicle driving distance",
            "complexity": "O(N * (V + E log V))",
            "supports_weights": False,
        },
        "weighted_multi_objective": {
            "name": "Weighted Multi-Objective",
            "code": "weighted_multi_objective",
            "version": "2.4.0",
            "description": "Balances route distance, walking to elevator, capacity waste, and congestion.",
            "primary_objective": "Holistic Pareto balance across 6 normalized objectives",
            "complexity": "O(N log N)",
            "supports_weights": True,
        },
        "zone_balancing": {
            "name": "Zone Balancing",
            "code": "zone_balancing",
            "version": "2.4.0",
            "description": "Distributes incoming traffic evenly across parking zones to avoid hot spots.",
            "primary_objective": "Load dispersion & zone occupancy equilibrium",
            "complexity": "O(N log N)",
            "supports_weights": False,
        },
        "batch_optimizer": {
            "name": "Batch Optimizer",
            "code": "batch_optimizer",
            "version": "2.4.0",
            "description": "Jointly optimizes assignments for multiple simultaneous arrivals using Hungarian matching.",
            "primary_objective": "Global cost minimization via Bipartite Matching",
            "complexity": "O(M^2 * N)",
            "supports_weights": True,
        },
    }

    @classmethod
    def get(cls, key: str):
        return cls._registry.get(key.lower().replace("-", "_").replace(" ", "_"))

    @classmethod
    def list_all(cls) -> List[Dict[str, Any]]:
        return list(cls._metadata.values())

    @classmethod
    def get_metadata(cls, key: str) -> Optional[Dict[str, Any]]:
        return cls._metadata.get(key.lower().replace("-", "_").replace(" ", "_"))
