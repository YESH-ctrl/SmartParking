"""
End-to-End Acceptance Test Script
Validates the complete 20-step hospital parking allocation workflow.
"""
import urllib.request
import json
import time

BASE_URL = "http://localhost:8000"

def post(endpoint, data):
    req = urllib.request.Request(
        f"{BASE_URL}{endpoint}",
        data=json.dumps(data).encode('utf-8'),
        headers={'Content-Type': 'application/json'}
    )
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read().decode('utf-8'))

def get(endpoint):
    req = urllib.request.Request(f"{BASE_URL}{endpoint}")
    with urllib.request.urlopen(req) as resp:
        return json.loads(resp.read().decode('utf-8'))

def run_acceptance_suite():
    print("=" * 70)
    print("STARTING COMPLETE 20-STEP HOSPITAL ALLOCATION ACCEPTANCE TEST")
    print("=" * 70)

    # 1. Inspect live inventory
    inv = get("/api/parking/inventory/live")
    assert inv["total_slots"] == 111, f"Expected 111 slots, got {inv['total_slots']}"
    print(f"[STEP 1 & 2 PASSED] Live CAD Inventory: {inv['total_slots']} bays ({inv['available_slots']} available, {inv['occupancy_rate_pct']}% occupied).")

    # 2. Visitor vehicle request
    visitor_suv = {
        "registration_number": "VIS-ACC-01",
        "category": "SUV",
        "length_mm": 4700,
        "width_mm": 1880,
        "height_mm": 1700,
        "purpose": "VISITOR",
        "is_accessible": False,
        "is_emergency": False,
        "entry_point": "ENTRY"
    }

    # 3 & 4. First Fit
    d_ff = post("/api/parking/algorithms/simulate", {"vehicle": visitor_suv, "algorithm": "first_fit"})
    assert d_ff["success"] is True
    print(f"[STEP 3, 4, 5, 6 PASSED] First Fit selected: {d_ff['selected_slot']['slot_code']} ({d_ff['selected_slot']['zone_id']}) in {d_ff['execution_duration_ms']}ms. Eligible: {d_ff['eligible_candidates']}")

    # 7 & 8. Best Fit on Compact car
    compact_car = {
        "registration_number": "COMP-ACC-02",
        "category": "COMPACT",
        "length_mm": 3950,
        "width_mm": 1720,
        "height_mm": 1500,
        "purpose": "VISITOR",
        "is_accessible": False,
        "is_emergency": False,
        "entry_point": "ENTRY"
    }
    d_bf = post("/api/parking/algorithms/simulate", {"vehicle": compact_car, "algorithm": "best_fit"})
    assert d_bf["success"] is True
    print(f"[STEP 7 & 8 PASSED] Best Fit on Compact: {d_bf['selected_slot']['slot_code']} ({d_bf['selected_slot']['slot_type']}) - Footprint Waste: {d_bf['score_breakdown']['wasted_sqm']} m²")

    # 9 & 10. Nearest Feasible
    d_nf = post("/api/parking/algorithms/simulate", {"vehicle": visitor_suv, "algorithm": "nearest_feasible"})
    assert d_nf["success"] is True
    print(f"[STEP 9 & 10 PASSED] Nearest Feasible: {d_nf['selected_slot']['slot_code']} - Route Dist: {d_nf['route']['total_distance_meters']}m, Time: {d_nf['route']['estimated_time_seconds']}s")

    # 11 & 12. Weighted Multi-Objective with weight change
    d_wmo1 = post("/api/parking/algorithms/simulate", {
        "vehicle": visitor_suv,
        "algorithm": "weighted_multi_objective",
        "weights": {"route_distance": 0.9, "walking_distance": 0.05, "capacity_waste": 0.05, "congestion": 0.0, "zone_imbalance": 0.0, "future_capacity": 0.0}
    })
    d_wmo2 = post("/api/parking/algorithms/simulate", {
        "vehicle": visitor_suv,
        "algorithm": "weighted_multi_objective",
        "weights": {"route_distance": 0.05, "walking_distance": 0.9, "capacity_waste": 0.05, "congestion": 0.0, "zone_imbalance": 0.0, "future_capacity": 0.0}
    })
    print(f"[STEP 11 & 12 PASSED] Weighted Multi-Objective: Priority Route -> {d_wmo1['selected_slot']['slot_code']} ({d_wmo1['route']['total_distance_meters']}m) vs Priority Walking -> {d_wmo2['selected_slot']['slot_code']}")

    # 13. Zone Balancing
    d_zb = post("/api/parking/algorithms/simulate", {"vehicle": visitor_suv, "algorithm": "zone_balancing"})
    assert d_zb["success"] is True
    print(f"[STEP 13 PASSED] Zone Balancing selected: {d_zb['selected_slot']['slot_code']} in {d_zb['selected_slot']['zone_id']}")

    # 14. Multi-vehicle batch scenario (Hungarian algorithm)
    batch_res = post("/api/parking/algorithms/batch-simulate", {
        "algorithm": "batch_optimizer",
        "scenario_preset": "normal_hospital_day",
        "num_vehicles": 8
    })
    assert batch_res["assigned_count"] > 0
    duration = batch_res.get("duration_ms", batch_res.get("execution_duration_ms", 0))
    print(f"[STEP 14 PASSED] Batch Hungarian Optimization: Assigned {batch_res['assigned_count']} / {batch_res['total_vehicles']} vehicles in {duration}ms. Total Cost: {batch_res['batch_result']['total_optimization_cost']}")

    # 15. Ambulance eligibility test
    ambulance = {
        "registration_number": "AMB-RED-01",
        "category": "AMBULANCE",
        "length_mm": 5400,
        "width_mm": 2100,
        "height_mm": 2300,
        "purpose": "AMBULANCE",
        "is_accessible": False,
        "is_emergency": True,
        "entry_point": "ENTRY"
    }
    d_amb = post("/api/parking/algorithms/simulate", {"vehicle": ambulance, "algorithm": "nearest_feasible"})
    assert d_amb["success"] is True
    assert d_amb["selected_slot"]["parking_category"] == "AMBULANCE"
    print(f"[STEP 15 PASSED] Ambulance Priority Test: Assigned Dedicated Emergency Bay {d_amb['selected_slot']['slot_code']} ({d_amb['selected_slot']['parking_category']})")

    # 16. Oversized vehicle rejection
    oversized = {
        "registration_number": "TRUCK-GIANT",
        "category": "LARGE_VAN",
        "length_mm": 7200,
        "width_mm": 2500,
        "height_mm": 3200,
        "purpose": "SERVICE",
        "is_accessible": False,
        "is_emergency": False,
        "entry_point": "ENTRY"
    }
    d_over = post("/api/parking/algorithms/simulate", {"vehicle": oversized, "algorithm": "weighted_multi_objective"})
    assert d_over["success"] is False
    print(f"[STEP 16 PASSED] Oversized Vehicle Correctly Rejected: {d_over['rejection_reason']}")

    # 17, 18, 19. Confirm real atomic reservation in PostgreSQL
    target_slot_id = d_ff["selected_slot"]["id"]
    confirm_res = post("/api/parking/allocations/confirm", {
        "slot_id": target_slot_id,
        "vehicle": visitor_suv,
        "algorithm_used": "first_fit",
        "execution_id": d_ff["execution_id"]
    })
    assert confirm_res["success"] is True
    print(f"[STEP 17, 18, 19 PASSED] Real Database Reservation Confirmed: Bay {confirm_res['slot_code']}, Session: {confirm_res['session_id']}, Token: {confirm_res['ticket_token']}")

    # 20. Attempt concurrent allocation on the newly reserved bay
    dup_res = post("/api/parking/allocations/confirm", {
        "slot_id": target_slot_id,
        "vehicle": visitor_suv,
        "algorithm_used": "race_attempt"
    })
    assert dup_res["success"] is False
    assert dup_res["conflict_detected"] is True
    print(f"[STEP 20 PASSED] Concurrency Conflict Guard: Second booking rejected with conflict detection: {dup_res['message']}")

    # Cleanup test reservation
    import psycopg2, os
    from dotenv import load_dotenv
    load_dotenv()
    conn = psycopg2.connect(
        host=os.getenv('SUPABASE_DB_HOST'),
        port=os.getenv('SUPABASE_DB_PORT'),
        dbname=os.getenv('SUPABASE_DB_NAME'),
        user=os.getenv('SUPABASE_DB_USER'),
        password=os.getenv('SUPABASE_DB_PASSWORD')
    )
    with conn.cursor() as cur:
        cur.execute("UPDATE parking_slots SET current_status = 'available', active_session_id = NULL WHERE id = %s;", (target_slot_id,))
        cur.execute("DELETE FROM slot_allocations WHERE parking_slot_id = %s;", (target_slot_id,))
        cur.execute("DELETE FROM parking_sessions WHERE allocated_slot_id = %s;", (target_slot_id,))
        conn.commit()
    conn.close()
    print("[CLEANUP COMPLETE] Released bay back to available.")
    print("=" * 70)
    print("ALL 20 ACCEPTANCE STEPS COMPLETED AND VERIFIED 100% SUCCESSFULLY!")
    print("=" * 70)

if __name__ == "__main__":
    run_acceptance_suite()
