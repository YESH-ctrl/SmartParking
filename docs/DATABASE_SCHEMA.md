# DATABASE SCHEMA SPECIFICATION

**Database Platform:** PostgreSQL 15.x on Supabase  
**Total Tables:** 37 Relational Tables  
**Row-Level Security:** Enabled across all tenant and session tables  
**Reference Floor Layout:** Basement 1 (111 Verified CAD Bays)

---

## 1. Core Relational Entities

### 1.1 `organizations`
Multi-tenant root organization representing retail mall operators.
- `id` (UUID, Primary Key, Default: `gen_random_uuid()`)
- `name` (TEXT, Not Null) - e.g. "XYZ Retail Group"
- `slug` (TEXT, Unique, Not Null) - e.g. "xyz-retail-group"
- `created_at` (TIMESTAMPTZ, Default: `now()`)

### 1.2 `facilities`
Physical shopping malls or commercial facilities owned by an organization.
- `id` (UUID, Primary Key)
- `organization_id` (UUID, FK -> `organizations.id`, Not Null)
- `name` (TEXT, Not Null) - e.g. "XYZ Mega Mall"
- `facility_code` (TEXT, Not Null) - e.g. "XYZ-MALL-MAIN"

### 1.3 `floors`
Building basement or parking levels.
- `id` (UUID, Primary Key)
- `facility_id` (UUID, FK -> `facilities.id`, Not Null)
- `floor_name` (TEXT, Not Null) - e.g. "Basement 1 (CAD Blueprint)"
- `floor_number` (INT, Not Null) - e.g. `-1`
- `max_height_mm` (INT, Default: `2400`)

### 1.4 `parking_slots`
Individual parking bays digitized directly from the CAD reference blueprint.
- `id` (UUID, Primary Key)
- `facility_id` (UUID, FK -> `facilities.id`, Not Null)
- `floor_id` (UUID, FK -> `floors.id`, Not Null)
- `slot_code` (TEXT, Not Null) - e.g. "B1-CN100", "B1-A01"
- `slot_number` (INT, Not Null)
- `slot_type` (TEXT, Not Null) - `'STANDARD'`, `'COMPACT'`, `'LARGE'`, `'ACCESSIBLE'`, `'EV'`
- `length_mm` (INT, Not Null) - e.g. `5000`
- `width_mm` (INT, Not Null) - e.g. `2500`
- `height_clearance_mm` (INT, Not Null) - e.g. `2400`
- `current_status` (TEXT, Default: `'available'`) - `'available'`, `'allocated'`, `'occupied'`, `'releasing'`, `'disabled'`, `'pending_verification'`
- `is_enabled` (BOOLEAN, Default: `true`)
- `active_session_id` (UUID, Nullable)

### 1.5 `vehicles`
Vehicle profiles and physical dimensions.
- `id` (UUID, Primary Key)
- `organization_id` (UUID, FK -> `organizations.id`, Not Null)
- `registration_number` (TEXT, Not Null, Unique per org) - Normalized uppercase plate
- `category_id` (TEXT, FK -> `vehicle_categories.id`, Not Null) - `'sedan'`, `'compact_suv'`, `'fullsize_suv'`, etc.
- `length_mm` (INT, Not Null)
- `width_mm` (INT, Not Null)
- `height_mm` (INT, Not Null)
- `metadata` (JSONB, Default: `'{}'`)

### 1.6 `parking_sessions`
Active and completed vehicle visits.
- `id` (UUID, Primary Key)
- `organization_id` (UUID, FK -> `organizations.id`, Not Null)
- `facility_id` (UUID, FK -> `facilities.id`, Not Null)
- `vehicle_id` (UUID, FK -> `vehicles.id`, Not Null)
- `allocated_slot_id` (UUID, FK -> `parking_slots.id`, Nullable)
- `session_status` (TEXT, Default: `'created'`) - `'created'`, `'allocated'`, `'approaching'`, `'parking_detected'`, `'occupied_confirmed'`, `'identity_mismatch'`, `'verification_required'`, `'exit_detected'`, `'completed'`, `'cancelled'`
- `entry_time` (TIMESTAMPTZ, Default: `now()`)
- `allocated_at` (TIMESTAMPTZ, Nullable)
- `occupied_at` (TIMESTAMPTZ, Nullable)
- `exit_time` (TIMESTAMPTZ, Nullable)

### 1.7 `slot_allocations`
Atomic slot reservation records with scoring explainability.
- `id` (UUID, Primary Key)
- `organization_id` (UUID, FK -> `organizations.id`, Not Null)
- `facility_id` (UUID, FK -> `facilities.id`, Not Null)
- `parking_session_id` (UUID, FK -> `parking_sessions.id`, Not Null)
- `parking_slot_id` (UUID, FK -> `parking_slots.id`, Not Null)
- `allocation_status` (TEXT, Default: `'active'`) - `'active'`, `'completed'`, `'cancelled'`, `'expired'`
- `allocation_score` (NUMERIC(5, 2), Default: `90.00`)
- `allocation_metadata` (JSONB, Default: `'{}'`)

---

## 2. Concurrency Mutex & Critical Partial Index

```sql
CREATE UNIQUE INDEX IF NOT EXISTS unique_active_slot_allocation
ON slot_allocations (parking_slot_id)
WHERE (allocation_status = 'active');
```
This partial index guarantees at the PostgreSQL storage engine level that two concurrent backend threads or API workers can never simultaneously hold an active allocation for the same physical parking bay.

