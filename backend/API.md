# ResQ API Documentation

**Base URL:** `/api`

**Version:** 1.0

---

## Conventions

### Response Format

**Success Response:**
```json
{
  "data": { ... },
  "meta": { ... }  // Optional, used for pagination
}
```

**Error Response:**
```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Human-readable error message",
    "details": [ ... ]  // Optional, validation errors
  }
}
```

### HTTP Status Codes

- `200 OK` - Successful GET/PUT/PATCH
- `201 Created` - Successful POST creating a resource
- `204 No Content` - Successful DELETE
- `400 Bad Request` - Malformed JSON
- `401 Unauthorized` - Missing or invalid authentication
- `404 Not Found` - Resource not found
- `409 Conflict` - Duplicate resource or constraint violation
- `422 Unprocessable Entity` - Validation error
- `500 Internal Server Error` - Server error

### Pagination

Query parameters for list endpoints:
- `limit` - Number of results (default: 20, max: 100)
- `offset` - Skip N results (default: 0)

Response includes `meta.total` for total count.

### Freshness Thresholds

Availability data is classified by age:
- **Fresh** - reported_at < 6 hours ago
- **Aging** - reported_at 6-24 hours ago
- **Stale** - reported_at > 24 hours ago

### IST Queue Date

Queue `queue_date` is computed in **IST (Asia/Kolkata, UTC+05:30)** so tokens roll over at local midnight, not UTC midnight.

### Field Naming Convention

**Known inconsistency:** Queue endpoints use mixed casing:
- **Queue lookup responses** use camelCase: `estimatedWaitMinutes`, `patientsAhead`, `queueDate`, `currentlyServing`, `waitingCount`
- **Token and config records** use snake_case: `token_number`, `avg_consult_minutes`, `active_doctors`, `queue_date`
- **All other endpoints** use snake_case for database fields

This is a known design artifact and will not be changed in v1.

---

## Public Endpoints (No Authentication Required)

### Health Check

**GET `/api/health`**

Health check endpoint.

```bash
curl http://127.0.0.1:8787/api/health
```

**Response:**
```json
{
  "status": "ok",
  "time": "2026-11-15T10:30:00Z"
}
```

---

### Hospitals

#### List Hospitals

**GET `/api/hospitals`**

List all active hospitals with current availability.

**Query Parameters:**
- `search` - Search by name (optional)
- `category` - Filter by category: `delhi_govt`, `mcd_ndmc`, `central_govt`, `society_autonomous` (optional)
- `specialty` - Filter by specialty type (optional)
- `hasIcu` - Filter hospitals with ICU data: `true` or `false` (optional)
- `freshness` - Filter by data freshness: `fresh`, `aging`, `stale` (optional)
- `limit` - Results per page (default: 20, max: 100)
- `offset` - Skip N results (default: 0)

```bash
curl "http://127.0.0.1:8787/api/hospitals?category=central_govt&limit=5"
```

**Response:**
```json
{
  "data": [
    {
      "id": 1,
      "name": "AIIMS",
      "category": "central_govt",
      "specialty_type": "super_speciality",
      "address": "...",
      "phone": "...",
      "website": "...",
      "availability": {
        "general_bed": {
          "total": 100,
          "occupied": 60,
          "vacant": 40,
          "freshness": "fresh",
          "reported_at": "2026-11-15T08:00:00Z"
        },
        "icu_bed": { ... },
        "ventilator": { ... }
      }
    }
  ],
  "meta": {
    "total": 42,
    "limit": 5,
    "offset": 0
  }
}
```

---

#### Get Hospital Details

**GET `/api/hospitals/:id`**

Get detailed information about a specific hospital.

```bash
curl http://127.0.0.1:8787/api/hospitals/1
```

**Response:**
```json
{
  "data": {
    "id": 1,
    "name": "AIIMS",
    "short_name": null,
    "category": "central_govt",
    "specialty_type": "super_speciality",
    "address": "Ansari Nagar, New Delhi",
    "pincode": "110029",
    "phone": "011-26588500",
    "website": "https://www.aiims.edu",
    "latitude": null,
    "longitude": null,
    "is_active": 1,
    "availability": {
      "general_bed": { ... },
      "icu_bed": { ... },
      "ventilator": { ... }
    },
    "capacity_reference": [
      {
        "year_label": "2021-22",
        "sanctioned_beds": 2500,
        "functional_beds": 2200,
        "source_url": "..."
      }
    ],
    "departments_with_opd": [
      { "id": 1, "name": "Cardiology", "slug": "cardiology" }
    ]
  }
}
```

---

#### Compare Hospitals

**GET `/api/hospitals/compare`**

Compare 2-3 hospitals side by side.

**Query Parameters:**
- `ids` - Comma-separated hospital IDs (required, must be 2-3 IDs)

```bash
curl "http://127.0.0.1:8787/api/hospitals/compare?ids=1,2,3"
```

**Response:**
```json
{
  "data": [
    {
      "id": 1,
      "name": "AIIMS",
      "category": "central_govt",
      "availability": { ... },
      "opd_hours": { ... }
    },
    { ... },
    { ... }
  ]
}
```

---

### Availability

#### Current Availability

**GET `/api/hospitals/:id/availability`**

Get current availability for all resource types.

```bash
curl http://127.0.0.1:8787/api/hospitals/1/availability
```

**Response:**
```json
{
  "data": {
    "general_bed": {
      "id": 123,
      "resource_type": "general_bed",
      "report_status": "reported",
      "total": 100,
      "occupied": 60,
      "vacant": 40,
      "verification": "verified",
      "verified_at": "2026-11-15T08:00:00Z",
      "source_type": "official_dashboard",
      "source_url": "...",
      "reported_at": "2026-11-15T08:00:00Z",
      "recorded_at": "2026-11-15T08:05:00Z",
      "freshness": "fresh"
    },
    "icu_bed": { ... },
    "ventilator": { ... }
  }
}
```

---

#### Availability History

**GET `/api/hospitals/:id/availability/history`**

Get historical availability records.

**Query Parameters:**
- `resourceType` - Filter by resource type: `general_bed`, `icu_bed`, `ventilator` (optional)
- `from` - Start date (ISO 8601) (optional)
- `to` - End date (ISO 8601) (optional)
- `limit` - Results per page (default: 100, max: 500)

```bash
curl "http://127.0.0.1:8787/api/hospitals/1/availability/history?resourceType=icu_bed&limit=50"
```

**Response:**
```json
{
  "data": [
    {
      "id": 125,
      "hospital_id": 1,
      "resource_type": "icu_bed",
      "total": 50,
      "occupied": 30,
      "vacant": 20,
      "reported_at": "2026-11-15T10:00:00Z",
      "freshness": "fresh"
    },
    { ... }
  ],
  "meta": {
    "total": 150,
    "limit": 50
  }
}
```

---

### OPD Schedules

#### Get OPD Schedules

**GET `/api/hospitals/:id/opd`**

Get OPD registration schedules for a hospital.

**Query Parameters:**
- `day` - Filter by day of week (1=Monday, 7=Sunday) (optional)

```bash
curl "http://127.0.0.1:8787/api/hospitals/1/opd?day=1"
```

**Response:**
```json
{
  "data": [
    {
      "id": 10,
      "hospital_id": 1,
      "department_id": 5,
      "department_name": "Cardiology",
      "clinic_type": "morning",
      "day_of_week": 1,
      "registration_start": "08:00",
      "registration_end": "11:00",
      "notes": null,
      "source_url": "https://...",
      "verified_on": "2026-11-14"
    }
  ]
}
```

---

### Departments

#### List Departments

**GET `/api/departments`**

Get master list of all departments.

```bash
curl http://127.0.0.1:8787/api/departments
```

**Response:**
```json
{
  "data": [
    { "id": 1, "name": "Cardiology", "slug": "cardiology" },
    { "id": 2, "name": "Neurology", "slug": "neurology" }
  ]
}
```

---

### Dashboard

#### Dashboard Summary

**GET `/api/dashboard/summary`**

Get overall statistics for the dashboard.

```bash
curl http://127.0.0.1:8787/api/dashboard/summary
```

**Response:**
```json
{
  "data": {
    "total_hospitals": 42,
    "hospitals_with_fresh_data": 28,
    "total_general_beds_vacant": 1250,
    "total_general_beds": 5000,
    "total_icu_beds_vacant": 180,
    "total_icu_beds": 800,
    "stale_data_count": 5
  }
}
```

---

### Queue Simulation (Public)

#### Queue Summary

**GET `/api/queue/:hospitalId/:departmentId`**

Get today's queue summary for a hospital and department (IST date).

```bash
curl http://127.0.0.1:8787/api/queue/1/5
```

**Response:**
```json
{
  "data": {
    "hospitalId": 1,
    "hospitalName": "AIIMS",
    "departmentId": 5,
    "departmentName": "Cardiology",
    "queueDate": "2026-11-15",
    "waitingCount": 12,
    "currentlyServing": [3, 7],
    "config": {
      "avgConsultMinutes": 10,
      "activeDoctors": 2
    },
    "estimatedWaitForNewTokenMinutes": 60,
    "queueLastUpdated": "2026-11-15T10:30:00Z",
    "simulated": true
  }
}
```

**Note:** Returns 404 if hospital/department not found or inactive. Returns 200 with `config: null` if no queue config exists.

---

#### Token Lookup

**GET `/api/queue/:hospitalId/:departmentId/tokens/:tokenNumber`**

Look up a specific token's status and estimated wait time.

```bash
curl http://127.0.0.1:8787/api/queue/1/5/tokens/15
```

**Response:**
```json
{
  "data": {
    "tokenNumber": 15,
    "status": "waiting",
    "patientsAhead": 8,
    "estimatedWaitMinutes": 40,
    "message": null,
    "queueDate": "2026-11-15",
    "createdAt": "2026-11-15T09:00:00Z",
    "updatedAt": "2026-11-15T09:00:00Z",
    "simulated": true
  }
}
```

**Status values:** `waiting`, `serving`, `completed`, `cancelled`, `no_show`

**Special cases:**
- `status: "serving"` → `estimatedWaitMinutes: 0`, `message: "Being served now"`
- `status: "completed|cancelled|no_show"` → `estimatedWaitMinutes: null`
- `activeDoctors: 0` → `estimatedWaitMinutes: null`, `message: "No doctors currently active"`

---

## Admin Endpoints (JWT Required)

All admin endpoints require `Authorization: Bearer <token>` header.

### Authentication

#### Admin Login

**POST `/api/admin/login`**

Authenticate and receive JWT token (valid for 8 hours).

**Request Body:**
```json
{
  "password": "your-admin-password"
}
```

```bash
curl -X POST http://127.0.0.1:8787/api/admin/login \
  -H 'Content-Type: application/json' \
  -d '{"password":"your-password"}'
```

**Response (200):**
```json
{
  "data": {
    "token": "eyJhbGciOiJIUzI1NiIs...",
    "expiresAt": "2026-11-15T18:30:00Z"
  }
}
```

**Response (401):** Invalid password

---

### Hospitals (Admin)

#### Create Hospital

**POST `/api/admin/hospitals`**

Create a new hospital.

**Request Body:**
```json
{
  "name": "New Hospital",
  "short_name": "NH",
  "category": "delhi_govt",
  "specialty_type": "general",
  "address": "123 Main St",
  "pincode": "110001",
  "phone": "011-12345678",
  "website": "https://example.com",
  "latitude": 28.6139,
  "longitude": 77.2090,
  "info_source_url": "https://source.com",
  "info_verified_on": "2026-11-14"
}
```

```bash
curl -X POST http://127.0.0.1:8787/api/admin/hospitals \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer YOUR_TOKEN' \
  -d '{"name":"Test Hospital","category":"delhi_govt"}'
```

**Response (201):** Created hospital object

**Validation:**
- `name` is required and unique
- `category` must be one of: `delhi_govt`, `mcd_ndmc`, `central_govt`, `society_autonomous`
- Unknown fields are rejected (422)

---

#### Update Hospital

**PUT `/api/admin/hospitals/:id`**

Update hospital information.

**Request Body:** Partial hospital object (all fields optional)

```bash
curl -X PUT http://127.0.0.1:8787/api/admin/hospitals/1 \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer YOUR_TOKEN' \
  -d '{"address":"Updated Address","phone":"011-99999999"}'
```

**Response (200):** Updated hospital object

---

#### Delete Hospital (Soft)

**DELETE `/api/admin/hospitals/:id`**

Soft delete a hospital (sets `is_active = 0`).

```bash
curl -X DELETE http://127.0.0.1:8787/api/admin/hospitals/1 \
  -H 'Authorization: Bearer YOUR_TOKEN'
```

**Response (204):** No content

---

### Departments (Admin)

#### Create Department

**POST `/api/admin/departments`**

Create a new department.

**Request Body:**
```json
{
  "name": "Cardiology",
  "slug": "cardiology"
}
```

```bash
curl -X POST http://127.0.0.1:8787/api/admin/departments \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer YOUR_TOKEN' \
  -d '{"name":"Cardiology","slug":"cardiology"}'
```

**Response (201):** Created department object

---

#### Delete Department

**DELETE `/api/admin/departments/:id`**

Delete a department. Returns 409 if department is still referenced by opd_schedules, queue_config, or tokens.

```bash
curl -X DELETE http://127.0.0.1:8787/api/admin/departments/5 \
  -H 'Authorization: Bearer YOUR_TOKEN'
```

**Response (204):** No content
**Response (409):** Department still referenced

---

### Availability (Admin)

#### Create Availability Record

**POST `/api/admin/availability`**

Create a new availability record.

**Request Body:**
```json
{
  "hospital_id": 1,
  "resource_type": "icu_bed",
  "report_status": "reported",
  "total": 50,
  "occupied": 30,
  "vacant": 20,
  "verification": "verified",
  "source_type": "official_dashboard",
  "source_url": "https://dashboard.gov.in",
  "reported_at": "2026-11-15T10:00:00Z",
  "note": "Updated from official source"
}
```

```bash
curl -X POST http://127.0.0.1:8787/api/admin/availability \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer YOUR_TOKEN' \
  -d '{"hospital_id":1,"resource_type":"icu_bed","total":50,"occupied":30,"source_type":"official_dashboard","reported_at":"2026-11-15T10:00:00Z"}'
```

**Response (201):** Created availability record

**Validation:**
- For `report_status: "reported"`: at least two of `total/occupied/vacant` must be provided; the third is computed
- `occupied <= total`
- `vacant = total - occupied`
- For `report_status: "unreported"`: `total`, `occupied`, `vacant` must be null

---

#### Update Availability Record

**PATCH `/api/admin/availability/:id`**

Update verification status and note only (history is otherwise immutable).

**Request Body:**
```json
{
  "verification": "verified",
  "note": "Confirmed by phone"
}
```

```bash
curl -X PATCH http://127.0.0.1:8787/api/admin/availability/123 \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer YOUR_TOKEN' \
  -d '{"verification":"verified"}'
```

**Response (200):** Updated availability record

---

#### Delete Availability Record

**DELETE `/api/admin/availability/:id`**

Delete an erroneous availability record.

```bash
curl -X DELETE http://127.0.0.1:8787/api/admin/availability/123 \
  -H 'Authorization: Bearer YOUR_TOKEN'
```

**Response (204):** No content

---

### OPD Schedules (Admin)

#### Create OPD Schedule

**POST `/api/admin/opd-schedules`**

Create an OPD schedule entry.

**Request Body:**
```json
{
  "hospital_id": 1,
  "department_id": 5,
  "clinic_type": "morning",
  "day_of_week": 1,
  "registration_start": "08:00",
  "registration_end": "11:00",
  "notes": "Closed on second Saturday",
  "source_url": "https://hospital.gov.in/opd",
  "verified_on": "2026-11-14"
}
```

```bash
curl -X POST http://127.0.0.1:8787/api/admin/opd-schedules \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer YOUR_TOKEN' \
  -d '{"hospital_id":1,"department_id":5,"day_of_week":1,"registration_start":"08:00","registration_end":"11:00","source_url":"https://example.com","verified_on":"2026-11-14"}'
```

**Response (201):** Created OPD schedule

**Validation:**
- `source_url` is required
- `verified_on` is required (format: YYYY-MM-DD)

---

#### Update OPD Schedule

**PUT `/api/admin/opd-schedules/:id`**

Update an OPD schedule.

**Request Body:** Partial OPD schedule (all fields optional except `hospital_id`)

```bash
curl -X PUT http://127.0.0.1:8787/api/admin/opd-schedules/10 \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer YOUR_TOKEN' \
  -d '{"registration_end":"12:00"}'
```

**Response (200):** Updated OPD schedule

---

#### Delete OPD Schedule

**DELETE `/api/admin/opd-schedules/:id`**

Delete an OPD schedule.

```bash
curl -X DELETE http://127.0.0.1:8787/api/admin/opd-schedules/10 \
  -H 'Authorization: Bearer YOUR_TOKEN'
```

**Response (204):** No content

---

### Capacity Reference (Admin)

#### Upsert Capacity Reference

**PUT `/api/admin/capacity-reference`**

Create or update reference capacity data (historical/static).

**Request Body:**
```json
{
  "hospital_id": 1,
  "agency_category": null,
  "year_label": "2021-22",
  "sanctioned_beds": 2500,
  "functional_beds": 2200,
  "source_url": "https://economic-survey.gov.in",
  "note": "From Economic Survey of Delhi"
}
```

```bash
curl -X PUT http://127.0.0.1:8787/api/admin/capacity-reference \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer YOUR_TOKEN' \
  -d '{"hospital_id":1,"year_label":"2021-22","sanctioned_beds":2500,"source_url":"https://example.com"}'
```

**Response (200/201):** Capacity reference record

**Validation:**
- Either `hospital_id` or `agency_category` must be provided
- `sanctioned_beds >= 0`

---

### Queue Config (Admin)

#### Upsert Queue Config

**PUT `/api/admin/queue-config`**

Create or update queue configuration.

**Request Body:**
```json
{
  "hospitalId": 1,
  "departmentId": 5,
  "avgConsultMinutes": 10,
  "activeDoctors": 2
}
```

```bash
curl -X PUT http://127.0.0.1:8787/api/admin/queue-config \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer YOUR_TOKEN' \
  -d '{"hospitalId":1,"departmentId":5,"avgConsultMinutes":10,"activeDoctors":2}'
```

**Response (200):** Queue config record

**Validation:**
- `avgConsultMinutes > 0`
- `activeDoctors >= 0`
- Hospital and department must exist (404)

---

#### Delete Queue Config

**DELETE `/api/admin/queue-config`**

Delete queue configuration.

**Request Body:**
```json
{
  "hospitalId": 1,
  "departmentId": 5
}
```

```bash
curl -X DELETE http://127.0.0.1:8787/api/admin/queue-config \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer YOUR_TOKEN' \
  -d '{"hospitalId":1,"departmentId":5}'
```

**Response (204):** No content
**Response (404):** Config not found

---

### Queue Tokens (Admin)

#### Issue Token

**POST `/api/admin/queue/tokens`**

Issue next token for today's queue (IST date).

**Request Body:**
```json
{
  "hospitalId": 1,
  "departmentId": 5
}
```

```bash
curl -X POST http://127.0.0.1:8787/api/admin/queue/tokens \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer YOUR_TOKEN' \
  -d '{"hospitalId":1,"departmentId":5}'
```

**Response (201):**
```json
{
  "data": {
    "id": 1001,
    "hospital_id": 1,
    "department_id": 5,
    "queue_date": "2026-11-15",
    "token_number": 15,
    "status": "waiting",
    "created_at": "2026-11-15T10:30:00Z",
    "updated_at": "2026-11-15T10:30:00Z"
  }
}
```

**Response (409):** Token conflict after retry

---

#### Update Token Status

**PATCH `/api/admin/queue/tokens/:id`**

Change token status (validates allowed transitions).

**Request Body:**
```json
{
  "status": "serving"
}
```

```bash
curl -X PATCH http://127.0.0.1:8787/api/admin/queue/tokens/1001 \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer YOUR_TOKEN' \
  -d '{"status":"serving"}'
```

**Response (200):** Updated token

**Valid transitions:**
- `waiting` → `serving | cancelled | no_show`
- `serving` → `completed | cancelled | no_show`
- `completed | cancelled | no_show` → (terminal, no transitions)

**Response (422):** Invalid transition

---

#### Seed Demo Tokens

**POST `/api/admin/queue/seed-demo`**

Create demo tokens for testing (only when `ALLOW_DEMO_DATA=true`).

**Request Body:**
```json
{
  "hospitalId": 1,
  "departmentId": 5,
  "count": 10
}
```

```bash
curl -X POST http://127.0.0.1:8787/api/admin/queue/seed-demo \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer YOUR_TOKEN' \
  -d '{"hospitalId":1,"departmentId":5,"count":10}'
```

**Response (201):** Success message with count
**Response (403):** Demo data not allowed
**Response (409):** Tokens already exist

---

#### Reset Queue

**POST `/api/admin/queue/reset`**

Delete all tokens for today's queue (IST date).

**Request Body:**
```json
{
  "hospitalId": 1,
  "departmentId": 5
}
```

```bash
curl -X POST http://127.0.0.1:8787/api/admin/queue/reset \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer YOUR_TOKEN' \
  -d '{"hospitalId":1,"departmentId":5}'
```

**Response (200):**
```json
{
  "data": {
    "message": "Tokens deleted",
    "hospitalId": 1,
    "departmentId": 5,
    "queueDate": "2026-11-15",
    "deletedCount": 15
  }
}
```

---

## Testing Demo Data Filter

The `ALLOW_DEMO_DATA=false` environment variable filters out availability records with `source_type='demo'` from public endpoints.

**To test manually:**

1. Set `ALLOW_DEMO_DATA=false` in production (via `wrangler secret put`)
2. Create an availability record with `source_type: "demo"`
3. Verify that:
   - The record does NOT appear in `/api/hospitals/:id/availability`
   - The record does NOT appear in `/api/hospitals/:id/availability/history`
   - The record does NOT appear in hospital list availability summaries
4. With `ALLOW_DEMO_DATA=true`, the same record should be visible

**Note:** This cannot be tested in the same test run as the smoke test requires `ALLOW_DEMO_DATA=true` to test the seed-demo endpoint.

---

## New Endpoints (Phase 6 Additions)

The following endpoints were added in Phase 6 to support self-contained smoke tests:

- **DELETE `/api/admin/departments/:id`** - Delete department (409 if referenced)
- **DELETE `/api/admin/queue-config`** - Delete queue config

These are not in the original spec but are necessary for comprehensive cleanup in automated tests.
