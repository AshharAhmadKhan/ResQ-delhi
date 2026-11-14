#!/usr/bin/env bash
#
# ResQ Backend Smoke Test
# Tests all public and admin API endpoints
#
# Usage: bash smoke-test.sh
# Requires: ADMIN_PASSWORD environment variable
#

set -e

# Check for required environment variable
if [ -z "$ADMIN_PASSWORD" ]; then
  echo "ERROR: ADMIN_PASSWORD environment variable is not set"
  echo "Usage: ADMIN_PASSWORD=your-password bash smoke-test.sh"
  exit 1
fi

BASE="${BASE:-http://127.0.0.1:8787}"
PASS=0
FAIL=0

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

check() {
  # check "test name" expected_status actual_status
  if [ "$2" = "$3" ]; then
    echo -e "${GREEN}PASS${NC}  $1"
    PASS=$((PASS+1))
  else
    echo -e "${RED}FAIL${NC}  $1 (expected $2, got $3)"
    FAIL=$((FAIL+1))
  fi
}

status() {
  # Get HTTP status code, strip whitespace and carriage returns
  curl -s -o /dev/null -w '%{http_code}' "$@" | tr -d '\r\n' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//'
}

echo "========================================="
echo "ResQ Backend Smoke Test"
echo "BASE: $BASE"
echo "========================================="
echo ""

# =============================================================================
# HEALTH CHECK
# =============================================================================
echo "=== Health Check ==="
check "health endpoint" 200 "$(status "$BASE/api/health")"
echo ""

# =============================================================================
# DEPARTMENTS
# =============================================================================
echo "=== Departments ==="
check "departments list" 200 "$(status "$BASE/api/departments")"
echo ""

# =============================================================================
# HOSPITALS
# =============================================================================
echo "=== Hospitals List ==="
check "hospitals list (default)" 200 "$(status "$BASE/api/hospitals")"
check "hospitals list (limit 5)" 200 "$(status "$BASE/api/hospitals?limit=5")"
check "hospitals list (search)" 200 "$(status "$BASE/api/hospitals?search=AIIMS")"
check "hospitals list (category filter)" 200 "$(status "$BASE/api/hospitals?category=central_govt")"
check "hospitals list (specialty filter)" 200 "$(status "$BASE/api/hospitals?specialty=general")"
check "hospitals list (hasIcu filter)" 200 "$(status "$BASE/api/hospitals?hasIcu=true")"
check "hospitals list (freshness=fresh)" 200 "$(status "$BASE/api/hospitals?freshness=fresh")"
check "hospitals list (freshness=aging)" 200 "$(status "$BASE/api/hospitals?freshness=aging")"
check "hospitals list (freshness=stale)" 200 "$(status "$BASE/api/hospitals?freshness=stale")"
check "hospitals list (freshness invalid)" 422 "$(status "$BASE/api/hospitals?freshness=invalid")"
check "hospitals list (invalid limit)" 422 "$(status "$BASE/api/hospitals?limit=999")"

# Check that list items contain availability object
RESPONSE=$(curl -s "$BASE/api/hospitals?limit=1")
if echo "$RESPONSE" | grep -q '"availability"'; then
  echo -e "${GREEN}PASS${NC}  hospitals list items contain availability object"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  hospitals list items missing availability object"
  FAIL=$((FAIL+1))
fi

# Check availability has all three resource types
if echo "$RESPONSE" | grep -q '"general_bed"' && echo "$RESPONSE" | grep -q '"icu_bed"' && echo "$RESPONSE" | grep -q '"ventilator"'; then
  echo -e "${GREEN}PASS${NC}  availability contains all three resource types"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  availability missing resource types"
  FAIL=$((FAIL+1))
fi

echo ""

# =============================================================================
# HOSPITAL DETAIL
# =============================================================================
echo "=== Hospital Detail ==="
check "hospital detail (LNJP)" 200 "$(status "$BASE/api/hospitals/22")"
check "hospital detail (AIIMS)" 200 "$(status "$BASE/api/hospitals/39")"
check "hospital detail (not found)" 404 "$(status "$BASE/api/hospitals/999999")"
check "hospital detail (invalid id)" 422 "$(status "$BASE/api/hospitals/abc")"
echo ""

# =============================================================================
# HOSPITAL COMPARE
# =============================================================================
echo "=== Hospital Compare ==="
check "compare 2 hospitals" 200 "$(status "$BASE/api/hospitals/compare?ids=22,39")"
check "compare 3 hospitals" 200 "$(status "$BASE/api/hospitals/compare?ids=22,39,40")"
check "compare 1 hospital (invalid)" 422 "$(status "$BASE/api/hospitals/compare?ids=22")"
check "compare 4 hospitals (invalid)" 422 "$(status "$BASE/api/hospitals/compare?ids=22,39,40,1")"
check "compare no ids" 422 "$(status "$BASE/api/hospitals/compare")"
check "compare non-existent" 404 "$(status "$BASE/api/hospitals/compare?ids=999998,999999")"
echo ""

# =============================================================================
# AVAILABILITY
# =============================================================================
echo "=== Availability ==="
check "availability current" 200 "$(status "$BASE/api/hospitals/22/availability")"
check "availability history" 200 "$(status "$BASE/api/hospitals/22/availability/history")"
check "availability history (with resourceType)" 200 "$(status "$BASE/api/hospitals/22/availability/history?resourceType=icu_bed")"
check "availability history (with limit)" 200 "$(status "$BASE/api/hospitals/22/availability/history?limit=10")"
check "availability for non-existent hospital" 404 "$(status "$BASE/api/hospitals/999999/availability")"
check "availability history (invalid resourceType)" 422 "$(status "$BASE/api/hospitals/22/availability/history?resourceType=invalid")"
echo ""

# =============================================================================
# OPD SCHEDULES
# =============================================================================
echo "=== OPD Schedules ==="
check "opd schedules" 200 "$(status "$BASE/api/hospitals/22/opd")"
check "opd schedules (with day filter)" 200 "$(status "$BASE/api/hospitals/22/opd?day=1")"
check "opd schedules (invalid day)" 422 "$(status "$BASE/api/hospitals/22/opd?day=8")"
check "opd for non-existent hospital" 404 "$(status "$BASE/api/hospitals/999999/opd")"
echo ""

# =============================================================================
# DASHBOARD
# =============================================================================
echo "=== Dashboard ==="
check "dashboard summary" 200 "$(status "$BASE/api/dashboard/summary")"
echo ""

# =============================================================================
# ADMIN AUTHENTICATION
# =============================================================================
echo "=== Admin Authentication ==="

# Generate unique suffix for test data to avoid collisions on re-run
SUFFIX=$(date +%s)$RANDOM

# Test wrong password
check "admin login (wrong password)" 401 "$(status -X POST "$BASE/api/admin/login" -H 'Content-Type: application/json' -d '{"password":"wrong-password"}')"

# Test successful login
LOGIN_RESPONSE=$(curl -s -X POST "$BASE/api/admin/login" -H 'Content-Type: application/json' -d "{\"password\":\"$ADMIN_PASSWORD\"}")
TOKEN=$(echo "$LOGIN_RESPONSE" | sed -E 's/.*"token":"([^"]+)".*/\1/' | tr -d '\r\n' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')

if [ -n "$TOKEN" ] && [ "$TOKEN" != "$LOGIN_RESPONSE" ]; then
  echo -e "${GREEN}PASS${NC}  admin login successful"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  admin login failed to return token"
  FAIL=$((FAIL+1))
  echo "Aborting admin tests (no token)"
  exit 1
fi

# Verify token works by creating a test hospital
CREATE_TEST_HOSPITAL=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/admin/hospitals" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"name\":\"ZZ Smoke Test Hospital $SUFFIX\",\"category\":\"delhi_govt\"}")

HTTP_STATUS=$(echo "$CREATE_TEST_HOSPITAL" | tail -1 | tr -d '\r\n' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
RESPONSE_BODY=$(echo "$CREATE_TEST_HOSPITAL" | sed '$d')

if [ "$HTTP_STATUS" = "201" ]; then
  HOSPITAL_ID=$(echo "$RESPONSE_BODY" | sed -E 's/.*"id":([0-9]+).*/\1/' | tr -d '\r\n' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')
  echo -e "${GREEN}PASS${NC}  token authentication works (created test hospital id: $HOSPITAL_ID)"
  PASS=$((PASS+1))
else
  if [ "$HTTP_STATUS" = "401" ]; then
    echo -e "${RED}FAIL${NC}  Token rejected (401): JWT verification is failing"
  else
    echo -e "${RED}FAIL${NC}  Admin request failed (status: $HTTP_STATUS): $RESPONSE_BODY"
  fi
  FAIL=$((FAIL+1))
  exit 1
fi

# Test admin routes require authentication
check "hospitals create (no token)" 401 "$(status -X POST "$BASE/api/admin/hospitals" -H 'Content-Type: application/json' -d '{}')"
check "hospitals create (bad token)" 401 "$(status -X POST "$BASE/api/admin/hospitals" -H 'Content-Type: application/json' -H 'Authorization: Bearer bad-token' -d '{}')"
check "availability create (no token)" 401 "$(status -X POST "$BASE/api/admin/availability" -H 'Content-Type: application/json' -d '{}')"
check "departments create (no token)" 401 "$(status -X POST "$BASE/api/admin/departments" -H 'Content-Type: application/json' -d '{}')"
echo ""

# =============================================================================
# ADMIN CRUD - HOSPITALS
# =============================================================================
echo "=== Admin CRUD - Hospitals ==="

# Use the test hospital already created in authentication section
echo -e "${GREEN}PASS${NC}  using test hospital from auth check (id: $HOSPITAL_ID)"
PASS=$((PASS+1))

# Read hospital
check "read hospital" 200 "$(status "$BASE/api/hospitals/$HOSPITAL_ID")"

# Update hospital
check "update hospital" 200 "$(status -X PUT "$BASE/api/admin/hospitals/$HOSPITAL_ID" -H 'Content-Type: application/json' -H "Authorization: Bearer $TOKEN" -d '{"address":"123 Test Street"}')"

# Soft delete hospital
check "delete hospital" 204 "$(status -X DELETE "$BASE/api/admin/hospitals/$HOSPITAL_ID" -H "Authorization: Bearer $TOKEN")"

# Verify soft delete: public API must hide the deactivated hospital
check "soft deleted hospital hidden (public detail 404)" 404 "$(status "$BASE/api/hospitals/$HOSPITAL_ID")"

echo ""

# =============================================================================
# ADMIN CRUD - AVAILABILITY
# =============================================================================
echo "=== Admin CRUD - Availability ==="

# Test validation: occupied > total should return 422
check "availability validation (occupied > total)" 422 "$(status -X POST "$BASE/api/admin/availability" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"hospital_id":1,"resource_type":"general_bed","report_status":"reported","total":10,"occupied":20,"vacant":0,"source_type":"demo","reported_at":"2026-11-14T10:00:00Z"}')"

# Test validation: inconsistent vacant (10 - 3 != 5)
check "availability validation (inconsistent vacant)" 422 "$(status -X POST "$BASE/api/admin/availability" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"hospital_id":1,"resource_type":"general_bed","report_status":"reported","total":10,"occupied":3,"vacant":5,"source_type":"demo","reported_at":"2026-11-14T10:00:00Z"}')"

# Create availability record (compute vacant from total and occupied)
CREATE_AVAIL=$(curl -s -X POST "$BASE/api/admin/availability" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"hospital_id":1,"resource_type":"general_bed","report_status":"reported","total":100,"occupied":40,"source_type":"phone_confirmation","reported_at":"2026-11-14T12:00:00Z","note":"Smoke test record"}')

AVAIL_ID=$(echo "$CREATE_AVAIL" | sed -E 's/.*"id":([0-9]+).*/\1/')

if [ -n "$AVAIL_ID" ] && [ "$AVAIL_ID" -gt 0 ] 2>/dev/null; then
  echo -e "${GREEN}PASS${NC}  create availability (id: $AVAIL_ID)"
  PASS=$((PASS+1))
  
  # Verify vacant was computed (100 - 40 = 60)
  VACANT=$(echo "$CREATE_AVAIL" | sed -E 's/.*"vacant":([0-9]+).*/\1/')
  if [ "$VACANT" = "60" ]; then
    echo -e "${GREEN}PASS${NC}  vacant computed correctly (60)"
    PASS=$((PASS+1))
  else
    echo -e "${RED}FAIL${NC}  vacant computation (expected 60, got $VACANT)"
    FAIL=$((FAIL+1))
  fi
else
  echo -e "${RED}FAIL${NC}  create availability failed"
  FAIL=$((FAIL+1))
fi

# Create unreported record (should have nulls)
CREATE_UNREPORTED=$(curl -s -X POST "$BASE/api/admin/availability" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"hospital_id":1,"resource_type":"icu_bed","report_status":"unreported","source_type":"official_dashboard","reported_at":"2026-11-14T12:00:00Z"}')

UNREPORTED_ID=$(echo "$CREATE_UNREPORTED" | sed -E 's/.*"id":([0-9]+).*/\1/')

if echo "$CREATE_UNREPORTED" | grep -q '"total":null' && echo "$CREATE_UNREPORTED" | grep -q '"occupied":null' && echo "$CREATE_UNREPORTED" | grep -q '"vacant":null'; then
  echo -e "${GREEN}PASS${NC}  unreported stores nulls (id: $UNREPORTED_ID)"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  unreported record validation"
  FAIL=$((FAIL+1))
fi

# PATCH to verify the record
PATCH_VERIFY=$(curl -s -X PATCH "$BASE/api/admin/availability/$AVAIL_ID" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"verification":"verified","note":"Verified by smoke test"}')

if echo "$PATCH_VERIFY" | grep -q '"verification":"verified"' && echo "$PATCH_VERIFY" | grep -q '"verified_at"'; then
  echo -e "${GREEN}PASS${NC}  PATCH verify sets verification and verified_at"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  PATCH verify"
  FAIL=$((FAIL+1))
fi

# Create newer record to test "current" logic
sleep 1
CREATE_NEWER=$(curl -s -X POST "$BASE/api/admin/availability" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"hospital_id":1,"resource_type":"general_bed","report_status":"reported","total":100,"occupied":50,"vacant":50,"source_type":"phone_confirmation","reported_at":"2026-11-14T13:00:00Z","note":"Newer record"}')

NEWER_ID=$(echo "$CREATE_NEWER" | sed -E 's/.*"id":([0-9]+).*/\1/')

# Check current availability reflects the newer reported_at
CURRENT_AVAIL=$(curl -s "$BASE/api/hospitals/1/availability")
if echo "$CURRENT_AVAIL" | grep -q '2026-11-14T13:00:00Z'; then
  echo -e "${GREEN}PASS${NC}  current availability reflects newest reported_at"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  current availability logic"
  FAIL=$((FAIL+1))
fi

# Check history ordering (newest first)
HISTORY=$(curl -s "$BASE/api/hospitals/1/availability/history?resourceType=general_bed&limit=2")
FIRST_TIME=$(echo "$HISTORY" | grep -o '"reported_at":"[^"]*"' | head -1 | sed 's/"reported_at":"//' | sed 's/"//')
if [ "$FIRST_TIME" = "2026-11-14T13:00:00Z" ]; then
  echo -e "${GREEN}PASS${NC}  history ordered by reported_at DESC"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  history ordering"
  FAIL=$((FAIL+1))
fi

echo ""

# =============================================================================
# ADMIN CRUD - DEPARTMENTS
# =============================================================================
echo "=== Admin CRUD - Departments ==="

CREATE_DEPT=$(curl -s -X POST "$BASE/api/admin/departments" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"name\":\"ZZ Test Department $SUFFIX\",\"slug\":\"zz-test-dept-$SUFFIX\"}")

DEPT_ID=$(echo "$CREATE_DEPT" | sed -E 's/.*"id":([0-9]+).*/\1/')

if [ -n "$DEPT_ID" ] && [ "$DEPT_ID" -gt 0 ] 2>/dev/null; then
  echo -e "${GREEN}PASS${NC}  create department (id: $DEPT_ID)"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  create department failed"
  FAIL=$((FAIL+1))
fi

echo ""

# =============================================================================
# ADMIN CRUD - OPD SCHEDULES
# =============================================================================
echo "=== Admin CRUD - OPD Schedules ==="

# Create OPD schedule
CREATE_OPD=$(curl -s -X POST "$BASE/api/admin/opd-schedules" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospital_id\":1,\"department_id\":$DEPT_ID,\"clinic_type\":\"morning\",\"day_of_week\":1,\"registration_start\":\"08:00\",\"registration_end\":\"11:00\",\"source_url\":\"https://example.com/opd\",\"verified_on\":\"2026-11-14\"}")

OPD_ID=$(echo "$CREATE_OPD" | sed -E 's/.*"id":([0-9]+).*/\1/')

if [ -n "$OPD_ID" ] && [ "$OPD_ID" -gt 0 ] 2>/dev/null; then
  echo -e "${GREEN}PASS${NC}  create OPD schedule (id: $OPD_ID)"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  create OPD schedule failed"
  FAIL=$((FAIL+1))
fi

# Update OPD schedule
check "update OPD schedule" 200 "$(status -X PUT "$BASE/api/admin/opd-schedules/$OPD_ID" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"registration_end":"12:00"}')"

# Delete OPD schedule
check "delete OPD schedule" 204 "$(status -X DELETE "$BASE/api/admin/opd-schedules/$OPD_ID" -H "Authorization: Bearer $TOKEN")"

echo ""

# =============================================================================
# QUEUE SIMULATION - PUBLIC ENDPOINTS
# =============================================================================
# Reset every queue this script touches, so re-runs start from token 1
reset_queues() {
  for pair in "1 2" "1 $DEPT_ID" "22 1" "22 3" "22 4"; do
    read -r h d <<< "$pair"
    curl -s -X POST "$BASE/api/admin/queue/reset" \
      -H 'Content-Type: application/json' \
      -H "Authorization: Bearer $TOKEN" \
      -d "{\"hospitalId\":$h,\"departmentId\":$d}" > /dev/null
  done
}
reset_queues
echo "=== Queue Simulation - Public Endpoints ==="

# Create a test queue config for hospital 1, department 1
curl -s -X PUT "$BASE/api/admin/queue-config" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"hospitalId":1,"departmentId":1,"avgConsultMinutes":10,"activeDoctors":2}' > /dev/null

# Test queue summary endpoint
check "queue summary" 200 "$(status "$BASE/api/queue/1/1")"

# Check that queue summary contains simulated:true
QUEUE_SUMMARY=$(curl -s "$BASE/api/queue/1/1")
if echo "$QUEUE_SUMMARY" | grep -q '"simulated":true'; then
  echo -e "${GREEN}PASS${NC}  queue summary contains simulated:true"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  queue summary missing simulated:true"
  FAIL=$((FAIL+1))
fi

# Test 404 for unknown hospital
check "queue summary (hospital not found)" 404 "$(status "$BASE/api/queue/999999/1")"

# Test 404 for unknown department
check "queue summary (department not found)" 404 "$(status "$BASE/api/queue/1/999999")"

# Test token lookup 404 (no tokens yet)
check "token lookup (not found)" 404 "$(status "$BASE/api/queue/1/1/tokens/1")"

echo ""

# =============================================================================
# QUEUE SIMULATION - ADMIN ENDPOINTS (AUTH)
# =============================================================================
echo "=== Queue Simulation - Admin Auth ==="

check "queue-config (no token)" 401 "$(status -X PUT "$BASE/api/admin/queue-config" -H 'Content-Type: application/json' -d '{}')"
check "queue-config (bad token)" 401 "$(status -X PUT "$BASE/api/admin/queue-config" -H 'Content-Type: application/json' -H 'Authorization: Bearer bad-token' -d '{}')"
check "issue token (no token)" 401 "$(status -X POST "$BASE/api/admin/queue/tokens" -H 'Content-Type: application/json' -d '{}')"
check "update token status (no token)" 401 "$(status -X PATCH "$BASE/api/admin/queue/tokens/1" -H 'Content-Type: application/json' -d '{}')"
check "reset queue (no token)" 401 "$(status -X POST "$BASE/api/admin/queue/reset" -H 'Content-Type: application/json' -d '{}')"

echo ""

# =============================================================================
# QUEUE SIMULATION - QUEUE CONFIG
# =============================================================================
echo "=== Queue Simulation - Queue Config ==="

# Create queue config for test department
CREATE_CONFIG=$(curl -s -X PUT "$BASE/api/admin/queue-config" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospitalId\":1,\"departmentId\":$DEPT_ID,\"avgConsultMinutes\":15,\"activeDoctors\":3}")

if echo "$CREATE_CONFIG" | grep -q '"avg_consult_minutes":15' && echo "$CREATE_CONFIG" | grep -q '"active_doctors":3'; then
  echo -e "${GREEN}PASS${NC}  queue-config create"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  queue-config create"
  FAIL=$((FAIL+1))
fi

# Update queue config (upsert)
UPDATE_CONFIG=$(curl -s -X PUT "$BASE/api/admin/queue-config" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospitalId\":1,\"departmentId\":$DEPT_ID,\"avgConsultMinutes\":20,\"activeDoctors\":4}")

if echo "$UPDATE_CONFIG" | grep -q '"avg_consult_minutes":20' && echo "$UPDATE_CONFIG" | grep -q '"active_doctors":4'; then
  echo -e "${GREEN}PASS${NC}  queue-config update (upsert)"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  queue-config update"
  FAIL=$((FAIL+1))
fi

# Test validation: avgConsultMinutes must be > 0
check "queue-config (avgConsultMinutes = 0)" 422 "$(status -X PUT "$BASE/api/admin/queue-config" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospitalId\":1,\"departmentId\":$DEPT_ID,\"avgConsultMinutes\":0,\"activeDoctors\":2}")"

# Test validation: activeDoctors cannot be negative
check "queue-config (activeDoctors < 0)" 422 "$(status -X PUT "$BASE/api/admin/queue-config" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospitalId\":1,\"departmentId\":$DEPT_ID,\"avgConsultMinutes\":10,\"activeDoctors\":-1}")"

# Test 404 for unknown hospital
check "queue-config (hospital not found)" 404 "$(status -X PUT "$BASE/api/admin/queue-config" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"hospitalId":999999,"departmentId":1,"avgConsultMinutes":10,"activeDoctors":2}')"

echo ""

# =============================================================================
# QUEUE SIMULATION - TOKEN MANAGEMENT
# =============================================================================
echo "=== Queue Simulation - Token Management ==="

# Clean up any existing tokens for our test queue
curl -s -X POST "$BASE/api/admin/queue/reset" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospitalId\":1,\"departmentId\":$DEPT_ID}" > /dev/null

# Issue first token (should be number 1)
ISSUE_TOKEN1=$(curl -s -X POST "$BASE/api/admin/queue/tokens" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospitalId\":1,\"departmentId\":$DEPT_ID}")

TOKEN1_ID=$(echo "$ISSUE_TOKEN1" | sed -E 's/.*"id":([0-9]+).*/\1/')
TOKEN1_NUM=$(echo "$ISSUE_TOKEN1" | sed -E 's/.*"token_number":([0-9]+).*/\1/')

if [ "$TOKEN1_NUM" = "1" ]; then
  echo -e "${GREEN}PASS${NC}  first token number is 1"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  first token number (expected 1, got $TOKEN1_NUM)"
  FAIL=$((FAIL+1))
fi

# Issue second token (should be number 2)
ISSUE_TOKEN2=$(curl -s -X POST "$BASE/api/admin/queue/tokens" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospitalId\":1,\"departmentId\":$DEPT_ID}")

TOKEN2_NUM=$(echo "$ISSUE_TOKEN2" | sed -E 's/.*"token_number":([0-9]+).*/\1/')

if [ "$TOKEN2_NUM" = "2" ]; then
  echo -e "${GREEN}PASS${NC}  second token number is 2"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  second token number (expected 2, got $TOKEN2_NUM)"
  FAIL=$((FAIL+1))
fi

# Issue third token (should be number 3)
ISSUE_TOKEN3=$(curl -s -X POST "$BASE/api/admin/queue/tokens" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospitalId\":1,\"departmentId\":$DEPT_ID}")

TOKEN3_NUM=$(echo "$ISSUE_TOKEN3" | sed -E 's/.*"token_number":([0-9]+).*/\1/')

if [ "$TOKEN3_NUM" = "3" ]; then
  echo -e "${GREEN}PASS${NC}  third token number is 3"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  third token number (expected 3, got $TOKEN3_NUM)"
  FAIL=$((FAIL+1))
fi

# Test that a different department starts at 1 again
ISSUE_DIFF_DEPT=$(curl -s -X POST "$BASE/api/admin/queue/tokens" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"hospitalId":1,"departmentId":2}')

DIFF_DEPT_NUM=$(echo "$ISSUE_DIFF_DEPT" | sed -E 's/.*"token_number":([0-9]+).*/\1/')

if [ "$DIFF_DEPT_NUM" = "1" ]; then
  echo -e "${GREEN}PASS${NC}  different department starts at token 1"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  different department token number (expected 1, got $DIFF_DEPT_NUM)"
  FAIL=$((FAIL+1))
fi

echo ""

# =============================================================================
# QUEUE SIMULATION - STATUS TRANSITIONS
# =============================================================================
echo "=== Queue Simulation - Status Transitions ==="

# Test valid transition: waiting -> serving
check "status transition (waiting -> serving)" 200 "$(status -X PATCH "$BASE/api/admin/queue/tokens/$TOKEN1_ID" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"status":"serving"}')"

# Test valid transition: serving -> completed
check "status transition (serving -> completed)" 200 "$(status -X PATCH "$BASE/api/admin/queue/tokens/$TOKEN1_ID" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"status":"completed"}')"

# Test invalid transition: completed -> waiting (terminal status)
check "status transition (completed -> waiting, invalid)" 422 "$(status -X PATCH "$BASE/api/admin/queue/tokens/$TOKEN1_ID" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"status":"waiting"}')"

# Test invalid transition: waiting -> completed (must go through serving)
ISSUE_TOKEN_FOR_TRANS=$(curl -s -X POST "$BASE/api/admin/queue/tokens" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospitalId\":1,\"departmentId\":$DEPT_ID}")

TOKEN_TRANS_ID=$(echo "$ISSUE_TOKEN_FOR_TRANS" | sed -E 's/.*"id":([0-9]+).*/\1/')

check "status transition (waiting -> completed, invalid)" 422 "$(status -X PATCH "$BASE/api/admin/queue/tokens/$TOKEN_TRANS_ID" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"status":"completed"}')"

echo ""

# =============================================================================
# QUEUE SIMULATION - WAIT TIME CALCULATION
# =============================================================================
echo "=== Queue Simulation - Wait Time Calculation ==="

# Clean up and create a controlled test scenario
curl -s -X POST "$BASE/api/admin/queue/reset" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"hospitalId":22,"departmentId":1}' > /dev/null

# Set config: 10 min per patient, 2 doctors
curl -s -X PUT "$BASE/api/admin/queue-config" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"hospitalId":22,"departmentId":1,"avgConsultMinutes":10,"activeDoctors":2}' > /dev/null

# Create 12 waiting tokens
for i in {1..12}; do
  curl -s -X POST "$BASE/api/admin/queue/tokens" \
    -H 'Content-Type: application/json' \
    -H "Authorization: Bearer $TOKEN" \
    -d '{"hospitalId":22,"departmentId":1}' > /dev/null
done

# Create token 13 (the one we'll check)
ISSUE_TOKEN13=$(curl -s -X POST "$BASE/api/admin/queue/tokens" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"hospitalId":22,"departmentId":1}')

TOKEN13_NUM=$(echo "$ISSUE_TOKEN13" | sed -E 's/.*"token_number":([0-9]+).*/\1/')

# Check wait time for token 13 (12 ahead * 10 min / 2 doctors = 60 minutes)
TOKEN13_LOOKUP=$(curl -s "$BASE/api/queue/22/1/tokens/$TOKEN13_NUM")
TOKEN13_WAIT=$(echo "$TOKEN13_LOOKUP" | sed -E 's/.*"estimatedWaitMinutes":([0-9]+).*/\1/')
TOKEN13_AHEAD=$(echo "$TOKEN13_LOOKUP" | sed -E 's/.*"patientsAhead":([0-9]+).*/\1/')

if [ "$TOKEN13_AHEAD" = "12" ]; then
  echo -e "${GREEN}PASS${NC}  patientsAhead is 12"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  patientsAhead (expected 12, got $TOKEN13_AHEAD)"
  FAIL=$((FAIL+1))
fi

if [ "$TOKEN13_WAIT" = "60" ]; then
  echo -e "${GREEN}PASS${NC}  wait time calculation (12 × 10 / 2 = 60 minutes)"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  wait time calculation (expected 60, got $TOKEN13_WAIT)"
  FAIL=$((FAIL+1))
fi

# Test serving token => wait 0
curl -s -X PUT "$BASE/api/admin/queue-config" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"hospitalId":22,"departmentId":3,"avgConsultMinutes":10,"activeDoctors":2}' > /dev/null

DEPT3_TOKEN1=$(curl -s -X POST "$BASE/api/admin/queue/tokens" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"hospitalId":22,"departmentId":3}')

DEPT3_TOKEN1_ID=$(echo "$DEPT3_TOKEN1" | sed -E 's/.*"id":([0-9]+).*/\1/')

# Change to serving
curl -s -X PATCH "$BASE/api/admin/queue/tokens/$DEPT3_TOKEN1_ID" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"status":"serving"}' > /dev/null

# Check that serving token has wait 0
SERVING_LOOKUP=$(curl -s "$BASE/api/queue/22/3/tokens/1")
SERVING_WAIT=$(echo "$SERVING_LOOKUP" | sed -E 's/.*"estimatedWaitMinutes":([0-9]+).*/\1/')

if [ "$SERVING_WAIT" = "0" ] && echo "$SERVING_LOOKUP" | grep -q '"message":"Being served now"'; then
  echo -e "${GREEN}PASS${NC}  serving token has wait 0 and correct message"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  serving token wait time"
  FAIL=$((FAIL+1))
fi

# Mark as completed and verify no estimate
curl -s -X PATCH "$BASE/api/admin/queue/tokens/$DEPT3_TOKEN1_ID" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"status":"completed"}' > /dev/null

COMPLETED_LOOKUP=$(curl -s "$BASE/api/queue/22/3/tokens/1")

if echo "$COMPLETED_LOOKUP" | grep -q '"estimatedWaitMinutes":null' && echo "$COMPLETED_LOOKUP" | grep -q '"status":"completed"'; then
  echo -e "${GREEN}PASS${NC}  terminal token has null estimate"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  terminal token estimate"
  FAIL=$((FAIL+1))
fi

# Test activeDoctors = 0 => null estimate
curl -s -X PUT "$BASE/api/admin/queue-config" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"hospitalId":22,"departmentId":4,"avgConsultMinutes":10,"activeDoctors":0}' > /dev/null

curl -s -X POST "$BASE/api/admin/queue/tokens" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"hospitalId":22,"departmentId":4}' > /dev/null

ZERO_DOCTORS_LOOKUP=$(curl -s "$BASE/api/queue/22/4/tokens/1")

if echo "$ZERO_DOCTORS_LOOKUP" | grep -q '"estimatedWaitMinutes":null' && echo "$ZERO_DOCTORS_LOOKUP" | grep -q '"message":"No doctors currently active"'; then
  echo -e "${GREEN}PASS${NC}  activeDoctors=0 gives null estimate and correct message"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  activeDoctors=0 handling"
  FAIL=$((FAIL+1))
fi

# Verify every queue response contains simulated:true
if echo "$TOKEN13_LOOKUP" | grep -q '"simulated":true'; then
  echo -e "${GREEN}PASS${NC}  token lookup contains simulated:true"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  token lookup missing simulated:true"
  FAIL=$((FAIL+1))
fi

echo ""

# =============================================================================
# QUEUE SIMULATION - RESET
# =============================================================================
echo "=== Queue Simulation - Reset ==="

# Reset queue for dept 1 (which has 13 tokens)
RESET_RESULT=$(curl -s -X POST "$BASE/api/admin/queue/reset" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"hospitalId":22,"departmentId":1}')

DELETED_COUNT=$(echo "$RESET_RESULT" | sed -E 's/.*"deletedCount":([0-9]+).*/\1/')

if [ "$DELETED_COUNT" = "13" ]; then
  echo -e "${GREEN}PASS${NC}  reset deleted 13 tokens"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  reset deleted count (expected 13, got $DELETED_COUNT)"
  FAIL=$((FAIL+1))
fi

# Verify tokens are gone
check "token lookup after reset (404)" 404 "$(status "$BASE/api/queue/22/1/tokens/1")"

echo ""

# =============================================================================
# QUEUE SIMULATION - IST DATE CHECK
# =============================================================================
echo "=== Queue Simulation - IST Date Check ==="

# Get the queue date from the API
API_QUEUE_DATE=$(curl -s "$BASE/api/queue/1/1" | sed -E 's/.*"queueDate":"([^"]+)".*/\1/')

# Try to get IST date from shell (may not work on all systems)
if command -v date >/dev/null 2>&1; then
  SHELL_IST_DATE=$(date -u -d "+5 hours 30 minutes" +%F)
  
  if [ -n "$SHELL_IST_DATE" ]; then
    if [ "$API_QUEUE_DATE" = "$SHELL_IST_DATE" ]; then
      echo -e "${GREEN}PASS${NC}  API queue_date matches IST date from shell ($API_QUEUE_DATE)"
      PASS=$((PASS+1))
    else
      echo -e "${RED}FAIL${NC}  API queue_date $API_QUEUE_DATE differs from IST date $SHELL_IST_DATE"; FAIL=$((FAIL+1))
    fi
  else
    echo -e "${YELLOW}INFO${NC}  Shell cannot compute IST date (TZ not supported), skipping date comparison"
    echo -e "${YELLOW}INFO${NC}  API queue_date: $API_QUEUE_DATE"
  fi
else
  echo -e "${YELLOW}INFO${NC}  date command not available, skipping IST date check"
  echo -e "${YELLOW}INFO${NC}  API queue_date: $API_QUEUE_DATE"
fi

echo ""

# =============================================================================
# CLEANUP
# =============================================================================
# Clean up all test data created by this script
reset_queues
echo "Cleaning up test data..."

# Delete availability records (if they exist)
[ -n "$AVAIL_ID" ] && curl -s -X DELETE "$BASE/api/admin/availability/$AVAIL_ID" -H "Authorization: Bearer $TOKEN" > /dev/null 2>&1 || true
[ -n "$UNREPORTED_ID" ] && curl -s -X DELETE "$BASE/api/admin/availability/$UNREPORTED_ID" -H "Authorization: Bearer $TOKEN" > /dev/null 2>&1 || true
[ -n "$NEWER_ID" ] && curl -s -X DELETE "$BASE/api/admin/availability/$NEWER_ID" -H "Authorization: Bearer $TOKEN" > /dev/null 2>&1 || true

# Delete OPD schedule (if it exists)
[ -n "$OPD_ID" ] && curl -s -X DELETE "$BASE/api/admin/opd-schedules/$OPD_ID" -H "Authorization: Bearer $TOKEN" > /dev/null 2>&1 || true

# Delete test department (if it exists)
[ -n "$DEPT_ID" ] && curl -s -X DELETE "$BASE/api/admin/departments/$DEPT_ID" -H "Authorization: Bearer $TOKEN" > /dev/null 2>&1 || true

# Soft-delete test hospital (sets is_active=0)
[ -n "$HOSPITAL_ID" ] && curl -s -X DELETE "$BASE/api/admin/hospitals/$HOSPITAL_ID" -H "Authorization: Bearer $TOKEN" > /dev/null 2>&1 || true

# Note: Soft-deleted ZZ test hospitals accumulate in the database.
# To purge them permanently from local DB, run:
#   npx wrangler d1 execute resq --local --command "DELETE FROM hospitals WHERE name LIKE 'ZZ%'"

# =============================================================================
# SUMMARY
# =============================================================================
echo "========================================="
echo "Test Summary"
echo "========================================="
echo "Passed: $PASS"
echo "Failed: $FAIL"
echo ""

if [ "$FAIL" -eq 0 ]; then
  echo -e "${GREEN}✓ All tests passed!${NC}"
  exit 0
else
  echo -e "${RED}✗ Some tests failed${NC}"
  exit 1
fi
