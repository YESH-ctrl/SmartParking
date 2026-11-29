# DEVELOPER GUIDE: SETUP, SEEDING & TESTING

---

## 1. Prerequisites & Environment Setup

- **Node.js:** v20.x or v22.x
- **Package Manager:** npm
- **Database:** Supabase PostgreSQL instance (Remote pooler on port 5432 or direct port 6543)

### Environment Configuration (`.env`)
Ensure your root `.env` file contains the following active keys:
```env
VITE_SUPABASE_URL=https://ilubuplvenvebygvpyep.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_5xCOUsBnN4s_pEkORxt-wg_w3dOlJvs
SUPABASE_DB_HOST=aws-1-ap-southeast-2.pooler.supabase.com
SUPABASE_DB_PORT=5432
SUPABASE_DB_NAME=postgres
SUPABASE_DB_USER=postgres.ilubuplvenvebygvpyep
SUPABASE_DB_PASSWORD=Smart_Parking@123
```

---

## 2. Installation & Running the Application

```bash
# 1. Install dependencies
npm install

# 2. Run Vite local development server
npm run dev

# 3. Open development login in browser:
# http://localhost:5173/dev-login
```

---

## 3. Database Seeding & Verification Scripts

```bash
# Run the remote Supabase database verification check (6 automated checks):
node scripts/verify_remote_db.mjs

# Seed the controlled development test dataset (SIM-TWO-001, SIM-SED-001, etc.):
npx tsx scripts/seed_controlled_dev_data.ts

# Run the live database concurrency audit test:
node scripts/audit_deep_verification.mjs
```

---

## 4. Running Tests

```bash
# Execute the complete automated Vitest / node:test suite:
npm test

# Expected Output:
# 86 tests passed, 0 failed, 0 skipped
```

---

## 5. Inspecting Database Records via UI

1. Start the frontend: `npm run dev`.
2. Open the **Database Inspector** at `http://localhost:5173/db-inspector`.
3. Check table row counts (111 parking slots, 6 controlled seed vehicles).
4. Click **Run Persistence Verification Test** to execute the live 4-step write and foreign-key join test against PostgreSQL.

