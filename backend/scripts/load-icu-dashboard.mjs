#!/usr/bin/env node
/**
 * Load a hand-copied Delhi ICU dashboard snapshot into ResQ through the admin API.
 *
 *   node backend/scripts/load-icu-dashboard.mjs <snapshot.json>                 dry run (changes nothing)
 *   node backend/scripts/load-icu-dashboard.mjs <snapshot.json> --apply         write
 *   add --limit N to write at most N hospitals
 *
 * Env: BASE (default http://127.0.0.1:8787), ADMIN_PASSWORD (only for --apply).
 * One ICU record per hospital: total and vacant are summed over the hospital's units;
 * the as-of time is the OLDEST unit update (so freshness is never overstated).
 * Records are saved unverified, source_type official_dashboard. Hospitals whose units all
 * have 0 beds are not loaded. Rows already present (same hospital, as-of time, source) are skipped.
 * The snapshot's expected totals must match the sum of its rows, or nothing is written.
 */
import { readFileSync } from 'node:fs';

const BASE = (process.env.BASE || 'http://127.0.0.1:8787').replace(/\/$/, '');
const argv = process.argv.slice(2);
const APPLY = argv.includes('--apply');
const li = argv.indexOf('--limit');
const LIMIT = li >= 0 ? parseInt(argv[li + 1], 10) : Infinity;
if (li >= 0 && !(LIMIT > 0)) { console.error('--limit needs a positive number'); process.exit(1); }
const file = argv.find((a, i) => !a.startsWith('--') && argv[i - 1] !== '--limit');
if (!file) { console.error('Usage: node load-icu-dashboard.mjs <snapshot.json> [--apply] [--limit N]'); process.exit(1); }
const snap = JSON.parse(readFileSync(file, 'utf8'));

// dashboard spelling -> name in the ResQ database
const NAME_MAP = {
  'Lok Nayak Hospital': 'Lok Nayak Hospital (LNJP)',
  'Lal Bahadur Shastri Hospital': 'Lal Bahadur Shastri Hospital',
  'Bhagwan Mahavir Hospital': 'Bhagwan Mahavir Hospital',
  'Chacha nehru bal Chikitsalaya': 'Chacha Nehru Bal Chikitsalaya',
  'Institute of Liver and Biliary Sciences': 'ILBS',
  'Dr Baba Saheb Ambedkar Hospital': 'Dr. Baba Saheb Ambedkar Hospital',
  'GURU TEG BAHADUR HOSPITAL': 'Guru Teg Bahadur Hospital',
  'Rajeev Gandhi Super Speciality Hospital': 'Rajiv Gandhi Super Speciality Hospital',
  'Burari Hospital': 'Burari Hospital',
  'Deen Dayal Upadhyay hospital': 'Deen Dayal Upadhyay Hospital',
  'Deep Chand Bandhu': 'Deep Chand Bandhu Hospital',
  'Dr Hedgewar Arogya Sansthan': 'Dr. Hedgewar Arogya Sansthan',
  'Indira Gandhi Hospital, Dwarka': 'Indira Gandhi Hospital',
  'Sanjay Gandhi Memorial Hospital': 'Sanjay Gandhi Memorial Hospital',
  'Guru Gobind Singh Govt. Hospital': 'Guru Govind Singh Govt. Hospital',
  'Delhi state cancer institute': 'Delhi State Cancer Institute',
  'Pt. Madan Mohan Malviya Hospital': 'Pt. Madan Mohan Malviya Hospital',
  'Aruna Asaf Ali Govt. Hospital': 'Aruna Asaf Ali Govt. Hospital',
  'Shri Dada Dev Matri Avum Shishu Chikitsalaya': 'Shri Dada Dev Matri Avum Shishu Chikitsalaya',
  'G.B. PANT HOSPITAL': 'G.B. Pant Hospital (GIPMER)',
  'Institute of Human Behaviour and Allied Sciences': 'IHBAS',
  'Janakpuri Super Speciality Hospital Society': 'Janakpuri Super Speciality Hospital',
};

function istToMs(s) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}) (am|pm)$/i.exec(s);
  if (!m) return NaN;
  const h = (+m[4] % 12) + (m[6].toLowerCase() === 'pm' ? 12 : 0);
  return Date.UTC(+m[3], +m[2] - 1, +m[1], h, +m[5]) - 19800000;
}
const utc = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const ist = (ms) => { const i = new Date(ms + 19800000).toISOString(); return `${i.slice(8, 10)}/${i.slice(5, 7)} ${i.slice(11, 16)} IST`; };

// aggregate and validate
let sumTotal = 0, sumVacant = 0;
const hospitals = new Map();
for (const [n, dash, unit, total, vacant, time] of snap.units) {
  const bad = (m) => { console.error(`Data problem in row ${n} (${dash}): ${m}`); process.exit(1); };
  if (!NAME_MAP[dash]) bad('hospital name has no mapping');
  if (!Number.isInteger(total) || !Number.isInteger(vacant) || total < 0 || vacant < 0 || vacant > total) bad('impossible numbers');
  const ms = istToMs(time);
  if (Number.isNaN(ms)) bad('cannot read time ' + time);
  if (ms > Date.now()) bad('time is in the future');
  sumTotal += total; sumVacant += vacant;
  const name = NAME_MAP[dash];
  const h = hospitals.get(name) ?? { name, units: [], total: 0, vacant: 0, oldest: Infinity, newest: -Infinity };
  h.units.push({ unit, total, vacant });
  h.total += total; h.vacant += vacant;
  h.oldest = Math.min(h.oldest, ms); h.newest = Math.max(h.newest, ms);
  hospitals.set(name, h);
}
if (sumTotal !== snap.expected.total || sumVacant !== snap.expected.vacant) {
  console.error(`CHECKSUM FAILED: rows add up to total ${sumTotal}, vacant ${sumVacant}; the dashboard says ${snap.expected.total} and ${snap.expected.vacant}. Fix the data file.`);
  process.exit(1);
}
console.log(`CHECKSUM OK: total ${sumTotal}, vacant ${sumVacant} match the dashboard's own totals.`);

async function api(path, opts = {}) {
  let res;
  try { res = await fetch(BASE + path, opts); } catch { console.error(`Cannot reach ${BASE}.`); process.exit(1); }
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
  return { status: res.status, body };
}
const firstArray = (d) => (Array.isArray(d) ? d : d && typeof d === 'object' ? Object.values(d).find(Array.isArray) : undefined);

const hosp = await api('/api/hospitals?limit=100');
const list = firstArray(hosp.body?.data);
if (hosp.status !== 200 || !list) { console.error('Could not read hospitals, status', hosp.status); process.exit(1); }
const byName = new Map(list.map((h) => [h.name, h]));
const missing = [...hospitals.keys()].filter((n) => !byName.has(n));
if (missing.length) { console.error('Not found in ResQ: ' + missing.join('; ')); process.exit(1); }

const rows = [];
for (const h of [...hospitals.values()].sort((a, b) => a.name.localeCompare(b.name))) {
  if (h.total === 0) continue;
  const rec = byName.get(h.name);
  const hist = await api(`/api/hospitals/${rec.id}/availability/history?resourceType=icu_bed&limit=100`);
  const prior = firstArray(hist.body?.data);
  if (hist.status !== 200 || !prior) { console.error(`Cannot read existing ICU rows for ${h.name} (status ${hist.status}). Refusing to continue.`); process.exit(1); }
  const asOf = utc(h.oldest);
  const exists = prior.some((r) => r.reported_at === asOf && r.source_type === 'official_dashboard');
  const unitText = h.units.map((u) => `${u.unit} ${u.vacant}/${u.total}`).join('; ');
  const note = `Sum of ${h.units.length} ICU unit${h.units.length > 1 ? 's' : ''} on the Delhi ICU dashboard, including neonatal and paediatric ICUs. As-of time is the oldest unit update (newest: ${ist(h.newest)}). Units, vacant/total: ${unitText}.`;
  rows.push({ h, rec, asOf, exists, note, action: exists ? 'EXISTS' : 'ADD' });
}
for (const r of rows) {
  console.log(`${r.action.padEnd(6)} ${r.h.name.slice(0, 44).padEnd(44)} ${String(r.h.units.length).padStart(2)} units  vacant ${String(r.h.vacant).padStart(3)} of ${String(r.h.total).padStart(3)}  as of ${ist(r.h.oldest)}`);
}
console.log(`\nNot loaded (dashboard lists no ICU beds): ${snap.no_icu_beds_listed.length} hospitals.`);
const n = (a) => rows.filter((r) => r.action === a).length;
console.log(`ADD ${n('ADD')}  EXISTS ${n('EXISTS')}`);
if (!APPLY) { console.log('Dry run only. Nothing was changed.'); process.exit(0); }

const password = process.env.ADMIN_PASSWORD;
if (!password) { console.error('Set ADMIN_PASSWORD first.'); process.exit(1); }
const login = await api('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
const token = login.body?.data?.token;
if (login.status !== 200 || !token) { console.error('Login failed, status', login.status); process.exit(1); }

let ok = 0, failed = 0;
for (const r of rows.filter((x) => x.action === 'ADD')) {
  if (ok >= LIMIT) break;
  const res = await api('/api/admin/availability', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      hospital_id: r.rec.id, resource_type: 'icu_bed', report_status: 'reported',
      total: r.h.total, occupied: r.h.total - r.h.vacant, vacant: r.h.vacant,
      verification: 'unverified', source_type: 'official_dashboard', source_url: snap.source_url,
      reported_at: r.asOf, note: r.note,
    }),
  });
  if (res.status === 401) { console.error('Token rejected (401). Stopping.'); process.exit(1); }
  if (res.status === 201 || res.status === 200) ok++;
  else { failed++; console.error(`FAILED ${r.h.name}: ${res.status} ${JSON.stringify(res.body?.error ?? res.body)}`); if (failed >= 3) { console.error('3 failures, stopping.'); break; } }
}
console.log(`\nDone. Added ${ok}, failed ${failed}.`);
process.exit(failed ? 1 : 0);
