#!/usr/bin/env node
/**
 * Load OPD schedules into ResQ through the admin API.
 *
 *   node backend/scripts/load-opd-schedules.mjs                       dry run (changes nothing)
 *   node backend/scripts/load-opd-schedules.mjs --apply               write hospital-wide registration rows only
 *   node backend/scripts/load-opd-schedules.mjs --apply --with-departments   also write department rows
 *   add --limit N to write at most N rows (use --limit 1 first to test)
 *
 * Env: BASE (default http://127.0.0.1:8787), ADMIN_PASSWORD (only for --apply).
 * Data: backend/data/opd-schedules.json (compact entries; one row is written per day).
 * Safety: rows already present (same hospital, department, clinic type, day, start) are skipped.
 * If the existing rows of a hospital cannot be read, the script refuses to write (NULL
 * department rows are not protected by the database's unique rule).
 */
import { readFileSync } from 'node:fs';

const BASE = (process.env.BASE || 'http://127.0.0.1:8787').replace(/\/$/, '');
const argv = process.argv.slice(2);
const APPLY = argv.includes('--apply');
const WITH_DEPTS = argv.includes('--with-departments');
const li = argv.indexOf('--limit');
const LIMIT = li >= 0 ? parseInt(argv[li + 1], 10) : Infinity;
if (li >= 0 && !(LIMIT > 0)) { console.error('--limit needs a positive number'); process.exit(1); }

const entries = JSON.parse(readFileSync(new URL('../data/opd-schedules.json', import.meta.url), 'utf8'));

async function api(path, opts = {}) {
  let res;
  try { res = await fetch(BASE + path, opts); }
  catch { console.error(`Cannot reach ${BASE}.`); process.exit(1); }
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  return { status: res.status, body };
}
const firstArray = (d) => (Array.isArray(d) ? d : d && typeof d === 'object' ? Object.values(d).find(Array.isArray) : undefined);

// validate the data file
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
for (const [i, e] of entries.entries()) {
  const bad = (m) => { console.error(`Data problem in entry ${i + 1} (${e.hospital}): ${m}`); process.exit(1); };
  if (!TIME.test(e.start) || !TIME.test(e.end) || e.end <= e.start) bad('bad times');
  if (!['morning', 'special'].includes(e.clinic_type)) bad('bad clinic_type');
  if (!Array.isArray(e.days) || !e.days.length || e.days.some((d) => !(d >= 1 && d <= 7))) bad('bad days');
  if (!e.source_url || !e.verified_on) bad('missing source_url or verified_on');
}

const hosp = await api('/api/hospitals?limit=100');
if (hosp.status !== 200) { console.error('Could not read hospitals, status', hosp.status); process.exit(1); }
const byName = new Map(firstArray(hosp.body?.data).map((h) => [h.name, h]));

const dep = await api('/api/departments');
const depList = firstArray(dep.body?.data);
if (dep.status !== 200 || !depList) { console.error('Could not read departments (status ' + dep.status + ').'); process.exit(1); }
const depBySlug = new Map(depList.map((d) => [d.slug, d]));

// expand entries into rows
const rows = [];
for (const e of entries) {
  const h = byName.get(e.hospital);
  const dd = e.department ? depBySlug.get(e.department) : null;
  for (const day of e.days) {
    rows.push({ e, h, dd, day, scope: e.department ? 'department' : 'hospital',
      problem: !h ? 'hospital not found' : e.department && !dd ? 'department not found' : null });
  }
}
const problems = rows.filter((r) => r.problem);
if (problems.length) { console.error('Problems: ' + [...new Set(problems.map((r) => r.e.hospital + ': ' + r.problem))].join('; ')); process.exit(1); }

// read what already exists, per hospital; refuse if unreadable
const existing = new Map();
for (const hid of new Set(rows.map((r) => r.h.id))) {
  const r = await api(`/api/hospitals/${hid}/opd`);
  const list = firstArray(r.body?.data);
  if (r.status !== 200 || !list) {
    console.error(`Cannot read existing OPD rows for hospital #${hid} (status ${r.status}, body starts: ${JSON.stringify(r.body)?.slice(0, 160)}). Refusing to continue.`);
    process.exit(1);
  }
  existing.set(hid, list);
}
const norm = (v) => (v == null ? null : Number(v));
const exists = (r) => existing.get(r.h.id).some((x) =>
  norm(x.department_id) === (r.dd ? norm(r.dd.id) : null) &&
  x.clinic_type === r.e.clinic_type && Number(x.day_of_week) === r.day &&
  String(x.registration_start).slice(0, 5) === r.e.start);

for (const r of rows) r.action = exists(r) ? 'EXISTS' : (r.scope === 'department' && !WITH_DEPTS ? 'SKIP-DEPT' : 'ADD');

const DAYS = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
for (const e of entries) {
  const mine = rows.filter((r) => r.e === e);
  const acts = [...new Set(mine.map((r) => r.action))].join('/');
  console.log(`${acts.padEnd(9)} ${e.hospital.slice(0, 18).padEnd(18)} ${(e.department ?? '(registration)').padEnd(17)} ${e.clinic_type.padEnd(8)} ${e.days.map((d) => DAYS[d]).join(',').padEnd(24)} ${e.start}-${e.end}`);
}
const n = (a) => rows.filter((r) => r.action === a).length;
console.log(`\nADD ${n('ADD')}  EXISTS ${n('EXISTS')}  SKIP-DEPT ${n('SKIP-DEPT')}  (rows in file: ${rows.length})`);

if (!APPLY) { console.log('Dry run only. Nothing was changed. Re-run with --apply to write.'); process.exit(0); }

const password = process.env.ADMIN_PASSWORD;
if (!password) { console.error('Set ADMIN_PASSWORD in your terminal first.'); process.exit(1); }
const login = await api('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
const token = login.body?.data?.token;
if (login.status !== 200 || !token) { console.error('Login failed, status', login.status); process.exit(1); }

let ok = 0, failed = 0;
for (const r of rows.filter((x) => x.action === 'ADD')) {
  if (ok >= LIMIT) break;
  const res = await api('/api/admin/opd-schedules', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      hospital_id: r.h.id, department_id: r.dd ? r.dd.id : null, clinic_type: r.e.clinic_type,
      day_of_week: r.day, registration_start: r.e.start, registration_end: r.e.end,
      notes: r.e.notes, source_url: r.e.source_url, verified_on: r.e.verified_on,
    }),
  });
  if (res.status === 401) { console.error('Token rejected (401). Stopping.'); process.exit(1); }
  if (res.status === 200 || res.status === 201) { ok++; }
  else { failed++; console.error(`FAILED ${r.e.hospital} ${r.e.department ?? 'registration'} ${DAYS[r.day]}: ${res.status} ${JSON.stringify(res.body?.error ?? res.body)}`); if (failed >= 3) { console.error('3 failures, stopping.'); break; } }
}
console.log(`\nDone. Added ${ok}, failed ${failed}.`);
process.exit(failed ? 1 : 0);
