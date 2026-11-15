#!/usr/bin/env bash
#
# ResQ Backend Smoke Test (Phase 6 - Backend Freeze)
# Tests all public and admin API endpoints
#
# Usage: bash smoke-test.sh
# Requires: ADMIN_PASSWORD environment variable
# Optional: SKIP_DEMO=1 to skip demo-data tests (for deployed Workers)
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
SKIP=0

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Unique suffix for this test run
SUFFIX=$(date +%s)$RANDOM

# Track created resources for cleanup
ZZ_HOSPITAL_ID=""
ZZ_DEPT1_ID=""
ZZ_DEPT2_ID=""
ZZ_DEPT3_ID=""
ZZ_DEPT4_ID=""
AVAIL_IDS=()
OPD_IDS=()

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

skip() {
  echo -e "${BLUE}SKIP${NC}  $1"
  SKIP=$((SKIP+1))
}

status() {
  # Get HTTP status code, strip whitespace and carriage returns
  curl -s -o /dev/null -w '%{http_code}' "$@" | tr -d '\r\n' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//'
}

# Cleanup function (runs on EXIT)
cleanup() {
  if [ -z "$TOKEN" ]; then
    return  # No token, can't clean up
  fi
  
  echo ""
  echo "========================================="
  echo "Cleaning up test data..."
  echo "========================================="
  
  # Delete availability records
  for avail_id in "${AVAIL_IDS[@]}"; do
    curl -s -X DELETE "$BASE/api/admin/availability/$avail_id" -H "Authorization: Bearer $TOKEN" > /dev/null 2>&1 || true
  done
  
  # Delete OPD schedules
  for opd_id in "${OPD_IDS[@]}"; do
    curl -s -X DELETE "$BASE/api/admin/opd-schedules/$opd_id" -H "Authorization: Bearer $TOKEN" > /dev/null 2>&1 || true
  done
  
  # Reset queue tokens for all test departments
  if [ -n "$ZZ_DEPT1_ID" ] && [ -n "$ZZ_HOSPITAL_ID" ]; then
    curl -s -X POST "$BASE/api/admin/queue/reset" \
      -H 'Content-Type: application/json' \
      -H "Authorization: Bearer $TOKEN" \
      -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT1_ID}" > /dev/null 2>&1 || true
  fi
  
  if [ -n "$ZZ_DEPT2_ID" ] && [ -n "$ZZ_HOSPITAL_ID" ]; then
    curl -s -X POST "$BASE/api/admin/queue/reset" \
      -H 'Content-Type: application/json' \
      -H "Authorization: Bearer $TOKEN" \
      -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT2_ID}" > /dev/null 2>&1 || true
  fi
  
  if [ -n "$ZZ_DEPT3_ID" ] && [ -n "$ZZ_HOSPITAL_ID" ]; then
    curl -s -X POST "$BASE/api/admin/queue/reset" \
      -H 'Content-Type: application/json' \
      -H "Authorization: Bearer $TOKEN" \
      -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT3_ID}" > /dev/null 2>&1 || true
  fi
  
  if [ -n "$ZZ_DEPT4_ID" ] && [ -n "$ZZ_HOSPITAL_ID" ]; then
    curl -s -X POST "$BASE/api/admin/queue/reset" \
      -H 'Content-Type: application/json' \
      -H "Authorization: Bearer $TOKEN" \
      -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT4_ID}" > /dev/null 2>&1 || true
  fi
  
  # Delete queue configs
  if [ -n "$ZZ_DEPT1_ID" ] && [ -n "$ZZ_HOSPITAL_ID" ]; then
    curl -s -X DELETE "$BASE/api/admin/queue-config" \
      -H 'Content-Type: application/json' \
      -H "Authorization: Bearer $TOKEN" \
      -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT1_ID}" > /dev/null 2>&1 || true
  fi
  
  if [ -n "$ZZ_DEPT2_ID" ] && [ -n "$ZZ_HOSPITAL_ID" ]; then
    curl -s -X DELETE "$BASE/api/admin/queue-config" \
      -H 'Content-Type: application/json' \
      -H "Authorization: Bearer $TOKEN" \
      -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT2_ID}" > /dev/null 2>&1 || true
  fi
  
  if [ -n "$ZZ_DEPT3_ID" ] && [ -n "$ZZ_HOSPITAL_ID" ]; then
    curl -s -X DELETE "$BASE/api/admin/queue-config" \
      -H 'Content-Type: application/json' \
      -H "Authorization: Bearer $TOKEN" \
      -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT3_ID}" > /dev/null 2>&1 || true
  fi
  
  if [ -n "$ZZ_DEPT4_ID" ] && [ -n "$ZZ_HOSPITAL_ID" ]; then
    curl -s -X DELETE "$BASE/api/admin/queue-config" \
      -H 'Content-Type: application/json' \
      -H "Authorization: Bearer $TOKEN" \
      -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT4_ID}" > /dev/null 2>&1 || true
  fi
  
  # Delete test departments
  [ -n "$ZZ_DEPT1_ID" ] && curl -s -X DELETE "$BASE/api/admin/departments/$ZZ_DEPT1_ID" -H "Authorization: Bearer $TOKEN" > /dev/null 2>&1 || true
  [ -n "$ZZ_DEPT2_ID" ] && curl -s -X DELETE "$BASE/api/admin/departments/$ZZ_DEPT2_ID" -H "Authorization: Bearer $TOKEN" > /dev/null 2>&1 || true
  [ -n "$ZZ_DEPT3_ID" ] && curl -s -X DELETE "$BASE/api/admin/departments/$ZZ_DEPT3_ID" -H "Authorization: Bearer $TOKEN" > /dev/null 2>&1 || true
  [ -n "$ZZ_DEPT4_ID" ] && curl -s -X DELETE "$BASE/api/admin/departments/$ZZ_DEPT4_ID" -H "Authorization: Bearer $TOKEN" > /dev/null 2>&1 || true
  
  # Soft-delete test hospital (sets is_active=0)
  [ -n "$ZZ_HOSPITAL_ID" ] && curl -s -X DELETE "$BASE/api/admin/hospitals/$ZZ_HOSPITAL_ID" -H "Authorization: Bearer $TOKEN" > /dev/null 2>&1 || true
  
  echo "Cleanup complete."
}

# Set trap to run cleanup on exit
trap cleanup EXIT

echo "========================================="
echo "ResQ Backend Smoke Test"
echo "BASE: $BASE"
if [ -n "$SKIP_DEMO" ]; then
  echo "SKIP_DEMO: enabled (demo data tests will be skipped)"
fi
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
check "hospital detail (exists)" 200 "$(status "$BASE/api/hospitals/1")"
check "hospital detail (not found)" 404 "$(status "$BASE/api/hospitals/999999")"
check "hospital detail (invalid id)" 422 "$(status "$BASE/api/hospitals/abc")"
echo ""

# =============================================================================
# HOSPITAL COMPARE
# =============================================================================
echo "=== Hospital Compare ==="
check "compare 2 hospitals" 200 "$(status "$BASE/api/hospitals/compare?ids=1,2")"
check "compare 3 hospitals" 200 "$(status "$BASE/api/hospitals/compare?ids=1,2,3")"
check "compare 1 hospital (invalid)" 422 "$(status "$BASE/api/hospitals/compare?ids=1")"
check "compare 4 hospitals (invalid)" 422 "$(status "$BASE/api/hospitals/compare?ids=1,2,3,4")"
check "compare no ids" 422 "$(status "$BASE/api/hospitals/compare")"
check "compare non-existent" 404 "$(status "$BASE/api/hospitals/compare?ids=999998,999999")"
echo ""

# =============================================================================
# AVAILABILITY
# =============================================================================
echo "=== Availability ==="
check "availability current" 200 "$(status "$BASE/api/hospitals/1/availability")"
check "availability history" 200 "$(status "$BASE/api/hospitals/1/availability/history")"
check "availability history (with resourceType)" 200 "$(status "$BASE/api/hospitals/1/availability/history?resourceType=icu_bed")"
check "availability history (with limit)" 200 "$(status "$BASE/api/hospitals/1/availability/history?limit=10")"
check "availability for non-existent hospital" 404 "$(status "$BASE/api/hospitals/999999/availability")"
check "availability history (invalid resourceType)" 422 "$(status "$BASE/api/hospitals/1/availability/history?resourceType=invalid")"
echo ""

# =============================================================================
# OPD SCHEDULES
# =============================================================================
echo "=== OPD Schedules ==="
check "opd schedules" 200 "$(status "$BASE/api/hospitals/1/opd")"
check "opd schedules (with day filter)" 200 "$(status "$BASE/api/hospitals/1/opd?day=1")"
check "opd schedules (invalid day)" 422 "$(status "$BASE/api/hospitals/1/opd?day=8")"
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

# Test wrong password
check "admin login (wrong password)" 401 "$(status -X POST "$BASE/api/admin/login" -H 'Content-Type: application/json' -d '{"password":"wrong-password"}')"

# Test malformed JSON
check "admin login (malformed JSON)" 400 "$(status -X POST "$BASE/api/admin/login" -H 'Content-Type: application/json' -d '{bad json')"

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

# Create test hospital
CREATE_HOSPITAL=$(curl -s -X POST "$BASE/api/admin/hospitals" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"name\":\"ZZ Smoke Test Hospital $SUFFIX\",\"category\":\"delhi_govt\"}")

ZZ_HOSPITAL_ID=$(echo "$CREATE_HOSPITAL" | sed -E 's/.*"id":([0-9]+).*/\1/' | tr -d '\r\n' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//')

if [ -n "$ZZ_HOSPITAL_ID" ] && [ "$ZZ_HOSPITAL_ID" -gt 0 ] 2>/dev/null; then
  echo -e "${GREEN}PASS${NC}  create hospital (id: $ZZ_HOSPITAL_ID)"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  create hospital failed"
  FAIL=$((FAIL+1))
  exit 1
fi

# Test unknown fields rejected
check "hospital create (unknown field)" 422 "$(status -X POST "$BASE/api/admin/hospitals" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"name\":\"ZZ Test $SUFFIX\",\"category\":\"delhi_govt\",\"unknownField\":\"value\"}")"

# Read hospital
check "read hospital" 200 "$(status "$BASE/api/hospitals/$ZZ_HOSPITAL_ID")"

# Update hospital
check "update hospital" 200 "$(status -X PUT "$BASE/api/admin/hospitals/$ZZ_HOSPITAL_ID" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"address":"123 Test Street"}')"

# Test unknown fields on update
check "hospital update (unknown field)" 422 "$(status -X PUT "$BASE/api/admin/hospitals/$ZZ_HOSPITAL_ID" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"address":"456 Street","unknownField":"value"}')"

echo ""

# =============================================================================
# ADMIN CRUD - DEPARTMENTS
# =============================================================================
echo "=== Admin CRUD - Departments ==="

# Create test departments
CREATE_DEPT1=$(curl -s -X POST "$BASE/api/admin/departments" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"name\":\"ZZ Test Dept 1 $SUFFIX\",\"slug\":\"zz-test-dept-1-$SUFFIX\"}")

ZZ_DEPT1_ID=$(echo "$CREATE_DEPT1" | sed -E 's/.*"id":([0-9]+).*/\1/')

if [ -n "$ZZ_DEPT1_ID" ] && [ "$ZZ_DEPT1_ID" -gt 0 ] 2>/dev/null; then
  echo -e "${GREEN}PASS${NC}  create department 1 (id: $ZZ_DEPT1_ID)"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  create department 1 failed"
  FAIL=$((FAIL+1))
  exit 1
fi

# Create more departments for queue tests
CREATE_DEPT2=$(curl -s -X POST "$BASE/api/admin/departments" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"name\":\"ZZ Test Dept 2 $SUFFIX\",\"slug\":\"zz-test-dept-2-$SUFFIX\"}")
ZZ_DEPT2_ID=$(echo "$CREATE_DEPT2" | sed -E 's/.*"id":([0-9]+).*/\1/')

CREATE_DEPT3=$(curl -s -X POST "$BASE/api/admin/departments" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"name\":\"ZZ Test Dept 3 $SUFFIX\",\"slug\":\"zz-test-dept-3-$SUFFIX\"}")
ZZ_DEPT3_ID=$(echo "$CREATE_DEPT3" | sed -E 's/.*"id":([0-9]+).*/\1/')

CREATE_DEPT4=$(curl -s -X POST "$BASE/api/admin/departments" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"name\":\"ZZ Test Dept 4 $SUFFIX\",\"slug\":\"zz-test-dept-4-$SUFFIX\"}")
ZZ_DEPT4_ID=$(echo "$CREATE_DEPT4" | sed -E 's/.*"id":([0-9]+).*/\1/')

# Test DELETE department (no references yet)
CREATE_TEMP_DEPT=$(curl -s -X POST "$BASE/api/admin/departments" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"name\":\"ZZ Temp Dept $SUFFIX\",\"slug\":\"zz-temp-dept-$SUFFIX\"}")
TEMP_DEPT_ID=$(echo "$CREATE_TEMP_DEPT" | sed -E 's/.*"id":([0-9]+).*/\1/')

check "delete department (no references)" 204 "$(status -X DELETE "$BASE/api/admin/departments/$TEMP_DEPT_ID" -H "Authorization: Bearer $TOKEN")"
check "delete department (404)" 404 "$(status -X DELETE "$BASE/api/admin/departments/999999" -H "Authorization: Bearer $TOKEN")"
check "delete department (no token)" 401 "$(status -X DELETE "$BASE/api/admin/departments/$ZZ_DEPT1_ID")"

echo ""

# =============================================================================
# ADMIN CRUD - AVAILABILITY
# =============================================================================
echo "=== Admin CRUD - Availability ==="

# Test validation: occupied > total should return 422
check "availability validation (occupied > total)" 422 "$(status -X POST "$BASE/api/admin/availability" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospital_id\":$ZZ_HOSPITAL_ID,\"resource_type\":\"general_bed\",\"report_status\":\"reported\",\"total\":10,\"occupied\":20,\"vacant\":0,\"source_type\":\"phone_confirmation\",\"reported_at\":\"2026-11-14T10:00:00Z\"}")"

# Test validation: inconsistent vacant (10 - 3 != 5)
check "availability validation (inconsistent vacant)" 422 "$(status -X POST "$BASE/api/admin/availability" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospital_id\":$ZZ_HOSPITAL_ID,\"resource_type\":\"general_bed\",\"report_status\":\"reported\",\"total\":10,\"occupied\":3,\"vacant\":5,\"source_type\":\"phone_confirmation\",\"reported_at\":\"2026-11-14T10:00:00Z\"}")"

# Create availability record (compute vacant from total and occupied)
CREATE_AVAIL=$(curl -s -X POST "$BASE/api/admin/availability" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospital_id\":$ZZ_HOSPITAL_ID,\"resource_type\":\"general_bed\",\"report_status\":\"reported\",\"total\":100,\"occupied\":40,\"source_type\":\"phone_confirmation\",\"reported_at\":\"2026-11-14T12:00:00Z\",\"note\":\"Smoke test record\"}")

AVAIL_ID=$(echo "$CREATE_AVAIL" | sed -E 's/.*"id":([0-9]+).*/\1/')

if [ -n "$AVAIL_ID" ] && [ "$AVAIL_ID" -gt 0 ] 2>/dev/null; then
  echo -e "${GREEN}PASS${NC}  create availability (id: $AVAIL_ID)"
  PASS=$((PASS+1))
  AVAIL_IDS+=("$AVAIL_ID")
  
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
  -d "{\"hospital_id\":$ZZ_HOSPITAL_ID,\"resource_type\":\"icu_bed\",\"report_status\":\"unreported\",\"source_type\":\"official_dashboard\",\"reported_at\":\"2026-11-14T12:00:00Z\"}")

UNREPORTED_ID=$(echo "$CREATE_UNREPORTED" | sed -E 's/.*"id":([0-9]+).*/\1/')
AVAIL_IDS+=("$UNREPORTED_ID")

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
  -d "{\"hospital_id\":$ZZ_HOSPITAL_ID,\"resource_type\":\"general_bed\",\"report_status\":\"reported\",\"total\":100,\"occupied\":50,\"vacant\":50,\"source_type\":\"phone_confirmation\",\"reported_at\":\"2026-11-14T13:00:00Z\",\"note\":\"Newer record\"}")

NEWER_ID=$(echo "$CREATE_NEWER" | sed -E 's/.*"id":([0-9]+).*/\1/')
AVAIL_IDS+=("$NEWER_ID")

# Check current availability reflects the newer reported_at
CURRENT_AVAIL=$(curl -s "$BASE/api/hospitals/$ZZ_HOSPITAL_ID/availability")
if echo "$CURRENT_AVAIL" | grep -q '2026-11-14T13:00:00Z'; then
  echo -e "${GREEN}PASS${NC}  current availability reflects newest reported_at"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  current availability logic"
  FAIL=$((FAIL+1))
fi

# Check history ordering (newest first)
HISTORY=$(curl -s "$BASE/api/hospitals/$ZZ_HOSPITAL_ID/availability/history?resourceType=general_bed&limit=2")
FIRST_TIME=$(echo "$HISTORY" | grep -o '"reported_at":"[^"]*"' | head -1 | sed 's/"reported_at":"//' | sed 's/"//')
if [ "$FIRST_TIME" = "2026-11-14T13:00:00Z" ]; then
  echo -e "${GREEN}PASS${NC}  history ordered by reported_at DESC"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  history ordering"
  FAIL=$((FAIL+1))
fi

# Test DELETE availability
TEST_DELETE_AVAIL=$(curl -s -X POST "$BASE/api/admin/availability" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospital_id\":$ZZ_HOSPITAL_ID,\"resource_type\":\"ventilator\",\"report_status\":\"reported\",\"total\":5,\"occupied\":2,\"vacant\":3,\"source_type\":\"phone_confirmation\",\"reported_at\":\"2026-11-14T10:00:00Z\"}")

DELETE_AVAIL_ID=$(echo "$TEST_DELETE_AVAIL" | sed -E 's/.*"id":([0-9]+).*/\1/')

check "delete availability" 204 "$(status -X DELETE "$BASE/api/admin/availability/$DELETE_AVAIL_ID" -H "Authorization: Bearer $TOKEN")"

# Verify it's gone from history
DELETED_CHECK=$(curl -s "$BASE/api/hospitals/$ZZ_HOSPITAL_ID/availability/history?resourceType=ventilator")
if ! echo "$DELETED_CHECK" | grep -q "\"id\":$DELETE_AVAIL_ID"; then
  echo -e "${GREEN}PASS${NC}  deleted record not in history"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  deleted record still in history"
  FAIL=$((FAIL+1))
fi

check "delete availability (404)" 404 "$(status -X DELETE "$BASE/api/admin/availability/999999" -H "Authorization: Bearer $TOKEN")"

echo ""

# =============================================================================
# FRESHNESS LABELS
# =============================================================================
echo "=== Freshness Labels ==="

# Check if date command with -u and -d is available
if date -u -d "1 hour ago" +%Y-%m-%dT%H:%M:%SZ >/dev/null 2>&1; then
  # Create records with different ages
  FRESH_TIME=$(date -u -d "1 hour ago" +%Y-%m-%dT%H:%M:%SZ)
  AGING_TIME=$(date -u -d "12 hours ago" +%Y-%m-%dT%H:%M:%SZ)
  STALE_TIME=$(date -u -d "36 hours ago" +%Y-%m-%dT%H:%M:%SZ)
  
  # Fresh (< 6 hours)
  CREATE_FRESH=$(curl -s -X POST "$BASE/api/admin/availability" \
    -H 'Content-Type: application/json' \
    -H "Authorization: Bearer $TOKEN" \
    -d "{\"hospital_id\":$ZZ_HOSPITAL_ID,\"resource_type\":\"general_bed\",\"report_status\":\"reported\",\"total\":50,\"occupied\":10,\"vacant\":40,\"source_type\":\"phone_confirmation\",\"reported_at\":\"$FRESH_TIME\"}")
  FRESH_ID=$(echo "$CREATE_FRESH" | sed -E 's/.*"id":([0-9]+).*/\1/')
  AVAIL_IDS+=("$FRESH_ID")
  
  # Aging (6-24 hours)
  CREATE_AGING=$(curl -s -X POST "$BASE/api/admin/availability" \
    -H 'Content-Type: application/json' \
    -H "Authorization: Bearer $TOKEN" \
    -d "{\"hospital_id\":$ZZ_HOSPITAL_ID,\"resource_type\":\"icu_bed\",\"report_status\":\"reported\",\"total\":20,\"occupied\":5,\"vacant\":15,\"source_type\":\"phone_confirmation\",\"reported_at\":\"$AGING_TIME\"}")
  AGING_ID=$(echo "$CREATE_AGING" | sed -E 's/.*"id":([0-9]+).*/\1/')
  AVAIL_IDS+=("$AGING_ID")
  
  # Stale (> 24 hours)
  CREATE_STALE=$(curl -s -X POST "$BASE/api/admin/availability" \
    -H 'Content-Type: application/json' \
    -H "Authorization: Bearer $TOKEN" \
    -d "{\"hospital_id\":$ZZ_HOSPITAL_ID,\"resource_type\":\"ventilator\",\"report_status\":\"reported\",\"total\":10,\"occupied\":3,\"vacant\":7,\"source_type\":\"phone_confirmation\",\"reported_at\":\"$STALE_TIME\"}")
  STALE_ID=$(echo "$CREATE_STALE" | sed -E 's/.*"id":([0-9]+).*/\1/')
  AVAIL_IDS+=("$STALE_ID")
  
  # Check freshness labels in hospital detail
  HOSPITAL_DETAIL=$(curl -s "$BASE/api/hospitals/$ZZ_HOSPITAL_ID")
  
  if echo "$HOSPITAL_DETAIL" | grep -q '"freshness":"fresh"'; then
    echo -e "${GREEN}PASS${NC}  fresh label (< 6 hours)"
    PASS=$((PASS+1))
  else
    echo -e "${RED}FAIL${NC}  fresh label not found"
    FAIL=$((FAIL+1))
  fi
  
  if echo "$HOSPITAL_DETAIL" | grep -q '"freshness":"aging"'; then
    echo -e "${GREEN}PASS${NC}  aging label (6-24 hours)"
    PASS=$((PASS+1))
  else
    echo -e "${RED}FAIL${NC}  aging label not found"
    FAIL=$((FAIL+1))
  fi
  
  if echo "$HOSPITAL_DETAIL" | grep -q '"freshness":"stale"'; then
    echo -e "${GREEN}PASS${NC}  stale label (> 24 hours)"
    PASS=$((PASS+1))
  else
    echo -e "${RED}FAIL${NC}  stale label not found"
    FAIL=$((FAIL+1))
  fi
else
  skip "Freshness labels (date command with -u -d not available)"
  skip "fresh label (< 6 hours)"
  skip "aging label (6-24 hours)"
  skip "stale label (> 24 hours)"
fi

echo ""

# =============================================================================
# ADMIN CRUD - CAPACITY REFERENCE
# =============================================================================
echo "=== Admin CRUD - Capacity Reference ==="

# Test auth
check "capacity reference (no token)" 401 "$(status -X PUT "$BASE/api/admin/capacity-reference" \
  -H 'Content-Type: application/json' \
  -d "{\"hospital_id\":$ZZ_HOSPITAL_ID,\"year_label\":\"2025-26\",\"sanctioned_beds\":100,\"source_url\":\"https://example.com\"}")"

# Create
CREATE_CAPACITY=$(curl -s -X PUT "$BASE/api/admin/capacity-reference" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospital_id\":$ZZ_HOSPITAL_ID,\"year_label\":\"2025-26\",\"sanctioned_beds\":100,\"source_url\":\"https://example.com\"}")

if echo "$CREATE_CAPACITY" | grep -q '"sanctioned_beds":100'; then
  echo -e "${GREEN}PASS${NC}  create capacity reference"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  create capacity reference"
  FAIL=$((FAIL+1))
fi

# Update (upsert)
UPDATE_CAPACITY=$(curl -s -X PUT "$BASE/api/admin/capacity-reference" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospital_id\":$ZZ_HOSPITAL_ID,\"year_label\":\"2025-26\",\"sanctioned_beds\":150,\"functional_beds\":120,\"source_url\":\"https://example.com\"}")

if echo "$UPDATE_CAPACITY" | grep -q '"sanctioned_beds":150' && echo "$UPDATE_CAPACITY" | grep -q '"functional_beds":120'; then
  echo -e "${GREEN}PASS${NC}  update capacity reference (upsert)"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  update capacity reference"
  FAIL=$((FAIL+1))
fi

# Test validation: negative beds
check "capacity reference (negative beds)" 422 "$(status -X PUT "$BASE/api/admin/capacity-reference" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospital_id\":$ZZ_HOSPITAL_ID,\"year_label\":\"2025-26\",\"sanctioned_beds\":-10,\"source_url\":\"https://example.com\"}")"

echo ""

# =============================================================================
# ADMIN CRUD - OPD SCHEDULES
# =============================================================================
echo "=== Admin CRUD - OPD Schedules ==="

# Test validation: missing source_url
check "opd schedule (missing source_url)" 422 "$(status -X POST "$BASE/api/admin/opd-schedules" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospital_id\":$ZZ_HOSPITAL_ID,\"department_id\":$ZZ_DEPT1_ID,\"day_of_week\":1,\"registration_start\":\"08:00\",\"registration_end\":\"11:00\",\"verified_on\":\"2026-11-14\"}")"

# Test validation: missing verified_on
check "opd schedule (missing verified_on)" 422 "$(status -X POST "$BASE/api/admin/opd-schedules" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospital_id\":$ZZ_HOSPITAL_ID,\"department_id\":$ZZ_DEPT1_ID,\"day_of_week\":1,\"registration_start\":\"08:00\",\"registration_end\":\"11:00\",\"source_url\":\"https://example.com/opd\"}")"

# Create OPD schedule
CREATE_OPD=$(curl -s -X POST "$BASE/api/admin/opd-schedules" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospital_id\":$ZZ_HOSPITAL_ID,\"department_id\":$ZZ_DEPT1_ID,\"clinic_type\":\"morning\",\"day_of_week\":1,\"registration_start\":\"08:00\",\"registration_end\":\"11:00\",\"source_url\":\"https://example.com/opd\",\"verified_on\":\"2026-11-14\"}")

OPD_ID=$(echo "$CREATE_OPD" | sed -E 's/.*"id":([0-9]+).*/\1/')

if [ -n "$OPD_ID" ] && [ "$OPD_ID" -gt 0 ] 2>/dev/null; then
  echo -e "${GREEN}PASS${NC}  create OPD schedule (id: $OPD_ID)"
  PASS=$((PASS+1))
  OPD_IDS+=("$OPD_ID")
else
  echo -e "${RED}FAIL${NC}  create OPD schedule failed"
  FAIL=$((FAIL+1))
fi

# Update OPD schedule
check "update OPD schedule" 200 "$(status -X PUT "$BASE/api/admin/opd-schedules/$OPD_ID" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"registration_end":"12:00"}')"

# Test auth on PUT and DELETE
check "update OPD schedule (no token)" 401 "$(status -X PUT "$BASE/api/admin/opd-schedules/$OPD_ID" \
  -H 'Content-Type: application/json' \
  -d '{"registration_end":"13:00"}')"

check "delete OPD schedule (no token)" 401 "$(status -X DELETE "$BASE/api/admin/opd-schedules/$OPD_ID")"

# Delete OPD schedule
check "delete OPD schedule" 204 "$(status -X DELETE "$BASE/api/admin/opd-schedules/$OPD_ID" -H "Authorization: Bearer $TOKEN")"

# Remove from tracking since it's deleted
OPD_IDS=()

echo ""

# =============================================================================
# QUEUE SIMULATION - PUBLIC ENDPOINTS
# =============================================================================
echo "=== Queue Simulation - Public Endpoints ==="

# Create a test queue config
curl -s -X PUT "$BASE/api/admin/queue-config" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT1_ID,\"avgConsultMinutes\":10,\"activeDoctors\":2}" > /dev/null

# Test queue summary endpoint
check "queue summary" 200 "$(status "$BASE/api/queue/$ZZ_HOSPITAL_ID/$ZZ_DEPT1_ID")"

# Check that queue summary contains simulated:true
QUEUE_SUMMARY=$(curl -s "$BASE/api/queue/$ZZ_HOSPITAL_ID/$ZZ_DEPT1_ID")
if echo "$QUEUE_SUMMARY" | grep -q '"simulated":true'; then
  echo -e "${GREEN}PASS${NC}  queue summary contains simulated:true"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  queue summary missing simulated:true"
  FAIL=$((FAIL+1))
fi

# Test 404 for unknown hospital
check "queue summary (hospital not found)" 404 "$(status "$BASE/api/queue/999999/$ZZ_DEPT1_ID")"

# Test 404 for unknown department
check "queue summary (department not found)" 404 "$(status "$BASE/api/queue/$ZZ_HOSPITAL_ID/999999")"

# Test token lookup 404 (no tokens yet)
check "token lookup (not found)" 404 "$(status "$BASE/api/queue/$ZZ_HOSPITAL_ID/$ZZ_DEPT1_ID/tokens/1")"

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

if [ -z "$SKIP_DEMO" ]; then
  check "seed-demo (no token)" 401 "$(status -X POST "$BASE/api/admin/queue/seed-demo" -H 'Content-Type: application/json' -d '{}')"
else
  skip "seed-demo (no token) - SKIP_DEMO set"
fi

echo ""

# =============================================================================
# QUEUE SIMULATION - QUEUE CONFIG
# =============================================================================
echo "=== Queue Simulation - Queue Config ==="

# Create queue config
CREATE_CONFIG=$(curl -s -X PUT "$BASE/api/admin/queue-config" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT2_ID,\"avgConsultMinutes\":15,\"activeDoctors\":3}")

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
  -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT2_ID,\"avgConsultMinutes\":20,\"activeDoctors\":4}")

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
  -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT2_ID,\"avgConsultMinutes\":0,\"activeDoctors\":2}")"

# Test validation: activeDoctors cannot be negative
check "queue-config (activeDoctors < 0)" 422 "$(status -X PUT "$BASE/api/admin/queue-config" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT2_ID,\"avgConsultMinutes\":10,\"activeDoctors\":-1}")"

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

# Clean up any existing tokens
curl -s -X POST "$BASE/api/admin/queue/reset" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT1_ID}" > /dev/null

# Issue first token (should be number 1)
ISSUE_TOKEN1=$(curl -s -X POST "$BASE/api/admin/queue/tokens" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT1_ID}")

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
  -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT1_ID}")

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
  -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT1_ID}")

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
  -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT2_ID}")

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
  -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT1_ID}")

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
  -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT3_ID}" > /dev/null

# Set config: 10 min per patient, 2 doctors
curl -s -X PUT "$BASE/api/admin/queue-config" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT3_ID,\"avgConsultMinutes\":10,\"activeDoctors\":2}" > /dev/null

# Create 12 waiting tokens
for i in {1..12}; do
  curl -s -X POST "$BASE/api/admin/queue/tokens" \
    -H 'Content-Type: application/json' \
    -H "Authorization: Bearer $TOKEN" \
    -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT3_ID}" > /dev/null
done

# Create token 13 (the one we'll check)
ISSUE_TOKEN13=$(curl -s -X POST "$BASE/api/admin/queue/tokens" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT3_ID}")

TOKEN13_NUM=$(echo "$ISSUE_TOKEN13" | sed -E 's/.*"token_number":([0-9]+).*/\1/')
TOKEN13_ID=$(echo "$ISSUE_TOKEN13" | sed -E 's/.*"id":([0-9]+).*/\1/')

# Check wait time for token 13 (12 ahead * 10 min / 2 doctors = 60 minutes)
TOKEN13_LOOKUP=$(curl -s "$BASE/api/queue/$ZZ_HOSPITAL_ID/$ZZ_DEPT3_ID/tokens/$TOKEN13_NUM")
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

# Test patientsAhead counts only WAITING tokens
# Create 4 tokens, serve one and cancel one in the middle
curl -s -X POST "$BASE/api/admin/queue/reset" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT4_ID}" > /dev/null

curl -s -X PUT "$BASE/api/admin/queue-config" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT4_ID,\"avgConsultMinutes\":10,\"activeDoctors\":2}" > /dev/null

# Create 4 tokens
TOKEN_A=$(curl -s -X POST "$BASE/api/admin/queue/tokens" -H 'Content-Type: application/json' -H "Authorization: Bearer $TOKEN" -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT4_ID}")
TOKEN_A_ID=$(echo "$TOKEN_A" | sed -E 's/.*"id":([0-9]+).*/\1/')

TOKEN_B=$(curl -s -X POST "$BASE/api/admin/queue/tokens" -H 'Content-Type: application/json' -H "Authorization: Bearer $TOKEN" -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT4_ID}")
TOKEN_B_ID=$(echo "$TOKEN_B" | sed -E 's/.*"id":([0-9]+).*/\1/')

TOKEN_C=$(curl -s -X POST "$BASE/api/admin/queue/tokens" -H 'Content-Type: application/json' -H "Authorization: Bearer $TOKEN" -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT4_ID}")
TOKEN_C_ID=$(echo "$TOKEN_C" | sed -E 's/.*"id":([0-9]+).*/\1/')

TOKEN_D=$(curl -s -X POST "$BASE/api/admin/queue/tokens" -H 'Content-Type: application/json' -H "Authorization: Bearer $TOKEN" -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT4_ID}")
TOKEN_D_ID=$(echo "$TOKEN_D" | sed -E 's/.*"id":([0-9]+).*/\1/')

# Serve token B (in the middle)
curl -s -X PATCH "$BASE/api/admin/queue/tokens/$TOKEN_B_ID" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"status":"serving"}' > /dev/null

# Cancel token C (in the middle)
curl -s -X PATCH "$BASE/api/admin/queue/tokens/$TOKEN_C_ID" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"status":"cancelled"}' > /dev/null

# Check token D: should have only 1 patient ahead (token A), not 3
TOKEN_D_LOOKUP=$(curl -s "$BASE/api/queue/$ZZ_HOSPITAL_ID/$ZZ_DEPT4_ID/tokens/4")
TOKEN_D_AHEAD=$(echo "$TOKEN_D_LOOKUP" | sed -E 's/.*"patientsAhead":([0-9]+).*/\1/')
TOKEN_D_WAIT=$(echo "$TOKEN_D_LOOKUP" | sed -E 's/.*"estimatedWaitMinutes":([0-9]+).*/\1/')

if [ "$TOKEN_D_AHEAD" = "1" ]; then
  echo -e "${GREEN}PASS${NC}  patientsAhead counts only WAITING tokens (1, not 3)"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  patientsAhead counting (expected 1, got $TOKEN_D_AHEAD)"
  FAIL=$((FAIL+1))
fi

# 1 ahead * 10 min / 2 doctors = 5 minutes
if [ "$TOKEN_D_WAIT" = "5" ]; then
  echo -e "${GREEN}PASS${NC}  wait time with non-waiting tokens (1 × 10 / 2 = 5 minutes)"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  wait time calculation (expected 5, got $TOKEN_D_WAIT)"
  FAIL=$((FAIL+1))
fi

# Test serving token => wait 0
TOKEN_B_LOOKUP=$(curl -s "$BASE/api/queue/$ZZ_HOSPITAL_ID/$ZZ_DEPT4_ID/tokens/2")
SERVING_WAIT=$(echo "$TOKEN_B_LOOKUP" | sed -E 's/.*"estimatedWaitMinutes":([0-9]+).*/\1/')

if [ "$SERVING_WAIT" = "0" ] && echo "$TOKEN_B_LOOKUP" | grep -q '"message":"Being served now"'; then
  echo -e "${GREEN}PASS${NC}  serving token has wait 0 and correct message"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  serving token wait time"
  FAIL=$((FAIL+1))
fi

# Test terminal token => null estimate
TOKEN_C_LOOKUP=$(curl -s "$BASE/api/queue/$ZZ_HOSPITAL_ID/$ZZ_DEPT4_ID/tokens/3")

if echo "$TOKEN_C_LOOKUP" | grep -q '"estimatedWaitMinutes":null' && echo "$TOKEN_C_LOOKUP" | grep -q '"status":"cancelled"'; then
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
  -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT4_ID,\"avgConsultMinutes\":10,\"activeDoctors\":0}" > /dev/null

# Token A is still waiting
ZERO_DOCTORS_LOOKUP=$(curl -s "$BASE/api/queue/$ZZ_HOSPITAL_ID/$ZZ_DEPT4_ID/tokens/1")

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
# QUEUE SIMULATION - SEED DEMO
# =============================================================================
echo "=== Queue Simulation - Seed Demo ==="

if [ -z "$SKIP_DEMO" ]; then
  # Clean first
  curl -s -X POST "$BASE/api/admin/queue/reset" \
    -H 'Content-Type: application/json' \
    -H "Authorization: Bearer $TOKEN" \
    -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT2_ID}" > /dev/null
  
  # Seed demo
  SEED_RESULT=$(curl -s -w "\n%{http_code}" -X POST "$BASE/api/admin/queue/seed-demo" \
    -H 'Content-Type: application/json' \
    -H "Authorization: Bearer $TOKEN" \
    -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT2_ID,\"count\":5}")
  
  SEED_STATUS=$(echo "$SEED_RESULT" | tail -1 | tr -d '\r\n')
  
  if [ "$SEED_STATUS" = "201" ]; then
    echo -e "${GREEN}PASS${NC}  seed-demo creates tokens (201)"
    PASS=$((PASS+1))
  else
    echo -e "${RED}FAIL${NC}  seed-demo status (expected 201, got $SEED_STATUS)"
    FAIL=$((FAIL+1))
  fi
  
  # Try to seed again (should get 409)
  check "seed-demo (tokens exist)" 409 "$(status -X POST "$BASE/api/admin/queue/seed-demo" \
    -H 'Content-Type: application/json' \
    -H "Authorization: Bearer $TOKEN" \
    -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT2_ID}")"
else
  skip "seed-demo creates tokens (201) - SKIP_DEMO set"
  skip "seed-demo (tokens exist) - SKIP_DEMO set"
fi

echo ""

# =============================================================================
# QUEUE SIMULATION - RESET
# =============================================================================
echo "=== Queue Simulation - Reset ==="

RESET_RESULT=$(curl -s -X POST "$BASE/api/admin/queue/reset" \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $TOKEN" \
  -d "{\"hospitalId\":$ZZ_HOSPITAL_ID,\"departmentId\":$ZZ_DEPT3_ID}")

DELETED_COUNT=$(echo "$RESET_RESULT" | sed -E 's/.*"deletedCount":([0-9]+).*/\1/')

if [ "$DELETED_COUNT" = "13" ]; then
  echo -e "${GREEN}PASS${NC}  reset deleted 13 tokens"
  PASS=$((PASS+1))
else
  echo -e "${RED}FAIL${NC}  reset deleted count (expected 13, got $DELETED_COUNT)"
  FAIL=$((FAIL+1))
fi

# Verify tokens are gone
check "token lookup after reset (404)" 404 "$(status "$BASE/api/queue/$ZZ_HOSPITAL_ID/$ZZ_DEPT3_ID/tokens/1")"

echo ""

# =============================================================================
# QUEUE SIMULATION - IST DATE CHECK
# =============================================================================
echo "=== Queue Simulation - IST Date Check ==="

# Get the queue date from the API
API_QUEUE_DATE=$(curl -s "$BASE/api/queue/$ZZ_HOSPITAL_ID/$ZZ_DEPT1_ID" | sed -E 's/.*"queueDate":"([^"]+)".*/\1/')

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
# DELETE DEPARTMENT WITH REFERENCES
# =============================================================================
echo "=== DELETE Department With References ==="

# Try to delete a department that still has queue config
check "delete department (has queue_config)" 409 "$(status -X DELETE "$BASE/api/admin/departments/$ZZ_DEPT2_ID" -H "Authorization: Bearer $TOKEN")"

echo ""

# Cleanup will run automatically via trap

# =============================================================================
# SUMMARY
# =============================================================================
echo "========================================="
echo "Test Summary"
echo "========================================="

# --- v1.2 regression checks: freshness total matches items; empty body -> 400 ---
R_TOK=$(curl -s -X POST "$BASE/api/admin/login" -H 'Content-Type: application/json' \
  -d "{\"password\":\"$ADMIN_PASSWORD\"}" | sed -E 's/.*"token":"([^"]+)".*/\1/')
check "reset with empty body -> 400" 400 "$(status -X POST "$BASE/api/admin/queue/reset" -H "Authorization: Bearer $R_TOK")"
for R_F in fresh aging stale; do
  R_BODY=$(curl -s "$BASE/api/hospitals?freshness=$R_F&limit=100")
  R_ITEMS=$(printf '%s' "$R_BODY" | grep -o '"icu_bed"' | wc -l | tr -d ' ')
  R_TOTAL=$(printf '%s' "$R_BODY" | sed -E 's/.*"meta":\{[^}]*"total":([0-9]+).*/\1/')
  check "freshness=$R_F: meta.total equals item count" "$R_ITEMS" "$R_TOTAL"
done

echo "Passed: $PASS"
echo "Failed: $FAIL"
echo "Skipped: $SKIP"
echo ""

# Note about demo-data filter
echo "Note: ALLOW_DEMO_DATA=false filter cannot be tested in the same run."
echo "To test manually: set ALLOW_DEMO_DATA=false in production, then verify"
echo "that source_type=demo records are not returned by public endpoints."
echo ""

if [ "$FAIL" -eq 0 ]; then
  echo -e "${GREEN}✓ All tests passed!${NC}"
  exit 0
else
  echo -e "${RED}✗ Some tests failed${NC}"
  exit 1
fi
