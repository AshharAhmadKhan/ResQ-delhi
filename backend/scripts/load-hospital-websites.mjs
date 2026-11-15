#!/usr/bin/env node
/**
 * Load official hospital websites into ResQ through the admin API.
 *
 *   node backend/scripts/load-hospital-websites.mjs            dry run (changes nothing)
 *   node backend/scripts/load-hospital-websites.mjs --check    also test that each URL opens
 *   node backend/scripts/load-hospital-websites.mjs --apply    write via PUT /api/admin/hospitals/:id
 *   add --force to overwrite a website that is already set to something different
 *
 * Env: BASE (default http://127.0.0.1:8787), ADMIN_PASSWORD (only for --apply).
 * Data: backend/data/hospital-websites.json (name, website, info_source_url, info_verified_on).
 */
import { readFileSync } from 'node:fs';

const BASE = (process.env.BASE || 'http://127.0.0.1:8787').replace(/\/$/, '');
const flags = new Set(process.argv.slice(2));
const APPLY = flags.has('--apply');
const CHECK = flags.has('--check');
const FORCE = flags.has('--force');

const entries = JSON.parse(
  readFileSync(new URL('../data/hospital-websites.json', import.meta.url), 'utf8')
);

async function api(path, opts = {}) {
  let res;
  try {
    res = await fetch(BASE + path, opts);
  } catch {
    console.error(`Cannot reach ${BASE}. Start the backend first (bash dev.sh start).`);
    process.exit(1);
  }
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { /* non-JSON body */ }
  return { status: res.status, body };
}

async function probe(url) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(url, {
      redirect: 'follow',
      signal: ctl.signal,
      headers: { 'User-Agent': 'ResQ-Delhi-check/0.1' },
    });
    return String(r.status);
  } catch (e) {
    return e.name === 'AbortError' ? 'timeout' : 'error';
  } finally {
    clearTimeout(timer);
  }
}

const list = await api('/api/hospitals?limit=100');
if (list.status !== 200) {
  console.error('Could not read hospital list, status', list.status);
  process.exit(1);
}
if ((list.body.meta?.total ?? 0) > 100) console.warn('More than 100 hospitals: only the first 100 were read.');
const byName = new Map(list.body.data.map((h) => [h.name, h]));

const plan = entries.map((e) => {
  const h = byName.get(e.name);
  let action;
  if (!h) action = 'NOT FOUND';
  else if (h.website === e.website) action = 'SAME';
  else if (h.website && !FORCE) action = 'CONFLICT';
  else action = 'SET';
  return { e, h, action };
});

if (CHECK) {
  console.log('Checking that each URL opens from this machine (12 s timeout)...');
  for (let i = 0; i < plan.length; i += 5) {
    await Promise.all(plan.slice(i, i + 5).map(async (p) => { p.reach = await probe(p.e.website); }));
  }
}

for (const { e, h, action, reach } of plan) {
  const extra = action === 'CONFLICT' ? `  (existing: ${h.website})` : '';
  console.log(`${action.padEnd(9)} #${String(h?.id ?? '-').padEnd(3)} ${e.name}  ->  ${e.website}${reach ? `  [${reach}]` : ''}${extra}`);
}
const count = (a) => plan.filter((p) => p.action === a).length;
console.log(`\nSET ${count('SET')}  SAME ${count('SAME')}  CONFLICT ${count('CONFLICT')}  NOT FOUND ${count('NOT FOUND')}`);

if (!APPLY) {
  console.log('Dry run only. Nothing was changed. Re-run with --apply to write.');
  process.exit(0);
}

const password = process.env.ADMIN_PASSWORD;
if (!password) {
  console.error('Set ADMIN_PASSWORD in your terminal first (do not paste it into chat).');
  process.exit(1);
}
const login = await api('/api/admin/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ password }),
});
const token = login.body?.data?.token;
if (login.status !== 200 || !token) {
  console.error('Login failed, status', login.status);
  process.exit(1);
}

let ok = 0, failed = 0;
for (const { e, h, action } of plan) {
  if (action !== 'SET') continue;
  const r = await api(`/api/admin/hospitals/${h.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      website: e.website,
      info_source_url: e.info_source_url,
      info_verified_on: e.info_verified_on,
    }),
  });
  if (r.status === 401) { console.error('Token rejected (401). Stopping.'); process.exit(1); }
  if (r.status === 200) { ok++; console.log(`updated #${h.id} ${e.name}`); }
  else { failed++; console.error(`FAILED #${h.id} ${e.name}: ${r.status} ${JSON.stringify(r.body?.error ?? r.body)}`); }
}
console.log(`\nDone. Updated ${ok}, failed ${failed}.`);
process.exit(failed ? 1 : 0);
