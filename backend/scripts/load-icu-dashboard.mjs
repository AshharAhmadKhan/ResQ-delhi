#!/usr/bin/env node
/**
 * Load a hand-copied Delhi ICU dashboard snapshot into ResQ through the admin API.
 *
 *   node backend/scripts/load-icu-dashboard.mjs <snapshot.json>                 dry run (changes nothing)
 *   node backend/scripts/load-icu-dashboard.mjs <snapshot.json> --apply         write
 *   add --limit N to change at most N hospitals
 *
 * Env: BASE (default http://127.0.0.1:8787), ADMIN_PASSWORD (only for --apply).
 *
 * v2 (16 Nov 2026): ADULT ICU beds only. Neonatal, nursery, paediatric and Covid units are
 * never counted in the ICU figure (a family looking for an adult ICU bed must not be shown
 * newborn or Covid beds as "vacant"). They stay in the checksum and are listed in the note.
 * The as-of time is the OLDEST counted unit update, so freshness is never overstated.
 * Records are saved unverified, source_type official_dashboard.
 *
 * Old records written by v1 (note starts "Sum of N ICU unit") are replaced: the new record is
 * added first, then the old ones are deleted. A hospital with no adult ICU beds loses its old
 * summed record and shows "Not reported". Safe to re-run. Every change is read back.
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

// Units that are not adult ICU beds.
const NOT_ADULT = /neo-?natal|nursery|paediatric|pediatric|covid/i;
const OLD_NOTE = /^Sum of \d+ ICU unit/;   // notes written by v1 of this loader
const NEW_NOTE = 'Adult ICU beds only';
const isOld = (r) => r.resource_type === 'icu_bed' && r.source_type === 'official_dashboard' && typeof r.note === 'string' && OLD_NOTE.test(r.note);

function istToMs(s) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2}) (am|pm)$/i.exec(s);
  if (!m) return NaN;
  const h = (+m[4] % 12) + (m[6].toLowerCase() === 'pm' ? 12 : 0);
  return Date.UTC(+m[3], +m[2] - 1, +m[1], h, +m[5]) - 19800000;
}
const utc = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');
const ist = (ms) => { const i = new Date(ms + 19800000).toISOString(); return `${i.slice(8, 10)}/${i.slice(5, 7)} ${i.slice(11, 16)} IST`; };
const unitText = (us) => us.map((u) => `${u.unit} ${u.vacant}/${u.total}`).join('; ');

// aggregate and validate (the checksum covers ALL rows, adult or not)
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
  const h = hospitals.get(name) ?? { name, adult: [], other: [], total: 0, vacant: 0, oldest: Infinity, newest: -Infinity };
  if (NOT_ADULT.test(unit)) {
    h.other.push({ unit, total, vacant });
  } else {
    h.adult.push({ unit, total, vacant });
    h.total += total; h.vacant += vacant;
    h.oldest = Math.min(h.oldest, ms); h.newest = Math.max(h.newest, ms);
  }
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
const historyOf = async (rec, name) => {
  const hist = await api(`/api/hospitals/${rec.id}/availability/history?resourceType=icu_bed&limit=100`);
  const prior = firstArray(hist.body?.data);
  if (hist.status !== 200 || !prior) { console.error(`Cannot read existing ICU rows for ${name} (status ${hist.status}). Refusing to continue.`); process.exit(1); }
  return prior;
};

const hosp = await api('/api/hospitals?limit=100');
const list = firstArray(hosp.body?.data);
if (hosp.status !== 200 || !list) { console.error('Could not read hospitals, status', hosp.status); process.exit(1); }
const byName = new Map(list.map((h) => [h.name, h]));
const missing = [...hospitals.keys()].filter((n) => !byName.has(n));
if (missing.length) { console.error('Not found in ResQ: ' + missing.join('; ')); process.exit(1); }

const rows = [];
for (const h of [...hospitals.values()].sort((a, b) => a.name.localeCompare(b.name))) {
  const rec = byName.get(h.name);
  const prior = await historyOf(rec, h.name);
  const olds = prior.filter(isOld);
  if (olds.some((r) => !Number.isInteger(r.id))) { console.error(`Old rows of ${h.name} carry no id. Refusing to continue.`); process.exit(1); }
  if (h.total === 0) { rows.push({ h, rec, olds, action: olds.length ? 'REMOVE' : 'SKIP' }); continue; }
  const asOf = utc(h.oldest);
  const exists = prior.some((r) => r.reported_at === asOf && r.source_type === 'official_dashboard' && typeof r.note === 'string' && r.note.startsWith(NEW_NOTE));
  const n = h.adult.length;
  const note = `${NEW_NOTE}: sum of ${n} ICU unit${n > 1 ? 's' : ''} on the Delhi ICU dashboard. Neonatal, nursery, paediatric and Covid ICUs are not counted. As-of time is the oldest counted unit update (newest: ${ist(h.newest)}). Counted units, vacant/total: ${unitText(h.adult)}.`
    + (h.other.length ? ` Not counted: ${unitText(h.other)}.` : '');
  rows.push({ h, rec, olds, asOf, exists, note, action: exists ? 'EXISTS' : 'ADD' });
}

for (const r of rows) {
  const extra = r.olds.length ? `  replaces ${r.olds.length} old` : '';
  const nm = `${r.action.padEnd(6)} ${r.h.name.slice(0, 42).padEnd(42)}`;
  if (r.action === 'SKIP' || r.action === 'REMOVE') console.log(`${nm} no adult ICU beds${extra}`);
  else console.log(`${nm} ${String(r.h.adult.length).padStart(2)} adult units  vacant ${String(r.h.vacant).padStart(3)} of ${String(r.h.total).padStart(3)}  as of ${ist(r.h.oldest)}${extra}`);
}
const cnt = (a) => rows.filter((r) => r.action === a).length;
const oldTotal = rows.reduce((s, r) => s + r.olds.length, 0);
console.log(`\nADD ${cnt('ADD')}  EXISTS ${cnt('EXISTS')}  REMOVE ${cnt('REMOVE')}  SKIP ${cnt('SKIP')}  old v1 rows to delete: ${oldTotal}`);
console.log(`Not loaded (dashboard lists no ICU beds): ${snap.no_icu_beds_listed.length} hospitals.`);
if (!APPLY) { console.log('Dry run only. Nothing was changed.'); process.exit(0); }

const password = process.env.ADMIN_PASSWORD;
if (!password) { console.error('Set ADMIN_PASSWORD first.'); process.exit(1); }
const login = await api('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
const token = login.body?.data?.token;
if (login.status !== 200 || !token) { console.error('Login failed, status', login.status); process.exit(1); }
const auth = { Authorization: `Bearer ${token}` };

const todo = rows.filter((r) => r.action === 'ADD' || r.action === 'REMOVE' || (r.action === 'EXISTS' && r.olds.length));
let done = 0, failed = 0;
const touched = [];
for (const r of todo) {
  if (done >= LIMIT) break;
  let stop = false;
  if (r.action === 'ADD') {
    const res = await api('/api/admin/availability', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...auth },
      body: JSON.stringify({
        hospital_id: r.rec.id, resource_type: 'icu_bed', report_status: 'reported',
        total: r.h.total, occupied: r.h.total - r.h.vacant, vacant: r.h.vacant,
        verification: 'unverified', source_type: 'official_dashboard', source_url: snap.source_url,
        reported_at: r.asOf, note: r.note,
      }),
    });
    if (res.status === 401) { console.error('Token rejected (401). Stopping.'); process.exit(1); }
    if (res.status !== 201 && res.status !== 200) {
      failed++;
      console.error(`FAILED to add ${r.h.name}: ${res.status} ${JSON.stringify(res.body?.error ?? res.body)} (old record kept)`);
      if (failed >= 3) { console.error('3 failures, stopping.'); break; }
      continue;
    }
  }
  for (const o of r.olds) {
    const d = await api(`/api/admin/availability/${o.id}`, { method: 'DELETE', headers: auth });
    if (d.status === 401) { console.error('Token rejected (401). Stopping.'); process.exit(1); }
    if (d.status !== 204 && d.status !== 200) {
      failed++; stop = failed >= 3;
      console.error(`FAILED to delete old record #${o.id} of ${r.h.name}: ${d.status}`);
    }
  }
  done++; touched.push(r);
  if (stop) { console.error('3 failures, stopping.'); break; }
}

// read every touched hospital back from the live API
let mismatch = 0;
for (const r of touched) {
  const now = await historyOf(r.rec, r.h.name);
  const oldLeft = now.filter(isOld).length;
  const newOk = r.action === 'REMOVE' || now.some((x) => x.reported_at === r.asOf && x.source_type === 'official_dashboard'
    && typeof x.note === 'string' && x.note.startsWith(NEW_NOTE) && x.total === r.h.total && x.vacant === r.h.vacant);
  if (oldLeft || !newOk) { mismatch++; console.error(`READ-BACK MISMATCH ${r.h.name}: old rows left ${oldLeft}, new row ${newOk ? 'ok' : 'missing or different'}`); }
}
console.log(`\nDone. Hospitals changed ${done}, failed steps ${failed}, read-back mismatches ${mismatch}.`);
process.exit(failed || mismatch ? 1 : 0);
