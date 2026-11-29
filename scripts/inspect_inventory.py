"""
Inspection Script: Detailed Inventory Analysis
Lists all slots, row codes, categories, status, and dimensions.
"""
import psycopg2
import os
from dotenv import load_dotenv

load_dotenv()

conn = psycopg2.connect(
    host=os.getenv('SUPABASE_DB_HOST'),
    port=os.getenv('SUPABASE_DB_PORT'),
    dbname=os.getenv('SUPABASE_DB_NAME'),
    user=os.getenv('SUPABASE_DB_USER'),
    password=os.getenv('SUPABASE_DB_PASSWORD')
)
cur = conn.cursor()

cur.execute("""
    SELECT row_code, count(*), min(slot_code), max(slot_code)
    FROM parking_slots
    GROUP BY row_code
    ORDER BY row_code;
""")
print("=== ROW CODE SUMMARY ===")
for r in cur.fetchall():
    print(r)

cur.execute("""
    SELECT slot_code, parking_category, slot_type, length_mm, width_mm, height_clearance_mm, zone_id, current_status
    FROM parking_slots
    ORDER BY slot_code;
""")
all_slots = cur.fetchall()
print(f"\nTotal slots retrieved: {len(all_slots)}")
print("Sample slots:")
for s in all_slots[:15]:
    print(s)

conn.close()
