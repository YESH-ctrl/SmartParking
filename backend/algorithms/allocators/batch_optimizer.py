"""
Algorithm 6: Batch / Multi-Vehicle Optimization
Solves the global assignment problem across multiple simultaneous vehicle arrivals
using Minimum-Cost Bipartite Matching (Hungarian Algorithm / linear_sum_assignment).
"""
import time
import numpy as np
from typing import List, Dict, Optional, Tuple
from scipy.optimize import linear_sum_assignment
from ..models import (
    VehicleRequest,
    ParkingSlotData,
    CandidateEvaluation,
    AllocationDecision,
    BatchAllocationResult,
    AllocationExplanation,
)
from ..compatibility import CompatibilityEngine
from ..constraints import PhysicalConstraintsEngine
from ..navigation_graph import nav_graph


LARGE_PENALTY = 1_000_000.0  # Incompatible pair penalty


class BatchOptimizer:
    name = "Batch Optimizer"
    version = "2.4.0"

    @classmethod
    def optimize_batch(
        cls,
        vehicles: List[VehicleRequest],
        inventory: List[ParkingSlotData],
        zone_occupancy: Optional[Dict[str, float]] = None,
        zone_congestion: Optional[Dict[str, float]] = None,
        weights: Optional[Dict[str, float]] = None,
    ) -> BatchAllocationResult:
        t0 = time.perf_counter()

        num_v = len(vehicles)
        num_s = len(inventory)

        if num_v == 0 or num_s == 0:
            return BatchAllocationResult(
                total_vehicles=num_v,
                assigned_count=0,
                unassigned_count=num_v,
                total_optimization_cost=0.0,
                assignments=[],
                unassigned_vehicles=vehicles,
                execution_duration_ms=round((time.perf_counter() - t0) * 1000, 2),
            )

        # Build Cost Matrix C of size (num_v, num_s)
        # Cost C[i, j] = W_dist * RouteDist + W_waste * WasteArea + PriorityFactor
        cost_matrix = np.full((num_v, num_s), LARGE_PENALTY, dtype=float)
        eval_cache: Dict[Tuple[int, int], CandidateEvaluation] = {}

        for i, veh in enumerate(vehicles):
            # Prioritize Emergency and Ambulances
            priority_discount = 0.0
            if veh.is_emergency or veh.category == "AMBULANCE":
                priority_discount = 20.0

            for j, slot in enumerate(inventory):
                is_compat, reasons = CompatibilityEngine.evaluate(veh, slot)
                approach = nav_graph.resolve_slot_approach_node(slot)
                route = nav_graph.calculate_vehicular_route(veh.entry_point, approach)
                route_dist = route.total_distance_meters if route else slot.entry_distance_meters
                wasted_sqm = PhysicalConstraintsEngine.calculate_capacity_waste(veh, slot)

                if is_compat:
                    # Cost formula: route distance (meters) + 5 * wasted area (sqm) - priority
                    cost = max(1.0, route_dist + (wasted_sqm * 5.0) - priority_discount)
                    cost_matrix[i, j] = cost

                eval_cache[(i, j)] = CandidateEvaluation(
                    slot_id=slot.id,
                    slot_code=slot.slot_code,
                    floor_id=slot.floor_id,
                    zone_id=slot.zone_id,
                    parking_category=slot.parking_category.value if hasattr(slot.parking_category, "value") else str(slot.parking_category),
                    slot_type=slot.slot_type,
                    is_compatible=is_compat,
                    rejection_reasons=reasons,
                    route_distance_meters=route_dist,
                    capacity_waste_sqm=round(wasted_sqm, 2),
                    total_score=round(cost_matrix[i, j], 2),
                )

        # Solve optimal minimum weight matching
        row_ind, col_ind = linear_sum_assignment(cost_matrix)

        assignments: List[AllocationDecision] = []
        unassigned: List[VehicleRequest] = []
        total_cost = 0.0
        used_slot_indices = set()

        # Map results
        v_assigned = {}
        for r, c in zip(row_ind, col_ind):
            assigned_cost = cost_matrix[r, c]
            if assigned_cost < LARGE_PENALTY:
                v_assigned[r] = (c, assigned_cost)
                used_slot_indices.add(c)
                total_cost += assigned_cost

        for i, veh in enumerate(vehicles):
            if i in v_assigned:
                c, cost = v_assigned[i]
                slot = inventory[c]
                approach = nav_graph.resolve_slot_approach_node(slot)
                route = nav_graph.calculate_vehicular_route(veh.entry_point, approach)

                # Collect evaluations for this vehicle
                v_evals = [eval_cache[(i, j)] for j in range(num_s)]
                # Mark selected
                for item in v_evals:
                    if item.slot_id == slot.id:
                        item.is_selected = True
                        item.rank = 1

                explanation = AllocationExplanation(
                    winning_factors=[
                        f"Globally optimized assignment across batch of {num_v} vehicles.",
                        f"Matched with bay {slot.slot_code} ({slot.zone_id}) with pair cost {cost:.1f}.",
                    ],
                    tradeoffs_considered=[
                        "Joint optimization: individual vehicle sacrificed minor route distance for global system efficiency.",
                    ],
                    hospital_policy_notes=[
                        f"Strictly enforced hospital category: {slot.parking_category.value}.",
                    ],
                )

                decision = AllocationDecision(
                    algorithm_name=f"{cls.name} (Bipartite Matching)",
                    algorithm_version=cls.version,
                    vehicle_request=veh,
                    selected_slot=slot,
                    success=True,
                    total_candidates=num_s,
                    eligible_candidates=sum(1 for j in range(num_s) if cost_matrix[i, j] < LARGE_PENALTY),
                    rejected_candidates=sum(1 for j in range(num_s) if cost_matrix[i, j] >= LARGE_PENALTY),
                    candidate_evaluations=v_evals,
                    route=route,
                    score_breakdown={"matching_cost": round(cost, 2)},
                    execution_duration_ms=0.0,
                    explanation=explanation,
                )
                assignments.append(decision)
            else:
                unassigned.append(veh)

        duration_ms = round((time.perf_counter() - t0) * 1000, 2)
        for a in assignments:
            a.execution_duration_ms = duration_ms

        return BatchAllocationResult(
            total_vehicles=num_v,
            assigned_count=len(assignments),
            unassigned_count=len(unassigned),
            total_optimization_cost=round(total_cost, 2),
            assignments=assignments,
            unassigned_vehicles=unassigned,
            execution_duration_ms=duration_ms,
        )
