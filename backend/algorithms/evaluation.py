"""
Algorithm Evaluation & Comparison Engine
Runs multiple algorithms on the exact same vehicle request and inventory snapshot,
generating side-by-side performance benchmarks without mutating database records.
"""
from typing import List, Dict, Any, Optional
import time
from .models import (
    VehicleRequest,
    ParkingSlotData,
    AllocationDecision,
)
from .algorithm_registry import AlgorithmRegistry


class AlgorithmComparator:
    """
    Executes multiple algorithms on identical inputs and produces side-by-side comparison tables and charts.
    """

    @classmethod
    def compare(
        cls,
        algorithms: List[str],
        vehicle: VehicleRequest,
        inventory: List[ParkingSlotData],
        zone_occupancy: Optional[Dict[str, float]] = None,
        zone_congestion: Optional[Dict[str, float]] = None,
        weights: Optional[Dict[str, float]] = None,
    ) -> Dict[str, Any]:
        results: Dict[str, AllocationDecision] = {}
        comparison_table: List[Dict[str, Any]] = []

        for algo_key in algorithms:
            algo_cls = AlgorithmRegistry.get(algo_key)
            if not algo_cls:
                continue

            # Run in isolated simulation mode
            decision = algo_cls.allocate(
                vehicle=vehicle,
                inventory=inventory,
                zone_occupancy=zone_occupancy,
                zone_congestion=zone_congestion,
                weights=weights,
            )
            results[algo_key] = decision

            # Extract comparison metrics
            slot_code = decision.selected_slot.slot_code if decision.selected_slot else "NONE"
            slot_id = decision.selected_slot.id if decision.selected_slot else None
            route_dist = decision.route.total_distance_meters if decision.route else 0.0
            
            # Find selected candidate evaluation
            sel_eval = next((e for e in decision.candidate_evaluations if e.is_selected), None)
            capacity_waste = sel_eval.capacity_waste_sqm if sel_eval else 0.0
            congestion = sel_eval.congestion_score if sel_eval else 0.0
            walking_dist = sel_eval.walking_distance_meters if sel_eval else 0.0

            comparison_table.append({
                "algorithm_key": algo_key,
                "algorithm_name": decision.algorithm_name,
                "success": decision.success,
                "selected_slot_id": slot_id,
                "selected_slot_code": slot_code,
                "zone_id": decision.selected_slot.zone_id if decision.selected_slot else None,
                "route_distance_meters": route_dist,
                "walking_distance_meters": walking_dist,
                "capacity_waste_sqm": capacity_waste,
                "congestion_score": congestion,
                "execution_duration_ms": decision.execution_duration_ms,
                "eligible_candidates": decision.eligible_candidates,
                "total_candidates": decision.total_candidates,
            })

        # Generate comparative charts data
        chart_data = {
            "execution_time": [
                {"name": r["algorithm_name"], "duration_ms": r["execution_duration_ms"]}
                for r in comparison_table
            ],
            "route_distance": [
                {"name": r["algorithm_name"], "distance_meters": r["route_distance_meters"]}
                for r in comparison_table
            ],
            "capacity_waste": [
                {"name": r["algorithm_name"], "waste_sqm": r["capacity_waste_sqm"]}
                for r in comparison_table
            ],
            "walking_distance": [
                {"name": r["algorithm_name"], "walking_meters": r["walking_distance_meters"]}
                for r in comparison_table
            ],
        }

        return {
            "vehicle": vehicle.model_dump(),
            "comparison_table": comparison_table,
            "chart_data": chart_data,
            "decisions": {k: v.model_dump() for k, v in results.items()},
        }
