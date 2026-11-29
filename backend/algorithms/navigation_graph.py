"""
Indoor Navigation Graph & Dijkstra Routing Engine
Computes vehicular driving routes from entry gates to parking bays and pedestrian walking distances to elevators/exits.
"""
import heapq
from typing import Dict, List, Optional, Tuple
from .models import NavRoute, RouteSegment, ParkingSlotData


class NavigationGraph:
    """
    Basement 1 Navigation Graph implementing Dijkstra's shortest path.
    """

    def __init__(self):
        # 15 Graph nodes with coordinates and labels
        self.nodes = {
            "ENTRY": {"x": 645.0, "y": 395.0, "label": "INGRESO Entrance Gate", "type": "ENTRY"},
            "EXIT": {"x": 95.0, "y": 395.0, "label": "SALIDA Exit Gate", "type": "EXIT"},
            "N_EAST_ENTRY": {"x": 635.0, "y": 360.0, "label": "East Gate Aisle", "type": "INTERSECTION"},
            "N_EAST_SOUTH_JCT": {"x": 635.0, "y": 265.0, "label": "East-South Lane Junction", "type": "INTERSECTION"},
            "N_EAST_MID": {"x": 635.0, "y": 180.0, "label": "East Mid Aisle", "type": "INTERSECTION"},
            "N_EAST_NORTH_JCT": {"x": 635.0, "y": 95.0, "label": "East-North Lane Junction", "type": "INTERSECTION"},
            "N_NORTH_E": {"x": 615.0, "y": 95.0, "label": "North Lane East", "type": "INTERSECTION"},
            "N_NORTH_CENTER": {"x": 367.0, "y": 95.0, "label": "North Central Junction", "type": "INTERSECTION"},
            "N_NORTH_W": {"x": 110.0, "y": 95.0, "label": "North-West Lane Turn", "type": "INTERSECTION"},
            "N_WEST_MID": {"x": 110.0, "y": 180.0, "label": "West Mid Aisle", "type": "INTERSECTION"},
            "N_WEST_SOUTH_JCT": {"x": 110.0, "y": 265.0, "label": "West-South Lane Junction", "type": "INTERSECTION"},
            "N_WEST_EXIT": {"x": 110.0, "y": 360.0, "label": "Exit Approach Aisle", "type": "INTERSECTION"},
            "N_SOUTH_E": {"x": 615.0, "y": 265.0, "label": "South Lane East", "type": "INTERSECTION"},
            "N_SOUTH_CENTER": {"x": 367.0, "y": 265.0, "label": "South Central Junction", "type": "INTERSECTION"},
            "LIFT_CENTER": {"x": 367.0, "y": 178.0, "label": "Hospital Lobby Elevator", "type": "ELEVATOR"},
        }

        # Adjacency list: u -> [(v, weight, is_vehicular, direction)]
        self.adj: Dict[str, List[Tuple[str, float, bool, str]]] = {k: [] for k in self.nodes}
        self._init_edges()

    def _init_edges(self):
        edges = [
            ("ENTRY", "N_EAST_ENTRY", 8.0, True, True, "Proceed straight from entrance barrier"),
            ("N_EAST_ENTRY", "N_EAST_SOUTH_JCT", 14.0, True, True, "Continue along East Aisle past Ambulance bays"),
            ("N_EAST_SOUTH_JCT", "N_EAST_MID", 12.0, False, True, "Continue north on East Lane"),
            ("N_EAST_MID", "N_EAST_NORTH_JCT", 12.0, False, True, "Drive toward North perimeter turn"),
            ("N_EAST_NORTH_JCT", "N_NORTH_E", 4.0, False, True, "Turn left onto North Lane"),
            ("N_NORTH_E", "N_NORTH_CENTER", 36.0, False, True, "Drive along North Lane past bays N09-N20"),
            ("N_NORTH_CENTER", "N_NORTH_W", 36.0, False, True, "Continue west along North Lane past bays N21-N37"),
            ("N_NORTH_W", "N_WEST_MID", 15.0, False, True, "Turn left onto West perimeter aisle"),
            ("N_WEST_MID", "N_WEST_SOUTH_JCT", 14.0, False, True, "Drive south along West perimeter"),
            ("N_WEST_SOUTH_JCT", "N_WEST_EXIT", 14.0, True, True, "Turn toward exit gate approach"),
            ("N_WEST_EXIT", "EXIT", 8.0, True, True, "Proceed to exit barrier"),
            ("N_EAST_SOUTH_JCT", "N_SOUTH_E", 4.0, False, True, "Turn right onto South Lane"),
            ("N_SOUTH_E", "N_SOUTH_CENTER", 36.0, False, True, "Drive along South Lane past staff bays"),
            ("N_SOUTH_CENTER", "N_WEST_SOUTH_JCT", 36.0, False, True, "Continue along South Lane toward West aisle"),
            # Pedestrian link to central elevator
            ("N_NORTH_CENTER", "LIFT_CENTER", 11.0, False, False, "Walk south to Hospital Lobby Elevator"),
            ("LIFT_CENTER", "N_SOUTH_CENTER", 11.0, False, False, "Walk south toward Central South Aisle"),
        ]

        for u, v, dist, is_one_way, is_vehicular, instruction in edges:
            self.adj[u].append((v, dist, is_vehicular, instruction))
            if not is_one_way:
                self.adj[v].append((u, dist, is_vehicular, f"Reverse leg to {u}"))

    def resolve_slot_approach_node(self, slot: ParkingSlotData) -> str:
        """
        Deterministically maps a slot to its nearest driving lane approach waypoint.
        """
        if slot.approach_node_id and slot.approach_node_id in self.nodes:
            return slot.approach_node_id

        row = slot.row_code
        slot_code = slot.slot_code

        if row == "ROW_E":
            if slot_code in ["B1-E01", "B1-E02", "B1-E03"]:
                return "N_EAST_ENTRY"
            elif slot_code in ["B1-E04", "B1-E05", "B1-E06"]:
                return "N_EAST_SOUTH_JCT"
            return "N_EAST_MID"

        if row == "ROW_N":
            try:
                num = int("".join(filter(str.isdigit, slot_code)))
            except ValueError:
                num = 20
            if num <= 18:
                return "N_NORTH_E"
            elif num <= 28:
                return "N_NORTH_CENTER"
            return "N_NORTH_W"

        if row == "ROW_CN":
            try:
                num = int("".join(filter(str.isdigit, slot_code)))
            except ValueError:
                num = 100
            if num <= 96:
                return "N_NORTH_W"
            elif num <= 104:
                return "N_NORTH_CENTER"
            return "N_NORTH_E"

        if row == "ROW_CS":
            try:
                num = int("".join(filter(str.isdigit, slot_code)))
            except ValueError:
                num = 75
            if num <= 78:
                return "N_SOUTH_E"
            return "N_SOUTH_CENTER"

        if row == "ROW_S":
            try:
                num = int("".join(filter(str.isdigit, slot_code)))
            except ValueError:
                num = 55
            if num <= 54:
                return "N_SOUTH_E"
            elif num <= 61:
                return "N_SOUTH_CENTER"
            return "N_WEST_SOUTH_JCT"

        if row == "ROW_W":
            return "N_WEST_MID"

        return "N_NORTH_CENTER"

    def calculate_vehicular_route(self, start_node: str, destination_node: str) -> Optional[NavRoute]:
        """
        Dijkstra shortest path using strictly vehicular edges.
        """
        if start_node not in self.nodes or destination_node not in self.nodes:
            return None

        distances = {node: float("inf") for node in self.nodes}
        distances[start_node] = 0.0
        previous: Dict[str, Tuple[Optional[str], float, str]] = {node: (None, 0.0, "") for node in self.nodes}

        pq = [(0.0, start_node)]

        while pq:
            curr_dist, u = heapq.heappop(pq)
            if curr_dist > distances[u]:
                continue
            if u == destination_node:
                break

            for v, weight, is_vehicular, instruction in self.adj[u]:
                if not is_vehicular:
                    continue  # Vehicular navigation excludes pedestrian paths
                new_dist = curr_dist + weight
                if new_dist < distances[v]:
                    distances[v] = new_dist
                    previous[v] = (u, weight, instruction)
                    heapq.heappush(pq, (new_dist, v))

        if distances[destination_node] == float("inf"):
            return None

        # Reconstruct path
        path: List[str] = []
        segments: List[RouteSegment] = []
        curr = destination_node
        while curr:
            path.append(curr)
            prev_node, seg_dist, seg_inst = previous[curr]
            if prev_node:
                segments.append(
                    RouteSegment(
                        source_node=prev_node,
                        target_node=curr,
                        distance_meters=seg_dist,
                        instruction=seg_inst,
                    )
                )
            curr = prev_node

        path.reverse()
        segments.reverse()

        total_dist = distances[destination_node]
        # Average indoor driving speed 12 km/h = 3.33 m/s
        est_time = round(total_dist / 3.33, 1)

        return NavRoute(
            path_nodes=path,
            total_distance_meters=round(total_dist, 1),
            estimated_time_seconds=est_time,
            segments=segments,
        )

    def calculate_walking_distance_to_elevator(self, slot_approach_node: str) -> float:
        """
        Estimates pedestrian walking distance from slot's approach node to central hospital elevator (LIFT_CENTER).
        """
        # Distances to LIFT_CENTER
        walking_table = {
            "LIFT_CENTER": 0.0,
            "N_NORTH_CENTER": 11.0,
            "N_SOUTH_CENTER": 11.0,
            "N_NORTH_E": 47.0,
            "N_NORTH_W": 47.0,
            "N_SOUTH_E": 47.0,
            "N_EAST_MID": 58.0,
            "N_EAST_NORTH_JCT": 51.0,
            "N_EAST_SOUTH_JCT": 51.0,
            "N_EAST_ENTRY": 65.0,
            "ENTRY": 73.0,
            "N_WEST_MID": 58.0,
            "N_WEST_SOUTH_JCT": 51.0,
            "N_WEST_EXIT": 65.0,
            "EXIT": 73.0,
        }
        return walking_table.get(slot_approach_node, 35.0)


# Global singleton instance
nav_graph = NavigationGraph()
