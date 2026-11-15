# ResQ – Project Specification (v1.1)

> **Status, 15 Nov 2026 (v1.2):** Backend (Phases 1–6) verified and **re-frozen at tag `backend-freeze-v1.2`** after one deliberate reopening (Section 16). Frontend public pages (Phase 7, all pages except admin) built and browser-tested. **Admin web UI deferred by decision**: it is for hospital staff and will be built only if a hospital collaboration happens. Deployment (Phase 8) not started; next step is the Cloudflare login and `wrangler d1 create resq`. Changes from v1 are marked *(v1.1)* or *(v1.2)*.

**ResQ** (the **Q** stands for queue) – Public Hospital Resource & OPD Waiting-Time Tracker for Delhi.

> **Naming note:** ResQ is an information tool, **not an emergency or rescue service**. The UI must never suggest otherwise. The standing disclaimer (Section 3.4) tells users to call 102 / 112 in an emergency. Before launch, check that the name and the `*.pages.dev` / `*.workers.dev` subdomain are not already in use.

This document is the single source of truth for building the app with an AI coding agent. Build **backend first, test it with curl, then the frontend.**

---

## 0. Instructions for the AI agent (read first)

1. Follow the build phases in Section 12 in order. Do not start the frontend until every backend acceptance check passes.
2. Language: **TypeScript everywhere.** Keep code simple and readable. No unnecessary abstractions.
3. Everything must run on **free tiers with no credit card** (Section 2). Do not add any paid or card-requiring service. Do not use Cloudflare R2.
4. **Never fabricate hospital data.** Unknown values are `null` / "unreported". See Section 3 (Data Integrity Rules).
5. Before installing packages, check the current stable versions of `wrangler`, `hono`, `vite`, `react`, `tailwindcss`, `recharts`, `react-router`. Do not rely on memorised versions.
6. After each endpoint is built, add its curl check to `backend/smoke-test.sh` (Section 10).
7. At the end of each phase, stop and report what works and what was not verified.

---

## 1. Overview and objectives

**What it is:** A web app that lets patients view and compare Delhi government hospitals: bed/ICU/ventilator availability (with source and timestamp), OPD schedules, availability history, and a **simulated** OPD queue with a waiting-time estimate.

**What it demonstrates (engineering goals):**
- REST API design, validation, error handling
- Relational data model (SQLite/D1) with constraints and history
- Authentication (admin) and authorization
- Filtering, search, pagination, comparison
- Time-series history and charts
- A clean, responsive React frontend
- Free-tier deployment

**What it is NOT:** A live government monitoring system. Availability figures are *reported* by public sources and *entered manually* by an admin. The OPD queue is a **prototype simulation**, not connected to any hospital.

### Explicit exclusions (v1)
- Automated scraping of government dashboards
- Live hospital queue integration
- Patient accounts, personal data, SMS/notifications
- Private hospitals
- Maps (optional later)
- Any use of AI inside the app
- *(v1.1)* Admin web UI (`/admin/login`, `/admin`): deferred until a hospital agrees to publish its own data. The admin **API** exists and is tested; until then data is entered through scripts that call it.

---

## 2. Technology stack (all free, no credit card)

| Layer | Choice | Notes |
|---|---|---|
| Language | TypeScript | Backend and frontend |
| API | Cloudflare Workers + **Hono** | REST endpoints |
| Database | Cloudflare **D1** (SQLite) | Free plan, no card |
| Frontend | React + Vite + Tailwind CSS + React Router + Recharts | |
| Hosting | Cloudflare Pages (frontend), Workers (API) | `*.pages.dev`, `*.workers.dev` |
| Auth | Admin password (Worker secret) → signed JWT (HS256) | No third-party auth service |
| Local dev/test | `wrangler dev` + local D1 + curl in Git Bash | |
| Source control | GitHub (free) | |

### Free-tier constraints that shape the design
- Workers Free: **100,000 requests/day**, **10 ms CPU per request**, **50 subrequests/queries per invocation**.
- D1 Free: ~5M rows read/day, 100K rows written/day, 5 GB storage. Queries fail (no billing) when exceeded.
- Consequences:
  - **No slow password hashing (no bcrypt/PBKDF2 loops)** – CPU limit. Compare the admin password with a constant-time check and issue an HMAC-signed JWT.
  - **Add indexes** on all filtered/joined columns (D1 bills rows *scanned*).
  - **No N+1 queries.** The compare and dashboard endpoints must use a small, fixed number of queries (well under 50).
  - **No scraping or PDF parsing inside the Worker.**
- Cron Triggers are available on free (5 per account, 10 ms CPU each) but are **not needed in v1**.

---

## 3. Data sources, reliability classes and integrity rules

### 3.1 Reliability classes

| Class | Meaning | Examples |
|---|---|---|
| **A – Seed once** | Stable official information | Hospital names, addresses, phones, websites |
| **B – Reference only** | Historical/static; never presented as current | Sanctioned bed capacity (with year) |
| **C – Manually maintained** | Changes through the day; needs timestamp + source | General beds, ICU beds, ventilators, OPD schedules |
| **D – Simulated** | Not real | OPD queue, tokens, waiting times |

### 3.2 Official sources found (verify each before use)

| Purpose | Source |
|---|---|
| Delhi Govt hospital list (+ society hospitals, medical colleges) | https://health.delhi.gov.in/ (Services → Hospitals and Medical Colleges) and https://health.delhi.gov.in/health/delhi-govt-hospital |
| Delhi ICU bed dashboard | https://cfwcst.delhi.gov.in/healthdashboard/icu |
| Delhi EWS bed dashboard | https://cfwcst.delhi.gov.in/HealthDashboard/EWS |
| Central hospitals ICU/ventilator daily PDFs (VMMC & Safdarjung, AIIMS, RML, others) | https://vmmc-sjh.mohfw.gov.in/status-of-icu-beds |
| Health facilities geo portal | https://gsdl.org.in/hfw2/ |
| Hospital capacity / locations (open data) | https://data.opencity.in/dataset/delhi-health-centres |
| Economic Survey of Delhi, Statement 16.2 (agency-wise sanctioned beds) | https://delhiplanning.delhi.gov.in/ (Economic Survey, Health chapter) |
| Lok Nayak OPD schedule | https://lnjp.delhi.gov.in/sites/default/files/lnjp/marquee-files/opd_schedule_as_per_format_1.pdf |
| Lok Nayak citizen charter (registration timings) | https://lnjp.delhi.gov.in/hi/node/8284 |
| ASBH OPD schedule | https://asbh.delhi.gov.in/sites/default/files/asbh/opd_schedule.pdf |

### 3.3 Known data-quality facts (design around these)
- ICU availability is **updated manually by hospital staff, roughly 3 times a day** (Delhi High Court record). Displayed values matched reality in most cases, not all.
- Source PDFs contain errors (e.g. a unit listed with occupied > total). → The API **rejects** impossible values on entry and the admin UI must show a clear error.
- The Delhi ICU/EWS dashboards may restrict automated access. **Do not scrape them.** The admin reads them in a browser and enters values manually.
- Ventilator data exists only in some reports (e.g. central-hospital ICU PDFs). It is **optional** per hospital.
- OPD timings differ between pages of the same hospital. Every schedule row stores its own `source_url` and `verified_on`.
- Coverage of the Delhi ICU dashboard was incomplete when launched; current coverage is unverified.

### 3.4 Data Integrity Rules (strict)
1. **No fabricated availability.** If no source value exists → `report_status = 'unreported'` and numbers are `null`. The UI shows "Not reported", never zero and never "Available".
2. Every availability record has: `source_type`, `source_url` (where applicable), `reported_at` (as-of time stated by the source), and `recorded_at` (when the admin entered it).
3. Distinguish **reported** from **verified**. `verification = 'verified'` only if the admin confirmed against the source (or by phone). Default `unverified`.
4. **Sanctioned capacity ≠ operational ≠ vacant.** Capacity is stored in a separate table with a year label and is displayed as "Reference capacity (year)". It is never shown as current occupancy.
5. **Classification matters.** Delhi Government, MCD/NDMC, Central Government, and Society/Autonomous hospitals are separate categories. AIIMS, Safdarjung and RML must **not** appear as Delhi Government hospitals.
6. **Demo data is quarantined.** Records with `source_type = 'demo'` exist only in local/dev databases, always display a "DEMO DATA" badge, and are filtered out of the API in production (`ALLOW_DEMO_DATA=false`).
7. The queue module is always labeled **"Prototype / simulated queue – not connected to any hospital"**. Never mix it into availability data.
8. Show a standing disclaimer: *"Information is compiled from public sources and may be outdated. Confirm by phone before travelling or transferring a patient. In an emergency call 102 / 112."*

---

## 4. Hospital categories and seed dataset

### 4.1 Categories (`hospitals.category`)
- `delhi_govt` – Delhi Government hospitals
- `mcd_ndmc` – municipal hospitals (add later if wanted)
- `central_govt` – e.g. AIIMS, VMMC & Safdarjung, RML
- `society_autonomous` – society/autonomous institutes under the Delhi Government

### 4.2 Seed list (names only – fill other fields from official sources)
Do not invent addresses, phone numbers or coordinates. Leave `null` until verified and record `info_source_url` and `info_verified_on`.

**delhi_govt (30 per the official menu):** Acharya Shree Bhikshu Hospital (ASBH); Ambedkar Nagar Hospital; Aruna Asaf Ali Govt. Hospital; Attar Sain Jain Hospital; Ayurvedic and Unani Tibbia College and Hospital; B R Sur Homeopathic Medical College and Hospital; Babu Jagjivan Ram Memorial Hospital; Bhagwan Mahavir Hospital; Burari Hospital; Deen Dayal Upadhyay Hospital; Deep Chand Bandhu Hospital; Dr. Baba Saheb Ambedkar Hospital; Dr. Hedgewar Arogya Sansthan; Dr. N.C. Joshi Memorial Hospital; G.B. Pant Hospital (GIPMER); Guru Govind Singh Govt. Hospital; Guru Nanak Eye Center; Guru Teg Bahadur Hospital; Indira Gandhi Hospital; Jag Pravesh Chandra Hospital; Lal Bahadur Shastri Hospital; Lok Nayak Hospital (LNJP); Maharishi Valmiki Hospital; Nehru Homeopathic Medical College and Hospital; Pt. Madan Mohan Malviya Hospital; Rao Tula Ram Memorial Hospital; Sanjay Gandhi Memorial Hospital; Sardar Vallabh Bhai Patel Hospital; Satyawadi Raja Harish Chandra Hospital; Shri Dada Dev Matri Avum Shishu Chikitsalaya.

**society_autonomous (8):** Chacha Nehru Bal Chikitsalaya; Chaudhary Brahm Prakash Ayurved Charak Sansthan; Delhi State Cancer Institute; IHBAS; ILBS; Janakpuri Super Speciality Hospital; Maulana Azad Institute of Dental Sciences (MAIDS); Rajiv Gandhi Super Speciality Hospital.

**central_govt (those with published ICU reports):** AIIMS; VMMC & Safdarjung Hospital; Dr. Ram Manohar Lohia Hospital. (Others such as NITRD and VP Chest Institute are *unverified* – add only after confirming on the source page.)

Set `specialty_type` appropriately (general, ayush, homeopathy, eye, maternity_child, cancer, mental_health, dental, liver, super_speciality, other). Medical colleges themselves are not hospitals; do not seed them as separate rows.

### 4.3 Initial OPD coverage (5 hospitals, collected by admin with sources)
Start with ~5 hospitals and 8–12 common departments *where verified*. Candidates and what was found (**re-verify each before seeding**):
- **Lok Nayak** – registration Mon–Sat 7:30–11:30 AM; special/afternoon clinics Mon–Fri 1:00–2:00 PM (hospital OPD schedule and citizen charter). Note: another Lok Nayak-related page states 8–11 AM, so record the source used.
- **ASBH** – registration Mon–Fri 7:30 AM–12 PM, Sat 7:30–11 AM (ASBH OPD schedule PDF).
- **Rao Tula Ram Memorial Hospital**, **Sanjay Gandhi Memorial Hospital**, **GTB Hospital** – have OPD pages on their own sites; collect from there.

Do not populate every department of every hospital.

---

## 5. Database schema (Cloudflare D1 / SQLite)

All timestamps are **UTC ISO-8601 strings** (`2026-11-14T09:30:00Z`). The frontend displays them in **Asia/Kolkata**. `queue_date` is computed in **IST** (not UTC) so tokens roll over at local midnight.

Create as migration files (`backend/migrations/0001_init.sql`, etc.).

```sql
CREATE TABLE hospitals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  short_name TEXT,
  category TEXT NOT NULL CHECK (category IN ('delhi_govt','mcd_ndmc','central_govt','society_autonomous')),
  specialty_type TEXT NOT NULL DEFAULT 'general' CHECK (specialty_type IN
    ('general','ayush','homeopathy','eye','maternity_child','cancer','mental_health','dental','liver','super_speciality','other')),
  address TEXT,
  pincode TEXT,
  phone TEXT,
  website TEXT,
  latitude REAL CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
  longitude REAL CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180),
  info_source_url TEXT,
  info_verified_on TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);
CREATE INDEX idx_hospitals_category ON hospitals(category, is_active);

CREATE TABLE departments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE
);

-- OPD registration/clinic timings. One row per day. department_id NULL = hospital-wide registration.
CREATE TABLE opd_schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hospital_id INTEGER NOT NULL REFERENCES hospitals(id),
  department_id INTEGER REFERENCES departments(id),
  clinic_type TEXT NOT NULL DEFAULT 'morning' CHECK (clinic_type IN ('morning','special')),
  day_of_week INTEGER NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),  -- 1=Mon ... 7=Sun
  registration_start TEXT NOT NULL,   -- 'HH:MM' 24h
  registration_end TEXT NOT NULL,
  notes TEXT,
  source_url TEXT NOT NULL,
  verified_on TEXT NOT NULL,          -- 'YYYY-MM-DD'
  UNIQUE (hospital_id, department_id, clinic_type, day_of_week, registration_start)
);
CREATE INDEX idx_opd_hospital ON opd_schedules(hospital_id, day_of_week);

-- Reference capacity (historical/static). Either hospital-level or agency-level.
CREATE TABLE capacity_reference (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hospital_id INTEGER REFERENCES hospitals(id),
  agency_category TEXT,                -- used when the figure is agency-wide, not per hospital
  year_label TEXT NOT NULL,            -- e.g. '2021-22'
  sanctioned_beds INTEGER NOT NULL CHECK (sanctioned_beds >= 0),
  functional_beds INTEGER CHECK (functional_beds IS NULL OR functional_beds >= 0),
  source_url TEXT NOT NULL,
  note TEXT,
  CHECK (hospital_id IS NOT NULL OR agency_category IS NOT NULL)
);

-- Availability: ONE table; history = all rows; "current" = latest row per hospital+resource.
CREATE TABLE availability_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hospital_id INTEGER NOT NULL REFERENCES hospitals(id),
  resource_type TEXT NOT NULL CHECK (resource_type IN ('general_bed','icu_bed','ventilator')),
  report_status TEXT NOT NULL DEFAULT 'reported' CHECK (report_status IN ('reported','unreported')),
  total INTEGER, occupied INTEGER, vacant INTEGER,
  verification TEXT NOT NULL DEFAULT 'unverified' CHECK (verification IN ('unverified','verified')),
  verified_at TEXT,
  source_type TEXT NOT NULL CHECK (source_type IN
    ('official_dashboard','hospital_report','hospital_website','phone_confirmation','demo')),
  source_url TEXT,
  reported_at TEXT NOT NULL,           -- as-of time stated by the source
  recorded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  note TEXT,
  CHECK (report_status = 'unreported'
         OR (total IS NOT NULL AND occupied IS NOT NULL AND vacant IS NOT NULL
             AND total >= 0 AND occupied >= 0 AND occupied <= total AND vacant = total - occupied))
);
CREATE INDEX idx_avail_lookup ON availability_records(hospital_id, resource_type, reported_at DESC, id DESC);

CREATE VIEW current_availability AS
SELECT a.* FROM availability_records a
WHERE a.id = (
  SELECT b.id FROM availability_records b
  WHERE b.hospital_id = a.hospital_id AND b.resource_type = a.resource_type
  ORDER BY b.reported_at DESC, b.id DESC LIMIT 1
);

-- Simulated queue (prototype). No personal data is stored.
CREATE TABLE queue_config (
  hospital_id INTEGER NOT NULL REFERENCES hospitals(id),
  department_id INTEGER NOT NULL REFERENCES departments(id),
  avg_consult_minutes INTEGER NOT NULL CHECK (avg_consult_minutes > 0),
  active_doctors INTEGER NOT NULL CHECK (active_doctors >= 0),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  PRIMARY KEY (hospital_id, department_id)
);

CREATE TABLE tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hospital_id INTEGER NOT NULL REFERENCES hospitals(id),
  department_id INTEGER NOT NULL REFERENCES departments(id),
  queue_date TEXT NOT NULL,            -- 'YYYY-MM-DD' in IST
  token_number INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','serving','completed','cancelled','no_show')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
  UNIQUE (hospital_id, department_id, queue_date, token_number)
);
CREATE INDEX idx_tokens_queue ON tokens(hospital_id, department_id, queue_date, status, token_number);
```

**Derived rule:** on insert via API, if two of `total/occupied/vacant` are given, compute the third; if all three are given and inconsistent, reject (HTTP 422).

---

## 6. Conventions

- Base path: `/api`. JSON in/out. `Content-Type: application/json`.
- Success: `{ "data": ..., "meta": { ... } }` (meta for pagination etc.).
- Error: `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [ ... ] } }`.
- Status codes: 200, 201, 204, 400 (bad JSON), 401 (no/invalid token), 404, 409 (conflict), 422 (validation), 429 reserved, 500.
- Pagination: `?limit=20&offset=0` (max limit 100). Return `meta.total`.
- Validate all input with **zod** (or equivalent). Use **parameterised queries only** (never string-concatenate SQL).
- CORS: allow only the Pages frontend origin and `http://localhost:5173`.
- **Freshness** is computed by the API for each availability item from `reported_at`:
  - `fresh` < 6 h, `aging` 6–24 h, `stale` > 24 h (constants in one config file).
  - *(v1.2)* The `freshness` list filter and the dashboard counts look only at the hospital's **ICU** record. A hospital with no reported ICU data never matches a freshness filter, and `meta.total` and paging respect the filter.

---

## 7. REST API

### 7.1 Public endpoints (no auth)

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | `{status:"ok", time}` |
| GET | `/api/hospitals` | List. Query: `search`, `category`, `specialty`, `hasIcu=true`, `freshness=fresh\|aging\|stale`, `limit`, `offset` |
| GET | `/api/hospitals/:id` | Details + current availability (all 3 resource types, with freshness) + reference capacity + departments with OPD |
| GET | `/api/hospitals/compare?ids=1,2,3` | 2–3 hospitals side by side (single batched query set; 422 if outside 2–3 ids) |
| GET | `/api/hospitals/:id/availability` | Current availability per resource type |
| GET | `/api/hospitals/:id/availability/history` | Query: `resourceType`, `from`, `to`, `limit` (default 100). Ordered by `reported_at` |
| GET | `/api/hospitals/:id/opd` | OPD schedules (optionally `?day=1..7`) |
| GET | `/api/departments` | Master department list |
| GET | `/api/dashboard/summary` | Counts: listed hospitals, hospitals with fresh data, totals of reported general/ICU vacant & total (only from `reported` records), stale count |
| GET | `/api/queue/:hospitalId/:departmentId` | Today's queue summary: waiting count, currently serving tokens, config, `estimated_wait_for_new_token_minutes`, `queue_last_updated`, `simulated: true` |
| GET | `/api/queue/:hospitalId/:departmentId/tokens/:tokenNumber` | Patient lookup: status, patients ahead, estimated wait, last updated, `simulated: true` |

### 7.2 Admin endpoints (JWT required: `Authorization: Bearer <token>`)

| Method | Path | Description |
|---|---|---|
| POST | `/api/admin/login` | Body `{password}` → `{token, expiresAt}` (8 h). 401 on wrong password |
| POST | `/api/admin/hospitals` | Create hospital |
| PUT | `/api/admin/hospitals/:id` | Update hospital (sets `updated_at`) |
| DELETE | `/api/admin/hospitals/:id` | **Soft delete** (`is_active=0`) |
| POST | `/api/admin/availability` | Create availability record (validation per Section 5) |
| PATCH | `/api/admin/availability/:id` | Update `verification`, `note` only (history is otherwise immutable) |
| DELETE | `/api/admin/availability/:id` | Remove an erroneous entry |
| POST | `/api/admin/departments` | Create department |
| POST | `/api/admin/opd-schedules` | Create OPD schedule row (requires `source_url`, `verified_on`) |
| PUT | `/api/admin/opd-schedules/:id` | Update |
| DELETE | `/api/admin/opd-schedules/:id` | Delete |
| PUT | `/api/admin/capacity-reference` | Upsert reference capacity |
| PUT | `/api/admin/queue-config` | Upsert `{hospitalId, departmentId, avgConsultMinutes, activeDoctors}` |
| POST | `/api/admin/queue/tokens` | Issue next token `{hospitalId, departmentId}` → next number for today (IST) |
| PATCH | `/api/admin/queue/tokens/:id` | Change status (transition rules below) |
| POST | `/api/admin/queue/seed-demo` | Create demo tokens (dev/demo only) |
| POST | `/api/admin/queue/reset` | Delete today's tokens for a hospital+department (demo) |

**Token status transitions:**
`waiting → serving | cancelled | no_show` · `serving → completed | cancelled | no_show` · `completed/cancelled/no_show` are terminal. Invalid transition → 422.

---

## 8. Waiting-time calculation

Per token (same hospital + department + `queue_date`):

```
patientsAhead = COUNT(tokens WHERE status = 'waiting' AND token_number < thisToken)
estimatedWaitMinutes = ceil( patientsAhead × avg_consult_minutes / active_doctors )
```

Rules:
- Count **only waiting** tokens ahead (not the difference in token numbers).
- `active_doctors = 0` → `estimatedWaitMinutes = null`, message "No doctors currently active".
- Token already `serving` → wait `0`, message "Being served now".
- Token `completed/cancelled/no_show` → no estimate.
- For a *new* token (queue summary): `patientsAhead = COUNT(status='waiting')`.
- Always return `queue_last_updated` (latest `updated_at` among that queue's tokens and config) and `simulated: true`.
- Display as an **estimate, not a guaranteed appointment time.**

Worked example: 12 ahead × 10 min ÷ 2 doctors = **60 minutes**. Put this in a unit-style check in the smoke test.

---

## 9. Authentication and authorization

- Secrets (never committed): `ADMIN_PASSWORD`, `JWT_SECRET`. Local: `backend/.dev.vars` (git-ignored). Production: `wrangler secret put`.
- Login compares the submitted password to `ADMIN_PASSWORD` with a constant-time comparison, then returns a JWT (HS256, 8 h expiry) using Hono's JWT helper / Web Crypto.
- All `/api/admin/*` routes except `/login` use JWT middleware.
- No user table in v1 (single admin).
- Public GET endpoints never expose admin-only data.
- Basic abuse control: reject bodies over a small size limit; note that free Workers has a daily request cap (100K).

---

## 10. Testing the backend with curl (Git Bash)

### 10.1 Local setup
```bash
cd backend
npm install
npx wrangler d1 migrations apply resq --local
node scripts/seed.mjs           # or the agent's chosen seed command (local only)
npx wrangler dev                # API at http://127.0.0.1:8787
```
Put `ADMIN_PASSWORD=...` and `JWT_SECRET=...` and `ALLOW_DEMO_DATA=true` in `backend/.dev.vars`.

### 10.2 Git Bash tips
- Use **single quotes** around JSON bodies: `-d '{"password":"x"}'`.
- Use `127.0.0.1` rather than `localhost` if you see connection problems.
- `jq` is not installed by default; the script below uses `sed`/`grep` instead.
- Save `.sh` files with **LF** line endings (not CRLF).
- Run: `bash smoke-test.sh`

### 10.3 `backend/smoke-test.sh` – required structure
The agent creates and extends this script. It must exit non-zero on any failure.

```bash
#!/usr/bin/env bash
BASE="${BASE:-http://127.0.0.1:8787}"
PASS=0; FAIL=0

check() {  # check "name" expected_status actual_status
  if [ "$2" = "$3" ]; then echo "PASS  $1"; PASS=$((PASS+1));
  else echo "FAIL  $1 (expected $2, got $3)"; FAIL=$((FAIL+1)); fi
}
status() { curl -s -o /dev/null -w '%{http_code}' "$@"; }

# Examples the agent must extend:
check "health"            200 "$(status "$BASE/api/health")"
check "hospitals list"    200 "$(status "$BASE/api/hospitals?limit=5")"
check "hospital 404"      404 "$(status "$BASE/api/hospitals/999999")"
check "admin w/o token"   401 "$(status -X POST "$BASE/api/admin/availability" -H 'Content-Type: application/json' -d '{}')"
check "bad login"         401 "$(status -X POST "$BASE/api/admin/login" -H 'Content-Type: application/json' -d '{"password":"wrong"}')"

TOKEN=$(curl -s -X POST "$BASE/api/admin/login" -H 'Content-Type: application/json' \
  -d "{\"password\":\"$ADMIN_PASSWORD\"}" | sed -E 's/.*"token":"([^"]+)".*/\1/')

# ... authenticated CRUD, validation (occupied > total => 422), history ordering, compare (1 id => 422),
# ... token flow and the 12 x 10 / 2 = 60 minute example ...

echo "Passed: $PASS  Failed: $FAIL"
[ "$FAIL" -eq 0 ]
```

### 10.4 Required test coverage
- Success responses for every public endpoint
- 404 for unknown ids; 422 for invalid input (e.g. `occupied > total`, inconsistent vacant, bad dates, compare with wrong number of ids, invalid status transition)
- 401 for every admin route without a token and with a bad token
- Create → read → update → delete for hospitals, OPD schedules
- Availability: create, current reflects the newest `reported_at`, history is ordered, `unreported` stores nulls, verify via PATCH
- Freshness labels (`fresh/aging/stale`) for records with old `reported_at`
- Queue: token numbers increment per hospital+department+IST date, status transitions, patients-ahead counts only waiting tokens, `active_doctors=0` → null estimate, 12×10/2 → 60
- Demo-data filter: with `ALLOW_DEMO_DATA=false`, `source_type=demo` rows are not returned

Unit tests are **not required** beyond this script.

---

## 11. Frontend

React + Vite + TypeScript + Tailwind + React Router + Recharts. Mobile-first, readable, accessible (semantic HTML, sufficient contrast, labels on inputs, never colour as the only status signal).

### Global elements
- Persistent disclaimer banner (Section 3.4 rule 8)
- Freshness badge on every availability figure: **Fresh / Aging / Stale** with the "as of" time in IST and a source link
- "Not reported" state (never show 0 or "Available" without data)
- "DEMO DATA" and "Prototype / simulated queue" badges where applicable
- Loading and error states for every fetch

### Pages
| Route | Content |
|---|---|
| `/` Dashboard | Totals (listed hospitals, hospitals with fresh data, reported vacant/total general and ICU), stale-data count, a few featured hospitals |
| `/hospitals` | Search, filters (category, specialty, has ICU data, freshness), paginated cards with availability chips |
| `/hospitals/:id` | Details, contacts, website, current availability (3 resource types), source + timestamp, reference capacity with year, OPD schedule table, availability history chart (Recharts line chart, selectable resource), link to queue demo |
| `/compare` | Pick 2–3 hospitals; side-by-side table (category, general/ICU/ventilator vacant/total with freshness, OPD registration hours, data source) |
| `/queue` | Prototype queue: choose hospital + department, see waiting count and estimated wait; look up a token number to see status, patients ahead, estimate, last updated |
| `/for-hospitals` | *(v1.1, added)* Explains that direct hospital updates are planned but not available, and what "Not reported" means |
| `/admin/login` | *(v1.1: DEFERRED, not built)* Password form |
| `/admin` | *(v1.1: DEFERRED, not built)* Tabs: **Hospitals** (add/edit/deactivate), **Availability** (entry form with validation + recent history + verify button), **OPD schedules**, **Queue** (config, issue token, change statuses, reset demo) |

Token stored in memory (and `sessionStorage` is acceptable on the deployed site). Log out on any 401.

*(v1.1)* Built differently from the table above: `/` shows the API summary tiles and links (no featured-hospitals list); `/compare` is opened with `?ids=1,22` (2–3 ids); `/queue` keeps the chosen hospital and department in the URL.

### Frontend rules
- API base URL from `VITE_API_URL`.
- Never compute availability or wait times in the frontend; display what the API returns.
- Entry forms mirror backend validation messages.

---

## 12. Implementation phases and acceptance criteria

### Phase 1 – Data model and project setup
- Monorepo: `/backend`, `/frontend`, `README.md`, `.gitignore` (include `.dev.vars`, `node_modules`, `.wrangler`).
- Migrations from Section 5 apply cleanly to a local D1.
- **Accept:** `wrangler d1 migrations apply --local` succeeds; tables, view and indexes exist.

### Phase 2 – Seed
- Seed script inserts the hospital list (names + categories), departments, and **no availability** (except an optional `--demo` flag that creates clearly flagged demo rows for local use only).
- Seed script is idempotent (safe to re-run).
- **Accept:** `GET /api/hospitals` returns the seeded hospitals; all unknown fields are null.

### Phase 3 – Public read API
- Hospitals list/detail/compare, availability current/history, OPD, departments, dashboard summary.
- **Accept:** smoke tests for all public endpoints pass; list endpoint responds with a bounded number of queries.

### Phase 4 – Admin auth and write API
- Login, JWT middleware, hospital CRUD (soft delete), availability create/verify/delete, OPD schedules, capacity reference.
- **Accept:** all admin routes return 401 without a valid token; validation rejects impossible values (422); history ordering and "current" logic verified.

### Phase 5 – Queue simulation
- Queue config, token issue, status transitions, patient lookup, wait-time formula (Section 8).
- **Accept:** 12 × 10 ÷ 2 = 60 check passes; zero-doctor and terminal-status cases pass; every queue response contains `simulated: true`.

### Phase 6 – Backend freeze
- Full `smoke-test.sh` passes with **0 failures** from a clean local database.
- Short `backend/API.md` listing endpoints with one curl example each.
- **Do not begin Phase 7 until this passes.**

### Phase 7 – Frontend
- *(v1.1)* **Status:** public pages done (layout, list, detail, history chart, compare, queue, dashboard, For hospitals). Admin login and admin tabs deferred (see Section 1 exclusions).
- Build in order: layout + disclaimer → hospital list/detail → history chart → compare → queue page → admin login → admin tabs → dashboard.
- **Accept:** works at mobile and desktop widths; every status/freshness badge renders; ~~admin flows (add hospital, enter availability, issue token, change status) work against the local API~~ *(v1.1: admin flows deferred; the same operations are covered by the backend smoke test).*

### Phase 8 – Deployment (free)
1. Create a free Cloudflare account (no card). Do **not** enable R2.
2. `npx wrangler login`
3. `npx wrangler d1 create resq` → paste the `database_id` into `wrangler.toml`.
4. `npx wrangler d1 migrations apply resq --remote`
5. Run the seed against the remote DB (no demo flag).
6. `npx wrangler secret put ADMIN_PASSWORD` and `npx wrangler secret put JWT_SECRET`; set `ALLOW_DEMO_DATA=false`.
7. `npx wrangler deploy` → note the `*.workers.dev` URL.
8. Frontend: set `VITE_API_URL` to that URL, `npm run build`, then `npx wrangler pages deploy dist`.
9. Update the API's CORS allow-list with the `*.pages.dev` URL and redeploy.
10. Re-run `BASE=https://<worker-url> ADMIN_PASSWORD=... bash smoke-test.sh` (skip tests that need demo data).
- **Accept:** public site loads, admin can log in, an availability entry appears with correct freshness, disclaimer and simulated labels are visible.

---

## 13. Real data entry workflow (after deployment)

*(v1.1)* With the admin UI deferred, steps 2–4 below are done with scripts that call the admin API (see `backend/API.md`), not through a web form. The integrity rules are unchanged.

1. For each hospital, open the official source in a browser (Delhi ICU/EWS dashboards, the hospital's own bed-status page, or the central ICU PDF page).
2. Enter total / occupied (or vacant), the **as-of time shown by the source** as `reported_at`, the source type and URL.
3. If the source does not show a resource (e.g. ventilators), enter an `unreported` record or leave it absent. Do not estimate.
4. Mark `verified` only after checking against the source or a phone confirmation.
5. Re-check stale records; the UI will show them as Stale after 24 h.

---

## 14. Open items / unverified assumptions

- Current coverage and exact fields of the Delhi ICU/EWS dashboards were not inspected (access blocked for automated tools); confirm in a browser.
- Whether additional central hospitals (e.g. NITRD, VP Chest Institute) still publish ICU reports: unverified.
- Hospital-level sanctioned/functional bed figures: only agency-level 2021-22 figures were confirmed (Delhi Government: 14,244 sanctioned). Add hospital-level reference data only from a cited source.
- OPD timings must be re-verified per hospital at seeding time.
- Terms of use for each source were not reviewed; check them before reusing data.
- Cloudflare free-tier limits can change; recheck before deploying.
- *(v1.2, resolved)* `GET /api/dashboard/summary` returning `hospitals_with_fresh_data: 0` and `stale_data_count: 0` with non-zero bed totals was **correct**: it counts only ICU reports, and the demo rows were 12–21 h old (aging). The summary has no aging count. The Home tile is now labelled "Fresh ICU reports (under 6 h)".
- *(v1.1)* In production (`ALLOW_DEMO_DATA=false`) `seed-demo` returns 403, so the deployed queue page can only show its empty state unless queue data is created through the admin API.
- *(v1.2, resolved)* Admin endpoints that read a JSON body now return 400 `BAD_REQUEST` on an empty body (previously 500); with `{}` they return 422.
- *(v1.1)* A public contact line for hospitals has not been chosen; none is shown on `/for-hospitals`.

---

## 15. Definition of done

- Backend smoke test passes with zero failures.
- Frontend implements all pages in Section 11 *(v1.1: except the admin pages, which are deferred until a hospital collaboration exists; `/for-hospitals` documents this)*.
- Deployed on free tiers, no credit card.
- No fabricated availability anywhere; all figures carry source and timestamp; demo and simulated data are clearly labeled.

---

## 16. Changelog v1.2 (15 Nov 2026): backend reopened once, then re-frozen

Commit `6b1f215`, tag `backend-freeze-v1.2`.

- **Fixed:** `GET /api/hospitals?freshness=...`: `meta.total` ignored the filter and the filter ran after paging, so totals and pages were wrong (fresh, aging and stale all reported the same total). The filter now runs before count and paging, using the same `calculateFreshness` as the response. It still looks only at the hospital's ICU record.
- **Fixed:** admin endpoints that read a JSON body (15 body reads in `admin.ts`) returned 500 on an empty body; they now return 400 `BAD_REQUEST`. Unauthenticated requests still get 401 first.
- **Resolved, no bug:** `/api/dashboard/summary` counts only ICU reports; "0 fresh, 0 stale" is correct when every ICU report is 6–24 h old (aging). The Home tile label now says "Fresh ICU reports (under 6 h)".
- **Closed:** admin queue-token ids (moot while the admin UI is deferred); seed script summary zeros (cosmetic, left as is); demo filter (verified by hand).
- **Tests:** smoke test extended with 4 regression checks (empty body gives 400; `meta.total` equals the item count for each freshness value), now 118 checks.
- **Tooling:** `dev.sh` added (start, check, smoke, stop, logs).
