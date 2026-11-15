# ResQ – Handover (state as of 15 Nov 2026)

## 1. What this project is
ResQ is a free, no-credit-card web app for Delhi government hospitals: bed / ICU / ventilator availability (with source and timestamp), OPD schedules, availability history, and a **simulated** OPD queue with wait-time estimates. It is an information tool, **not an emergency service**.

- Stack: TypeScript, Cloudflare Workers + Hono + D1 (backend), React + Vite + Tailwind + React Router + Recharts (frontend, **built except the admin UI**).
- Repo: github.com/AshharAhmadKhan/ResQ-delhi (local: `~/zen/ResQ-delhi`).
- Source of truth: `RESQ-SPEC.md` at the repo root. Agent rules: `.kiro/steering/resq.md`.
- API reference: `backend/API.md` (every endpoint with a curl example).

## 2. How we work
- Spec was written in a chat with Claude. The user runs Kiro (free tier, limited credits) for some phases and uses the Claude chat for the rest. Since the backend freeze, all work has been done in the Claude chat.
- The user verifies each step in **Git Bash** before committing. The agent never runs `git commit` or `git push`.
- Tests are curl-based: `backend/smoke-test.sh` (Bash only; never create a PowerShell version).
- **Frontend method (as practised):** Claude writes each screen as a **downloaded `.sh` script** that writes the files and runs `npm run build` (pasting long scripts into Git Bash garbles them). The user runs `sed -i 's/\r$//' ~/Downloads/<script>.sh` then `bash ~/Downloads/<script>.sh`, tests in the browser, and commits. Kiro was not needed for the frontend.
- Give all bash as **one block**. Scripts that pause use `read ... < /dev/tty`.
- **Dev servers:** `bash dev.sh` (repo root) starts the backend (`127.0.0.1:8787`) and frontend (`localhost:5173`) **in the background** with logs in `.dev-logs/` (git-excluded). Opening new Git Bash windows from a script did not work on this machine. Modes: `start`, `check`, `status`, `smoke`, `stop`, `logs`; `BUILD=1 bash dev.sh check` includes the frontend build. Closing the Git Bash window that ran it may stop the servers.
- **Patch scripts:** to change existing code, Claude writes a `.sh` that patches with whitespace-tolerant regex (exact-match patches failed once on real files), runs the smoke test and the build, and **commits, tags and pushes only if both pass**; it restores tracked files itself on any failure. Copy it with `cp` (not `mv`) from Downloads.
- **Windows gotcha for scripts:** Windows Node cannot read Git Bash's `/tmp` (it resolves to `C:\tmp`). Pass files to `node` by a repo-relative path.

## 3. Done – backend is FROZEN

| Phase | What | Commit |
|---|---|---|
| 1 | Project setup, migration `0001_init.sql`, `/api/health` | committed earlier |
| 2 | Idempotent seed: 41 hospitals (30 delhi_govt, 8 society_autonomous, 3 central_govt), 8 departments, optional `--demo` (15 demo availability rows) | committed earlier |
| 3 | Public read API (hospitals list/detail/compare, availability current/history, OPD, departments, dashboard summary), zod validation, freshness logic, demo filtering | committed earlier |
| 4 | Admin API: login, HS256 JWT (8 h), hospital / availability / department / OPD / capacity CRUD | committed earlier |
| 5 | Queue simulation: config, tokens, status transitions, wait-time formula, IST dates | `58bc6b6` |
| 6 | Self-contained smoke test, `DELETE /api/admin/departments/:id`, `DELETE /api/admin/queue-config`, JSON 400 for bad JSON, `API.md` | `146f2d1` |
| 6b | Body size limit (64 KB, 413), JSON 404 and 500 handlers, production-safe smoke test (no `demo` source type in test data) | `4ff7eea` |
| 6c (v1.2) | Backend reopened once and **re-frozen**: `GET /api/hospitals?freshness=` now filters before count and paging (it used to report a wrong `meta.total` and filter after paging); admin endpoints that read a JSON body return **400 instead of 500** on an empty body (15 body reads); 4 regression checks added to the smoke test; Home tile label corrected | `6b1f215`, tag `backend-freeze-v1.2` |
| dev | `dev.sh` helper (start, check, smoke, stop, logs) | committed and pushed |

### Final verification results
- **After v1.2 (`6b1f215`):** the smoke test now has 118 checks (114 + 4 regression checks: `meta.total` equals the item count for `freshness=fresh|aging|stale`, and an empty body gives 400). The fix script's commit step is gated on the smoke test exiting 0 and on `npm run build` passing; both passed. The final "Passed/Failed" count line was not shown in that run's output, so run `cd backend && bash smoke-test.sh | tail -3` once to see 118/0.
- Earlier, at `4ff7eea`: `bash smoke-test.sh`: **114 passed, 0 failed, 0 skipped**, run twice in a row.
- Run from a **freshly wiped, migrated and seeded** local database: 114/114.
- Cleanup is clean: 0 leftover tokens, 0 ZZ departments, 0 active ZZ hospitals, 0 ZZ availability rows.
- `ALLOW_DEMO_DATA=false` verified by hand: hospital detail, availability, history, list and compare return 0 demo rows; dashboard drops from (2 fresh hospitals, general 1500/347, ICU 150/35) to zeros; `seed-demo` returns 403. Setting restored to `true` afterwards.
- CORS verified: `http://localhost:5173` allowed (GET, POST, PUT, PATCH, DELETE, OPTIONS; headers Content-Type + Authorization); a foreign origin gets no allow-origin header.
- Unknown route → JSON `NOT_FOUND` 404. Oversized admin body → 413. Malformed JSON → 400. Wrong password → 401.

### Frontend (Phase 7a + 7b) – DONE, committed

| What | Commit |
|---|---|
| Scaffold, API client, layout + permanent disclaimer, hospital list, hospital detail, history chart, compare, queue page | `0194e18` |
| Home dashboard (replaces "Setup check"), `/for-hospitals` page and link from Home | `038885b` (pushed to origin/main) |

- Stack as installed: Vite 8, React 19, TypeScript, Tailwind 4, React Router 8, Recharts 3. Dev origin exactly `http://localhost:5173`.
- Palette: burgundy `#6B1E2E`, dark coffee `#4F3624`, coffee `#6F4E37`, cream background `#FAF5EF`.
- Routes: `/` dashboard (tiles from `/api/dashboard/summary`; a zero total shows "Not reported"), `/hospitals` (filters kept in the URL, 12 per page), `/hospitals/:id` (availability tiles, contact, reference capacity, OPD, history chart with General/ICU/Ventilator buttons), `/compare?ids=1,22` (2–3 ids), `/queue?hospital=22&department=1`, `/for-hospitals`, and a not-found page.
- Files: `frontend/src/{pages,components,lib}` (`lib/`: `api.ts`, `time.ts`, `types.ts`, `detailTypes.ts`, `compareTypes.ts`, `queueTypes.ts`, `labels.ts`, `sources.ts`).
- Browser-verified by the user: list (41 hospitals, 4 pages), detail, history chart, compare, queue empty state, queue with seeded data (waiting, serving, completed, not-found tokens; mobile width), Home ("looks great"), For hospitals.
- **Resolved by `bash dev.sh check` (code checks):** the hospital list reads the `hasIcu` URL parameter (the Home ICU button pre-sets the filter); `/compare` has in-page controls (a picker); Home has an error state and shows "Not reported" for zero totals; disclaimer, DEMO DATA badge and queue label are present; no browser storage is used.
- **Still not confirmed in a browser:** Home with `ALLOW_DEMO_DATA=false` (zero state, needs a backend restart with that value) and Home with the API stopped (the error box exists in code but was not seen). The Home tile "Updated in the last 6 hours" was relabelled **"Fresh ICU reports (under 6 h)"** because the dashboard counts only ICU reports.
- Build prints a >500 kB chunk warning (harmless; code-split later if wanted).
- **Admin UI: deferred by decision (15 Nov 2026).** It is meant for hospital staff, so it waits for a hospital collaboration. The admin API stays as is.

## 4. API facts the frontend needs
Always re-check the exact field names with `curl` or `backend/API.md` before building a screen. The notes below are what was observed during testing.

**Base URL (local):** `http://127.0.0.1:8787`. Frontend env var: `VITE_API_URL`.
**Vite dev origin must be exactly `http://localhost:5173`** (CORS does not allow `127.0.0.1:5173`).

**Response format**
- Success: `{ "data": ..., "meta": { ... } }` (list endpoints: `meta.total`, `meta.limit`, `meta.offset`).
- Error: `{ "error": { "code": "...", "message": "...", "details": [...] } }`.
- Status codes: 200, 201, 204 (no body), 400 (bad JSON), 401, 403, 404, 409, 413, 422, 500.
- Pagination: `?limit=20&offset=0`, max limit 100.
- **Freshness filter (`/api/hospitals?freshness=`)** looks only at the hospital's **ICU** record, using the same `calculateFreshness` as the response. Hospitals without reported ICU data never match a freshness filter. `meta.total` and paging now respect the filter (fixed in v1.2).

**Auth:** `POST /api/admin/login` with `{"password": "..."}` → `{"data":{"token","expiresAt"}}`. Send `Authorization: Bearer <token>` on every `/api/admin/*` call. On any 401, log out. There are **no admin GET endpoints**; the admin UI reads data from the public GET endpoints.

**Public endpoints**
- `GET /api/health`
- `GET /api/hospitals` (`search`, `category`, `specialty`, `hasIcu=true`, `freshness=fresh|aging|stale`, `limit`, `offset`); each item has an availability summary object; sorted by name, case-insensitive
- `GET /api/hospitals/:id` (details + current availability for the 3 resource types with freshness + reference capacity + OPD)
- `GET /api/hospitals/compare?ids=1,2,3` (2–3 ids, else 422)
- `GET /api/hospitals/:id/availability`
- `GET /api/hospitals/:id/availability/history` (`resourceType`, `from`, `to`, `limit`)
- `GET /api/hospitals/:id/opd` (`day=1..7`)
- `GET /api/departments`
- `GET /api/dashboard/summary` → `{total_hospitals, hospitals_with_fresh_data, stale_data_count, general_beds:{total,vacant}, icu_beds:{total,vacant}}`
- `GET /api/queue/:hospitalId/:departmentId` (today's IST queue summary)
- `GET /api/queue/:hospitalId/:departmentId/tokens/:tokenNumber`

**Admin endpoints (JWT):** hospitals POST/PUT/DELETE (soft delete), availability POST/PATCH/DELETE, departments POST/DELETE, OPD schedules POST/PUT/DELETE (`source_url` and `verified_on` required), capacity-reference PUT (upsert), queue-config PUT/DELETE, queue tokens POST (issue) and PATCH `/queue/tokens/:id` (status), `queue/seed-demo` (403 unless `ALLOW_DEMO_DATA=true`), `queue/reset`.

**Casing (known inconsistency, documented in API.md):** queue lookup responses use camelCase (`estimatedWaitMinutes`, `patientsAhead`, `queueDate`, `currentlyServing`, `waitingCount`). Token and config records and all other endpoints use snake_case. Display what the API returns; do not rename in the backend.

**Queue admin request bodies (camelCase, JSON body required):** `PUT /api/admin/queue-config` `{hospitalId, departmentId, avgConsultMinutes, activeDoctors}`; `DELETE /api/admin/queue-config` `{hospitalId, departmentId}` (204); `POST /api/admin/queue/tokens` `{hospitalId, departmentId}`; `PATCH /api/admin/queue/tokens/:id` `{status}`; `POST /api/admin/queue/seed-demo` `{hospitalId, departmentId, count}` (201, 409 if tokens exist, 403 if demo disabled); `POST /api/admin/queue/reset` `{hospitalId, departmentId}` (deletes today's tokens). **With no body they now return 400** `BAD_REQUEST` (v1.2; it used to be 500), with `{}` they return 422. Department 1 = General Medicine.

**Observed queue shapes:** summary `{hospitalId, hospitalName, departmentId, departmentName, queueDate, waitingCount, currentlyServing[], config|null, estimatedWaitForNewTokenMinutes|null, queueLastUpdated|null, simulated}`. Token lookup `{tokenNumber, status, patientsAhead, estimatedWaitMinutes, message, queueDate, createdAt, updatedAt, simulated}`; completed tokens return `estimatedWaitMinutes: null` and `message: null` (the UI shows "This token has been completed."). Neither the summary nor the lookup exposes a token **id**, so an admin Queue tab would have to keep ids from issue responses or the backend would need a read endpoint.

**Rules that drive the UI**
- Freshness (computed by the API from `reported_at`): `fresh` < 6 h, `aging` 6–24 h, `stale` > 24 h.
- `report_status = 'unreported'` means numbers are `null`. The UI must show **"Not reported"**, never 0 and never "Available".
- Timestamps are UTC ISO strings; the UI displays them in **Asia/Kolkata**.
- Queue is always labeled **"Prototype / simulated queue – not connected to any hospital"**. Every queue response has `simulated: true`.
- Demo rows (`source_type = 'demo'`) must carry a **"DEMO DATA"** badge. In production they are hidden by the API.
- Persistent disclaimer: *"Information is compiled from public sources and may be outdated. Confirm by phone before travelling or transferring a patient. In an emergency call 102 / 112."*
- The frontend never computes availability or wait times; it displays what the API returns.
- Admin forms mirror backend validation messages (occupied > total, inconsistent vacant → 422).

**Local IDs worth knowing** (follow seed order): 1 ASBH, 18 GTB, 22 Lok Nayak (LNJP), 39 AIIMS, 40 VMMC & Safdarjung. These five have demo availability rows. A hospital deleted via the admin API is soft-deleted (`is_active=0`) and returns 404 publicly; its name still blocks re-use (409).

## 5. Left to do

### Phase 7 – Frontend: public pages DONE, admin UI DEFERRED
- **7a + 7b: done** (see "Frontend" above).
- **7c (admin login + tabs): deferred.** Revisit only if a hospital agrees to publish its own data. If revived: login, then tabs Hospitals / Availability / OPD / Queue; token in memory (sessionStorage acceptable); log out on any 401; the queue-token-id question above must be decided first; there is no admin list endpoint for inactive hospitals.
- Acceptance for admin flows is covered meanwhile by the backend smoke test (114/114).

### Phase 8 – Free deployment (needs the user's own Cloudflare login)
Follow spec Section 12, Phase 8. Before/while deploying:
1. Create a free Cloudflare account (no card; do **not** enable R2), `npx wrangler login`.
2. `npx wrangler d1 create resq`, paste the real `database_id` into `wrangler.toml` (currently `placeholder-database-id-replace-after-wrangler-d1-create`).
3. `npx wrangler d1 migrations apply resq --remote`; run the seed against the remote DB **without `--demo`**.
4. `npx wrangler secret put ADMIN_PASSWORD` and `JWT_SECRET` (long random values); set `ALLOW_DEMO_DATA=false` in production.
5. `npx wrangler deploy`; note the `*.workers.dev` URL.
6. Frontend: set `VITE_API_URL`, `npm run build`, `npx wrangler pages deploy dist`.
7. Add the real `*.pages.dev` URL to the CORS allow-list (`backend/src/middleware/cors.ts`) and redeploy.
8. Re-run `BASE=https://<worker-url> ADMIN_PASSWORD=... SKIP_DEMO=1 bash smoke-test.sh`. Note: the smoke test creates and deletes its own ZZ rows, but soft-deleted ZZ hospitals remain in the remote DB (hospital delete is a soft delete by design). Clean those deliberately.
9. Check the name "ResQ" and the `*.pages.dev` / `*.workers.dev` subdomain are not already taken.

### Real data entry (after deployment, spec Section 13)
OPD schedules and `capacity_reference` tables are empty. With no admin UI, fill them by hand from official sources by **scripts that call the admin API** (a small data-loading script is still to be written), with `source_url` and `verified_on`. Until data is loaded, the deployed site shows "Not reported" almost everywhere, and the queue page shows only its empty state (`seed-demo` is 403 in production). Never fabricate availability; use `unreported` records when a source does not show a resource. Candidate OPD sources are listed in spec Section 3.2 and 4.3 (re-verify each before use). Terms of use for each source have not been reviewed.

## 6. Known issues and notes
- Seed script's final summary prints `Departments: 0 / Hospitals: 0 / Availability Records: 0`. This is cosmetic and left unfixed; the database counts are correct (41 / 8 / 15 demo).
- The smoke test's freshness checks use `date -u -d` (works in Git Bash); they are skipped if unavailable.
- The IST date check in the smoke test must use `date -u -d "+5 hours 30 minutes" +%F`. Git Bash ignores `TZ=Asia/Kolkata`. Kiro reverted this fix twice; re-check it if the script is ever regenerated.
- Two additions beyond the spec: `DELETE /api/admin/departments/:id` (409 if referenced) and `DELETE /api/admin/queue-config`. Both are in `API.md`.
- Soft-deleted `ZZ%` hospitals accumulate in the local DB. Purge locally with:
  `npx wrangler d1 execute resq --local --command "DELETE FROM hospitals WHERE name LIKE 'ZZ%'"`
  (If a foreign-key error appears, delete that hospital's `availability_records` and `capacity_reference` rows first.)
- zod 4 is installed (API differs from zod 3).
- Queue lookups on a queue with no config return 200 with a null estimate.
- Secrets: `backend/.dev.vars` is git-ignored (verified). It must never be committed. Local `ALLOW_DEMO_DATA` must be `true`; production `false`.
- Not covered by the smoke test: the `ALLOW_DEMO_DATA=false` filter (checked by hand, procedure below).
- Local dev admin password is `test-password-123` (local only; production must use long random secrets set with `wrangler secret put`). Do not paste real secrets into chat.
- **Dashboard oddity: RESOLVED, not a bug.** `/api/dashboard/summary` counts only ICU reports. The local demo rows were 12-21 hours old, so they are all "aging" (6-24 h), and 0 fresh / 0 stale is correct. The summary has no "aging" count. The earlier mismatch with the list endpoint was the freshness-total bug above, now fixed.
- Admin `seed-demo` / `reset` 500 on an empty body: **fixed in v1.2** (400).
- The stray `setup-frontend.sh` was deleted.
- Local DB currently holds the 15 demo availability rows (5 hospitals); queue tables are clean after testing (reset and config deleted).
- Everything is pushed. The backend is frozen at tag `backend-freeze-v1.2` (`6b1f215`). Reopen it only deliberately, with a smoke-test case for the change.

## 7. Handy commands (Git Bash)

Easiest way to start everything and check the repo: `cd ~/zen/ResQ-delhi && bash dev.sh` (see Section 2). The manual commands below still work.

Start the API (leave the window open; it must say `Ready on http://127.0.0.1:8787`):
```bash
cd ~/zen/ResQ-delhi/backend
npx wrangler dev
```

Run the full backend test (second window; password is the one in your `.dev.vars`):
```bash
cd ~/zen/ResQ-delhi/backend
export ADMIN_PASSWORD='<value from .dev.vars>'
bash smoke-test.sh
```

Wipe, migrate and reseed the local database (stop servers first; do not press Ctrl+C during the seed, it takes a few minutes):
```bash
cd ~/zen/ResQ-delhi/backend
rm -rf .wrangler/state
npx wrangler d1 migrations apply resq --local
node scripts/seed.mjs --demo
```

**Windows gotcha:** old `wrangler dev` / `workerd` processes can keep running, hold port 8787 and lock the SQLite files (`rm` says "Device or resource busy", or the new server starts on 8788/8789). Kill them with:
```bash
for i in 1 2 3; do
  powershell -NoProfile -Command 'Get-CimInstance Win32_Process | Where-Object { $_.Name -eq "workerd.exe" -or ($_.Name -eq "node.exe" -and $_.CommandLine -match "wrangler") } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }'
  sleep 3
done
netstat -ano | grep LISTENING | grep -E ':878[0-9] '
```
The last line must print nothing. If Kiro or another terminal has a `wrangler dev` task running, stop it there too.

Manual check of the demo filter: set `ALLOW_DEMO_DATA=false` in `backend/.dev.vars`, restart `wrangler dev`, confirm `curl -s http://127.0.0.1:8787/api/hospitals/22` contains no `"source_type":"demo"` and `seed-demo` returns 403, then set it back to `true`.

Frontend commands (second and third windows; `wrangler dev` must be running in its own window):
```bash
cd ~/zen/ResQ-delhi/frontend
npm run dev      # http://localhost:5173
npm run build    # type-check + production build
```

Queue test pattern (config, seed 10 demo tokens for Lok Nayak 22 / General Medicine 1, then clean up): `PUT /api/admin/queue-config`, `POST /api/admin/queue/seed-demo`, test in the browser, then `POST /api/admin/queue/reset` and `DELETE /api/admin/queue-config`, all with JSON bodies as listed in section 4.

## 8. Next step
**Phase 8 (deployment)**, one step at a time; it needs the user's own Cloudflare login (spec Section 12). All open backend questions are closed.

**Step 1 (next):** free Cloudflare account (no card, no R2), then in Git Bash: `cd ~/zen/ResQ-delhi/backend`, `npx wrangler login`, `npx wrangler whoami`, `npx wrangler d1 create resq`. The user pastes the output (no secrets); Claude then writes a script that puts the `database_id` into `wrangler.toml`, applies migrations to the remote DB and seeds it without `--demo`.

**Then:** secrets via `wrangler secret put` (long random `ADMIN_PASSWORD` and `JWT_SECRET`, typed in the user's own terminal, never pasted in chat), `ALLOW_DEMO_DATA=false` in production, `npx wrangler deploy`, frontend build with `VITE_API_URL`, `wrangler pages deploy dist`, add the real `*.pages.dev` URL to the CORS list and redeploy, run the smoke test against the Worker URL with `SKIP_DEMO=1`.

**Decisions still open:** load a little real OPD/capacity data (via an API script) before going live, or deploy with everything "Not reported"; a public contact line for `/for-hospitals`; confirm the name "ResQ" and the `*.pages.dev` / `*.workers.dev` subdomains are free.
