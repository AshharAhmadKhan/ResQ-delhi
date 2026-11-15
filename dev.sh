#!/usr/bin/env bash
# ResQ dev helper (Git Bash). Put this file in the repo root.
#
#   bash dev.sh            start what is not running (in parallel, no fixed waiting), then run checks
#   bash dev.sh start      only start
#   bash dev.sh check      only run checks (starts nothing)
#   bash dev.sh smoke      start, then run backend/smoke-test.sh
#   bash dev.sh status     show what is running
#   bash dev.sh logs       show the last lines of both server logs
#   bash dev.sh stop       stop the servers
#
# Servers run in the background; their output is in .dev-logs/backend.log and frontend.log
# (watch live with: tail -f .dev-logs/backend.log). Closing this terminal may stop them.
# Env: BUILD=1 adds the frontend build check. RESQ_REPO=/path overrides the repo location.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
if [ -d "$SCRIPT_DIR/backend" ] && [ -d "$SCRIPT_DIR/frontend" ]; then
  REPO="$SCRIPT_DIR"
else
  REPO="${RESQ_REPO:-$HOME/zen/ResQ-delhi}"
fi
API="${API:-http://127.0.0.1:8787}"
WEB="${WEB:-http://localhost:5173}"
LOGS="$REPO/.dev-logs"
PASS=0; WARN=0; FAIL=0

ok()      { echo "  [ OK ] $*"; PASS=$((PASS+1)); }
warn()    { echo "  [WARN] $*"; WARN=$((WARN+1)); }
bad()     { echo "  [FAIL] $*"; FAIL=$((FAIL+1)); }
info()    { echo "  [INFO] $*"; }
section() { echo; echo "== $* =="; }

get()  { curl -s --max-time 10 "$@"; }
code() { curl -s -o /dev/null -w '%{http_code}' --connect-timeout 2 --max-time 3 "$1" 2>/dev/null; }

# Fast "is anything listening" test (a refused local connection returns at once)
port_open() { (exec 3<>"/dev/tcp/$1/$2") 2>/dev/null; }

backend_up() { port_open 127.0.0.1 8787 && [ "$(code "$API/api/health")" = "200" ]; }
web_up()     { port_open localhost 5173 && [ "$(code "$WEB/")" = "200" ]; }

num() { echo "$1" | grep -oE "\"$2\" *: *[0-9]+" | head -1 | grep -oE '[0-9]+$'; }
obj() { echo "$1" | grep -oE "\"$2\" *: *\{[^}]*\}" | head -1; }
list_total() { get "$API/api/hospitals?$1&limit=1" | grep -oE '"meta" *: *\{[^}]*\}' | grep -oE '"total" *: *[0-9]+' | head -1 | grep -oE '[0-9]+$'; }

# ---------- starting ----------
start_bg() { # start_bg <name> <dir> <command>
  mkdir -p "$LOGS"
  : > "$LOGS/$1.log"
  ( cd "$2" || exit 1; NO_COLOR=1 nohup bash -c "exec $3" >"$LOGS/$1.log" 2>&1 </dev/null & echo $! >"$LOGS/$1.pid" )
}

up_backend()     { backend_up; }
up_frontend()    { web_up; }
ready_backend()  { grep -q 'Ready on' "$LOGS/backend.log" 2>/dev/null; }
ready_frontend() { grep -q 'localhost:5173' "$LOGS/frontend.log" 2>/dev/null; }
failed_log()     { grep -qiE 'error|EADDRINUSE|already in use|cannot find' "$LOGS/$1.log" 2>/dev/null; }

wait_ready() { # wait_ready <name>...   returns as soon as each is ready or has failed (max 40 s)
  local t0=$SECONDS pending="$*" next n
  while [ -n "$pending" ] && [ $((SECONDS - t0)) -lt 40 ]; do
    next=""
    for n in $pending; do
      if "ready_$n"; then
        local k=0
        until "up_$n" || [ "$k" -ge 10 ]; do sleep 0.5; k=$((k + 1)); done
        if "up_$n"; then ok "$n started in $((SECONDS - T_START))s"; else warn "$n logged ready but does not answer yet; check: bash dev.sh logs"; fi
      elif failed_log "$n"; then
        bad "$n failed to start. Last log lines:"; tail -8 "$LOGS/$n.log" | sed 's/^/        /'
      else
        next="$next $n"
      fi
    done
    pending="$next"
    [ -n "$pending" ] && sleep 0.5
  done
  for n in $pending; do
    bad "$n not ready after 40 s. Last log lines:"; tail -8 "$LOGS/$n.log" | sed 's/^/        /'
  done
}

do_start() {
  section "Starting what is not running"
  [ -d "$REPO/.git" ] && { grep -qx '.dev-logs/' "$REPO/.git/info/exclude" 2>/dev/null || echo '.dev-logs/' >> "$REPO/.git/info/exclude"; }
  local pending=""
  T_START=$SECONDS

  if backend_up; then
    ok "backend already running, skipped"
  elif port_open 127.0.0.1 8787; then
    bad "port 8787 is held by a process that does not answer /api/health (an old wrangler/workerd). Run: bash dev.sh stop"
  else
    start_bg backend "$REPO/backend" "npx wrangler dev"; pending="$pending backend"
  fi

  if web_up; then
    ok "frontend already running, skipped"
  elif port_open localhost 5173; then
    bad "port 5173 is held by something that does not answer. CORS only allows exactly localhost:5173. Run: bash dev.sh stop"
  else
    [ -d "$REPO/frontend/node_modules" ] || { info "installing frontend packages first..."; (cd "$REPO/frontend" && npm install >/dev/null 2>&1); }
    start_bg frontend "$REPO/frontend" "npm run dev -- --strictPort"; pending="$pending frontend"
  fi

  [ -n "$pending" ] && wait_ready $pending
}

do_status() {
  section "Status"
  backend_up && ok "backend running at $API" || info "backend NOT running"
  web_up     && ok "frontend running at $WEB" || info "frontend NOT running"
}

do_logs() {
  for n in backend frontend; do
    section "$n log (last 15 lines)"
    tail -15 "$LOGS/$n.log" 2>/dev/null || echo "  (no log yet)"
  done
}

do_stop() {
  section "Stopping"
  local n pid
  for n in backend frontend; do
    [ -f "$LOGS/$n.pid" ] && kill "$(cat "$LOGS/$n.pid")" 2>/dev/null
  done
  for i in 1 2; do
    powershell -NoProfile -Command 'Get-CimInstance Win32_Process | Where-Object { $_.Name -eq "workerd.exe" -or ($_.Name -eq "node.exe" -and $_.CommandLine -match "wrangler") } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }' >/dev/null 2>&1
    sleep 1
  done
  pid="$(netstat -ano 2>/dev/null | grep LISTENING | grep -E ':5173 ' | awk '{print $5}' | head -1)"
  [ -n "$pid" ] && taskkill //PID "$pid" //F //T >/dev/null 2>&1 && info "stopped the process on port 5173 (pid $pid)"
  info "still listening on 878x/5173 (should be empty):"
  netstat -ano 2>/dev/null | grep LISTENING | grep -E ':878[0-9] |:5173 ' || echo "      (nothing)"
}

# ---------- checks ----------
check_api() {
  section "API (needs the backend running)"
  if ! backend_up; then bad "backend not running; start it with: bash dev.sh start"; return; fi
  ok "health endpoint answers 200"

  local h
  h="$(curl -s -D - -o /dev/null --max-time 5 -H 'Origin: http://localhost:5173' "$API/api/health" | tr -d '\r' | grep -i '^access-control-allow-origin')"
  echo "$h" | grep -q 'localhost:5173' && ok "CORS allows http://localhost:5173" || bad "CORS does not allow http://localhost:5173 ($h)"
  h="$(curl -s -D - -o /dev/null --max-time 5 -H 'Origin: http://evil.example' "$API/api/health" | tr -d '\r' | grep -i '^access-control-allow-origin')"
  [ -z "$h" ] && ok "CORS gives no allow-origin to a foreign origin" || bad "CORS allowed a foreign origin ($h)"

  local d g gt gv fresh stale total lf la ls icu
  d="$(get "$API/api/dashboard/summary")"
  fresh="$(num "$d" hospitals_with_fresh_data)"; stale="$(num "$d" stale_data_count)"; total="$(num "$d" total_hospitals)"
  g="$(obj "$d" general_beds)"; gt="$(num "$g" total)"; gv="$(num "$g" vacant)"
  info "dashboard: hospitals=$total, fresh=$fresh, stale=$stale, general beds vacant $gv of $gt"

  lf="$(list_total freshness=fresh)"; la="$(list_total freshness=aging)"; ls="$(list_total freshness=stale)"
  info "hospital list by freshness: fresh=$lf, aging=$la, stale=$ls"
  if [ -n "$gt" ] && [ "$gt" -gt 0 ] && [ "${fresh:-0}" = 0 ] && [ "${stale:-0}" = 0 ]; then
    warn "dashboard reports beds but fresh=0 and stale=0 (the oddity from the handover). Compare with the list numbers above."
  fi
  [ -n "$lf" ] && [ "$fresh" != "$lf" ] && warn "dashboard fresh ($fresh) differs from list fresh ($lf)"
  [ -n "$ls" ] && [ "$stale" != "$ls" ] && warn "dashboard stale ($stale) differs from list stale ($ls)"

  icu="$(list_total hasIcu=true)"
  info "hospitals with ICU data (hasIcu=true): $icu"

  d="$(get "$API/api/queue/22/1")"
  if echo "$d" | grep -qE '"waitingCount" *: *0[,}]' && echo "$d" | grep -qE '"config" *: *null'; then
    ok "queue for Lok Nayak / General Medicine is clean (no test leftovers)"
  else
    warn "queue for 22/1 has data (leftover from testing?). Reset with a POST to /api/admin/queue/reset"
  fi
  echo "$d" | grep -qE '"simulated" *: *true' && ok "queue response carries simulated:true" || bad "queue response missing simulated:true"
}

check_code() {
  section "Frontend code (static checks)"
  local src="$REPO/frontend/src"
  [ -d "$src" ] || { bad "frontend/src not found"; return; }

  grep -rq '102 / 112' "$src/components/Layout.tsx" 2>/dev/null && ok "disclaimer with 102 / 112 is in Layout" || bad "disclaimer text not found in Layout.tsx"
  grep -rq 'DEMO DATA' "$src" && ok "'DEMO DATA' badge exists" || bad "no 'DEMO DATA' badge in the frontend"
  grep -rq 'Prototype / simulated queue' "$src/pages/Queue.tsx" && ok "queue page has the 'Prototype / simulated queue' label" || bad "queue label missing"
  grep -rq 'Not reported' "$src" && ok "'Not reported' state exists" || bad "no 'Not reported' text"
  if grep -rqE 'localStorage|sessionStorage' "$src"; then warn "browser storage is used somewhere in the frontend"; else ok "no browser storage used"; fi

  grep -q 'hasIcu' "$src/pages/Hospitals.tsx" 2>/dev/null && ok "hospital list reads the hasIcu URL parameter (Home ICU button will pre-set the filter)" || warn "Hospitals.tsx does not mention hasIcu; the Home 'Hospitals with ICU data' button may not filter"
  if grep -qE '<select|<input|type="checkbox"' "$src/pages/Compare.tsx" 2>/dev/null; then ok "Compare has in-page controls (picker)"; else warn "Compare has no select/input: it only works when opened with ?ids=1,22"; fi
  grep -q 'ErrorBox' "$src/pages/Home.tsx" 2>/dev/null && ok "Home has an error state" || warn "Home has no ErrorBox"
  grep -q "Not reported" "$src/pages/Home.tsx" 2>/dev/null && ok "Home shows 'Not reported' for zero totals" || warn "Home has no zero-total state"
  grep -n 'VITE_API_URL' "$src/lib/api.ts" 2>/dev/null | head -2 | sed 's/^/  [INFO] api.ts: /'
}

check_build() {
  section "Frontend build"
  if [ "${BUILD:-0}" != 1 ]; then info "skipped (slow). Include it with: BUILD=1 bash dev.sh check"; return; fi
  local log; log="$(mktemp)"
  if (cd "$REPO/frontend" && npm run build >"$log" 2>&1); then ok "npm run build passes (type-check + build)"; else bad "build failed:"; tail -15 "$log"; fi
  rm -f "$log"
}

check_repo() {
  section "Repository"
  git -C "$REPO" rev-parse --git-dir >/dev/null 2>&1 || { info "not a git repo, skipped"; return; }
  [ -f "$REPO/setup-frontend.sh" ] && warn "stray setup-frontend.sh in the repo root (delete it, do not commit it)"
  local un mod up
  un="$(git -C "$REPO" status --short | grep '^??' | sed 's/^?? /      /')"
  [ -n "$un" ] && { warn "untracked files:"; echo "$un"; }
  mod="$(git -C "$REPO" status --short | grep -vc '^??')"
  [ "$mod" -gt 0 ] && warn "$mod uncommitted change(s)" || ok "no uncommitted changes to tracked files"
  up="$(git -C "$REPO" log --oneline origin/main..HEAD 2>/dev/null | wc -l | tr -d ' ')"
  [ "$up" -gt 0 ] && warn "$up commit(s) not pushed yet" || ok "everything committed is pushed"
  git -C "$REPO" check-ignore -q backend/.dev.vars && ok "backend/.dev.vars is git-ignored" || bad "backend/.dev.vars is NOT git-ignored. Never commit it."
  if [ -f "$REPO/backend/.dev.vars" ]; then
    info "$(grep -E '^ALLOW_DEMO_DATA' "$REPO/backend/.dev.vars" | tr -d '\r')  (local must be true; production false)"
  else
    warn "backend/.dev.vars not found"
  fi
  grep -q 'placeholder-database-id' "$REPO/backend/wrangler.toml" 2>/dev/null && info "wrangler.toml still has the placeholder database_id (expected until Phase 8)"
}

do_check() {
  PASS=0; WARN=0; FAIL=0
  check_api
  check_code
  check_build
  check_repo
  section "Summary"
  echo "  $PASS ok, $WARN warning(s), $FAIL failure(s)"
  echo
  echo "  Not checkable by code: how the pages look at mobile width, and the Home zero state"
  echo "  with ALLOW_DEMO_DATA=false (needs a backend restart with that value)."
  [ "$FAIL" -eq 0 ]
}

do_smoke() {
  section "Backend smoke test"
  backend_up || { bad "backend not running"; return 1; }
  local pw
  pw="${ADMIN_PASSWORD:-$(grep -E '^ADMIN_PASSWORD=' "$REPO/backend/.dev.vars" 2>/dev/null | cut -d= -f2- | tr -d "\r\"'")}"
  [ -n "$pw" ] || { bad "no ADMIN_PASSWORD (set it or put it in backend/.dev.vars)"; return 1; }
  (cd "$REPO/backend" && ADMIN_PASSWORD="$pw" bash smoke-test.sh 2>&1 | tail -20)
}

case "${1:-all}" in
  all)    do_start; do_check ;;
  start)  do_start ;;
  check)  do_check ;;
  smoke)  do_start; do_smoke ;;
  status) do_status ;;
  logs)   do_logs ;;
  stop)   do_stop ;;
  *)      echo "Usage: bash dev.sh [all|start|check|smoke|status|logs|stop]"; exit 2 ;;
esac
