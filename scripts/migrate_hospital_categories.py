"""
Hospital Category Allocation Script
Sets clear, realistic hospital parking categories across the 111 CAD inventory bays.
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
conn.autocommit = True
cur = conn.cursor()

# 1. Reset all to GENERAL first
cur.execute("UPDATE parking_slots SET parking_category = 'GENERAL';")

# 2. AMBULANCE bays: B1-E01, B1-E02, B1-E03 (closest to emergency entry)
cur.execute("UPDATE parking_slots SET parking_category = 'AMBULANCE' WHERE slot_code IN ('B1-E01', 'B1-E02', 'B1-E03');")

# 3. DROP_OFF bays: B1-E04, B1-E05 (short-stay passenger drop off)
cur.execute("UPDATE parking_slots SET parking_category = 'DROP_OFF' WHERE slot_code IN ('B1-E04', 'B1-E05');")

# 4. ACCESSIBLE bays: slots marked is_accessible = true OR specific ground access bays
cur.execute("UPDATE parking_slots SET parking_category = 'ACCESSIBLE', is_accessible = true WHERE slot_code IN ('B1-E06', 'B1-E07', 'B1-E08', 'B1-S48', 'B1-S49');")

# 5. STAFF & DOCTOR bays: Row S slots (B1-S50 to B1-S60)
cur.execute("UPDATE parking_slots SET parking_category = 'STAFF' WHERE slot_code IN ('B1-S50', 'B1-S51', 'B1-S52', 'B1-S53', 'B1-S54', 'B1-S55', 'B1-S56', 'B1-S57', 'B1-S58', 'B1-S59', 'B1-S60');")

# 6. PATIENT_VISITOR bays: Center rows (ROW_CN and ROW_CS)
cur.execute("UPDATE parking_slots SET parking_category = 'PATIENT_VISITOR' WHERE row_code IN ('ROW_CN', 'ROW_CS');")

# 7. MAINTENANCE bay: B1-W38
cur.execute("UPDATE parking_slots SET parking_category = 'MAINTENANCE', current_status = 'temporarily_unavailable' WHERE slot_code = 'B1-W38';")

# Verification
cur.execute("SELECT parking_category, count(*) FROM parking_slots GROUP BY parking_category ORDER BY count(*) DESC;")
print("Updated Hospital Category Distribution:")
for cat, cnt in cur.fetchall():
    print(f"  {cat}: {cnt} slots")

conn.close()
