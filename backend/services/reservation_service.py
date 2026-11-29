"""
Reservation Service
Executes transactional, concurrency-safe database reservations in PostgreSQL
with row-level locks, conflict detection, and rollback safety.
"""
import uuid
import secrets
import psycopg2
from psycopg2.extras import Json
from typing import Dict, Any, Optional
from .parking_allocation_service import ParkingAllocationService
from ..algorithms.models import VehicleRequest
from ..algorithms.compatibility import CompatibilityEngine
from ..algorithms.models import ParkingSlotData, ParkingCategory


class ReservationService:
    @classmethod
    def confirm_reservation(
        cls,
        slot_id: str,
        vehicle: VehicleRequest,
        algorithm_used: str = "weighted_multi_objective",
    ) -> Dict[str, Any]:
        """
        Atomically books a parking bay in PostgreSQL using SELECT ... FOR UPDATE.
        Prevents double-booking even under concurrent simultaneous requests.
        """
        conn = ParkingAllocationService.get_db_connection()
        try:
            with conn.cursor() as cur:
                # 1. Row-level Lock on target bay
                cur.execute("""
                    SELECT 
                        id, slot_code, current_status, facility_id, floor_id, zone_id,
                        row_code, slot_number, parking_category, slot_type, length_mm,
                        width_mm, height_clearance_mm, is_enabled, is_accessible,
                        has_ev_charging, entry_distance_meters, state_version
                    FROM parking_slots
                    WHERE id = %s
                    FOR UPDATE;
                """, (slot_id,))
                row = cur.fetchone()

                if not row:
                    conn.rollback()
                    return {
                        "success": False,
                        "conflict_detected": False,
                        "message": f"Parking slot {slot_id} does not exist.",
                        "slot_id": slot_id,
                        "slot_code": "UNKNOWN",
                    }

                current_status = row[2]
                slot_code = row[1]
                facility_id = row[3]
                floor_id = row[4]
                state_version = row[17]

                # 2. Check Availability
                if current_status != "available":
                    conn.rollback()
                    # Concurrency conflict detected! Slot was snatched by another request
                    # Fetch next available candidate
                    alt_decision = ParkingAllocationService.run_allocation(
                        vehicle=vehicle,
                        algorithm_key=algorithm_used,
                    )
                    alt_slot = None
                    if alt_decision.success and alt_decision.selected_slot:
                        alt_slot = {
                            "id": alt_decision.selected_slot.id,
                            "slot_code": alt_decision.selected_slot.slot_code,
                            "zone_id": alt_decision.selected_slot.zone_id,
                        }

                    return {
                        "success": False,
                        "conflict_detected": True,
                        "message": f"Conflict: Bay {slot_code} is no longer available (status is '{current_status}'). Recomputed next best bay.",
                        "slot_id": slot_id,
                        "slot_code": slot_code,
                        "alternative_slot": alt_slot,
                    }

                # 3. Construct slot model and verify compatibility
                slot_model = ParkingSlotData(
                    id=str(row[0]),
                    slot_code=str(row[1]),
                    facility_id=str(row[3]),
                    floor_id=str(row[4]),
                    zone_id=str(row[5]) if row[5] else "ZONE_CENTER_NORTH",
                    row_code=str(row[6]) if row[6] else "ROW_CN",
                    slot_number=str(row[7]) if row[7] else "0",
                    parking_category=ParkingCategory(row[8]) if row[8] else ParkingCategory.GENERAL,
                    slot_type=str(row[9]),
                    length_mm=int(row[10]),
                    width_mm=int(row[11]),
                    height_clearance_mm=int(row[12]),
                    current_status=str(row[2]),
                    is_enabled=bool(row[13]),
                    is_accessible=bool(row[14]),
                    has_ev_charging=bool(row[15]),
                    entry_distance_meters=float(row[16]) if row[16] else 15.0,
                )

                is_compat, reasons = CompatibilityEngine.evaluate(vehicle, slot_model)
                if not is_compat:
                    conn.rollback()
                    return {
                        "success": False,
                        "conflict_detected": False,
                        "message": f"Compatibility rejected: {', '.join(reasons)}",
                        "slot_id": slot_id,
                        "slot_code": slot_code,
                    }

                # Map category string to valid foreign key in vehicle_categories
                raw_cat = vehicle.category.lower().replace("-", "_").replace(" ", "_")
                valid_cat_id = {
                    "suv": "midsize_suv",
                    "compact_suv": "compact_suv",
                    "midsize_suv": "midsize_suv",
                    "fullsize_suv": "fullsize_suv",
                    "car": "sedan",
                    "sedan": "sedan",
                    "compact": "compact_car",
                    "compact_car": "compact_car",
                    "hatchback": "hatchback",
                    "two_wheeler": "two_wheeler",
                    "motorcycle": "two_wheeler",
                    "van": "van",
                    "ambulance": "van",
                    "muv": "muv",
                    "large_van": "van",
                    "truck": "oversized",
                    "oversized": "oversized",
                }.get(raw_cat, "sedan")

                # 4. Upsert vehicle record
                cur.execute("""
                    SELECT id FROM vehicles 
                    WHERE registration_number = %s AND organization_id = '00000000-0000-0000-0000-000000000001';
                """, (vehicle.registration_number,))
                v_row = cur.fetchone()
                if v_row:
                    veh_db_id = v_row[0]
                else:
                    veh_db_id = str(uuid.uuid4())
                    cur.execute("""
                        INSERT INTO vehicles (
                            id, organization_id, registration_number, category_id,
                            length_mm, width_mm, height_mm, metadata
                        ) VALUES (
                            %s, '00000000-0000-0000-0000-000000000001', %s, %s,
                            %s, %s, %s, %s
                        );
                    """, (
                        veh_db_id,
                        vehicle.registration_number,
                        valid_cat_id,
                        vehicle.length_mm,
                        vehicle.width_mm,
                        vehicle.height_mm,
                        psycopg2.extras.Json({"purpose": vehicle.purpose.value, "is_emergency": vehicle.is_emergency})
                    ))

                # 5. Create Parking Session
                session_id = str(uuid.uuid4())
                ticket_token = f"TKT-HOSP-{secrets.token_hex(4).upper()}"

                cur.execute("""
                    INSERT INTO parking_sessions (
                        id, organization_id, facility_id, vehicle_id, allocated_slot_id,
                        session_status, entry_time, allocated_at, ticket_token, entry_source
                    ) VALUES (
                        %s, '00000000-0000-0000-0000-000000000001', %s, %s, %s,
                        'allocated', now(), now(), %s, 'ALGORITHM_RESERVATION'
                    );
                """, (
                    session_id,
                    facility_id,
                    veh_db_id,
                    slot_id,
                    ticket_token,
                ))

                # 6. Create Slot Allocation Record
                allocation_id = str(uuid.uuid4())
                cur.execute("""
                    INSERT INTO slot_allocations (
                        id, organization_id, facility_id, parking_session_id,
                        parking_slot_id, allocation_status, allocation_metadata
                    ) VALUES (
                        %s, '00000000-0000-0000-0000-000000000001', %s, %s,
                        %s, 'active', %s
                    );
                """, (
                    allocation_id,
                    facility_id,
                    session_id,
                    slot_id,
                    psycopg2.extras.Json({
                        "algorithm": algorithm_used,
                        "registration_number": vehicle.registration_number,
                    })
                ))

                # 7. Update parking slot status to 'allocated'
                cur.execute("""
                    UPDATE parking_slots
                    SET 
                        current_status = 'allocated',
                        active_session_id = %s,
                        state_version = state_version + 1,
                        updated_at = now()
                    WHERE id = %s;
                """, (session_id, slot_id))

                conn.commit()

                return {
                    "success": True,
                    "conflict_detected": False,
                    "message": f"Successfully confirmed reservation for bay {slot_code}.",
                    "session_id": session_id,
                    "allocation_id": allocation_id,
                    "slot_id": slot_id,
                    "slot_code": slot_code,
                    "ticket_token": ticket_token,
                }

        except Exception as e:
            conn.rollback()
            return {
                "success": False,
                "conflict_detected": False,
                "message": f"Database transaction failed: {str(e)}",
                "slot_id": slot_id,
                "slot_code": "ERROR",
            }
        finally:
            conn.close()
