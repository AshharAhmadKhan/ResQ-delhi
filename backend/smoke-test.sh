#!/usr/bin/env bash
#
# ResQ Backend Smoke Test
# Tests all public API endpoints
#
# Usage: bash smoke-test.sh
# Set BASE and ADMIN_PASSWORD environment variables to override defaults
#

BASE="${BASE:-http://127.0.0.1:8787}"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-test-password-123}"
PASS=0
FAIL=0

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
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
  # Get HTTP status code
  curl -s -o /dev/null -w '%{http_code}' "$@"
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
