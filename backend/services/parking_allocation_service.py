"""
Parking Allocation Service
Fetches live inventory snapshot from Supabase PostgreSQL and coordinates algorithm execution.
"""
import psycopg2
import os
import time
from typing import List, Dict, Any, Optional
from dotenv import load_dotenv

from ..algorithms.models import (
    VehicleRequest,
    ParkingSlotData,
    AllocationDecision,
    ParkingCategory,
)
from ..algorithms.algorithm_registry import AlgorithmRegistry
from ..algorithms.algorithm_selector import AlgorithmSelector
from ..algorithms.explainability import ExplainabilityEngine

load_dotenv()


class ParkingAllocationService:
    @staticmethod
    def get_db_connection():
        return psycopg2.connect(
            host=os.getenv("SUPABASE_DB_HOST", "aws-1-ap-southeast-2.pooler.supabase.com"),
            port=int(os.getenv("SUPABASE_DB_PORT", "5432")),
            dbname=os.getenv("SUPABASE_DB_NAME", "postgres"),
            user=os.getenv("SUPABASE_DB_USER", "postgres.ilubuplvenvebygvpyep"),
            password=os.getenv("SUPABASE_DB_PASSWORD", "Smart_Parking@123"),
            connect_timeout=8,
        )

    @classmethod
    def fetch_live_inventory(cls) -> List[ParkingSlotData]:
        """
        Retrieves real parking slots snapshot from PostgreSQL database.
        """
        conn = cls.get_db_connection()
        cur = conn.cursor()
        cur.execute("""
            SELECT 
                id, slot_code, facility_id, floor_id, zone_id, row_code, slot_number,
                parking_category, slot_type, length_mm, width_mm, height_clearance_mm,
                current_status, is_enabled, is_accessible, has_ev_charging, entry_distance_meters
            FROM parking_slots
            ORDER BY slot_code;
        """)
        rows = cur.fetchall()
        conn.close()

        slots: List[ParkingSlotData] = []
        for r in rows:
            cat_str = r[7] if r[7] else "GENERAL"
            try:
                cat = ParkingCategory(cat_str)
            except ValueError:
                cat = ParkingCategory.GENERAL

            slots.append(
                ParkingSlotData(
                    id=str(r[0]),
                    slot_code=str(r[1]),
                    facility_id=str(r[2]),
                    floor_id=str(r[3]),
                    zone_id=str(r[4]) if r[4] else "ZONE_CENTER_NORTH",
                    row_code=str(r[5]) if r[5] else "ROW_CN",
                    slot_number=str(r[6]) if r[6] else "0",
                    parking_category=cat,
                    slot_type=str(r[8]) if r[8] else "STANDARD",
                    length_mm=int(r[9]),
                    width_mm=int(r[10]),
                    height_clearance_mm=int(r[11]),
                    current_status=str(r[12]),
                    is_enabled=bool(r[13]),
                    is_accessible=bool(r[14]),
                    has_ev_charging=bool(r[15]),
                    entry_distance_meters=float(r[16]) if r[16] else 15.0,
                )
            )
        return slots

    @classmethod
    def run_allocation(
        cls,
        vehicle: VehicleRequest,
        algorithm_key: str = "weighted_multi_objective",
        weights: Optional[Dict[str, float]] = None,
        inventory_override: Optional[List[ParkingSlotData]] = None,
        occupied_slot_ids: Optional[List[str]] = None,
    ) -> AllocationDecision:
        """
        Runs allocation simulation or recommendation using live database inventory.
        """
        inventory = inventory_override if inventory_override is not None else cls.fetch_live_inventory()

        # Mark occupied slots so algorithms never assign already occupied or reserved bays
        if occupied_slot_ids:
            occupied_set = {str(sid).strip().lower() for sid in occupied_slot_ids if sid}
            for slot in inventory:
                # Check id, slot_code, and slot_number
                s_id = str(slot.id).lower()
                s_code = str(slot.slot_code).lower()
                s_num = str(slot.slot_number).lower()
                s_cad = f"cad_b1_{slot.slot_number.zfill(2) if slot.slot_number.isdigit() else slot.slot_number}".lower()
                s_b1 = f"b1-{slot.slot_number.zfill(2) if slot.slot_number.isdigit() else slot.slot_number}".lower()

                if (
                    s_id in occupied_set
                    or s_code in occupied_set
                    or s_num in occupied_set
                    or s_cad in occupied_set
                    or s_b1 in occupied_set
                ):
                    slot.current_status = "occupied"

        # Handle Mode B: Auto Strategy Selector
        selector_info = None
        if algorithm_key in ["auto", "automatic", "smart_selector"]:
            chosen_key, selector_info = AlgorithmSelector.auto_select_strategy(
                vehicle=vehicle,
                inventory=inventory,
            )
            algo_cls = AlgorithmRegistry.get(chosen_key)
        else:
            algo_cls = AlgorithmRegistry.get(algorithm_key)
            if not algo_cls:
                algo_cls = AlgorithmRegistry.get("weighted_multi_objective")

        # Run allocation
        decision = algo_cls.allocate(
            vehicle=vehicle,
            inventory=inventory,
            weights=weights,
        )

        # Enhance explanation if auto-selected
        if selector_info and decision.explanation:
            decision.explanation.winning_factors.insert(
                0, f"Auto-Selected Strategy: {selector_info['algorithm']} ({selector_info['reason']})"
            )

        return decision
