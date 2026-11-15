import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { apiGet, ApiError } from '../lib/api'
import { formatIST } from '../lib/time'
import { SOURCE_LABELS, isHttpUrl } from '../lib/sources'
import { ErrorBox, Loading } from '../components/Status'

const BASE = ((import.meta.env.VITE_API_URL as string | undefined) ?? 'http://127.0.0.1:8787').replace(/\/$/, '')

type ApiBody = { data?: unknown; error?: { message?: string; details?: unknown } } | null
type Result = { status: number; body: ApiBody }

async function adminFetch(path: string, method: string, token: string | null, json?: unknown): Promise<Result> {
  const headers: Record<string, string> = {}
  if (json !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`
  let res: Response
  try {
    res = await fetch(BASE + path, { method, headers, body: json !== undefined ? JSON.stringify(json) : undefined })
  } catch {
    return { status: 0, body: null }
  }
  const text = await res.text()
  let body: ApiBody = null
  try {
    body = text ? (JSON.parse(text) as ApiBody) : null
  } catch {
    body = null
  }
  return { status: res.status, body }
}

function describe(r: Result): string {
  if (r.status === 0) return 'Cannot reach the server. Check your connection and try again.'
  let msg = r.body?.error?.message ?? `Request failed (status ${r.status}).`
  const d = r.body?.error?.details
  if (Array.isArray(d) && d.length > 0) {
    const parts = d.map((x) => {
      const o = x as { path?: unknown; message?: unknown }
      const p = Array.isArray(o.path) ? o.path.join('.') : ''
      return `${p ? p + ': ' : ''}${String(o.message ?? '')}`
    })
    msg += ' ' + parts.join('; ')
  }
  return msg
}

type Hospital = { id: number; name: string }
type Row = {
  id: number
  resource_type: string
  report_status: 'reported' | 'unreported'
  total: number | null
  occupied: number | null
  vacant: number | null
  verification: 'unverified' | 'verified'
  source_type: string
  source_url: string | null
  reported_at: string
  note: string | null
}

const RESOURCE_LABELS: Record<string, string> = { general_bed: 'General beds', icu_bed: 'ICU beds', ventilator: 'Ventilators' }
const SOURCE_CHOICES = ['official_dashboard', 'hospital_report', 'hospital_website', 'phone_confirmation']
const card = 'rounded-xl border border-line bg-white p-4 flex flex-col gap-3'
const field = 'min-h-11 rounded-lg border border-line bg-white px-3 font-normal'
const btn = 'min-h-11 rounded-lg bg-burgundy px-4 text-cream font-semibold disabled:opacity-50'
const btnLight = 'min-h-11 rounded-lg border border-burgundy px-3 text-burgundy font-semibold disabled:opacity-50'

function nowIstInput(): string {
  return new Date(Date.now() + 19800000).toISOString().slice(0, 16)
}

// 'YYYY-MM-DDTHH:mm' typed as India time -> UTC ISO string without milliseconds
function istInputToUtc(v: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(v)
  if (!m) return null
  const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - 19800000
  if (Number.isNaN(ms)) return null
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z')
}

function toInt(s: string): number | null | 'bad' {
  const t = s.trim()
  if (t === '') return null
  return /^\d+$/.test(t) ? Number(t) : 'bad'
}

function LoginForm({ onToken }: { onToken: (t: string) => void }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const r = await adminFetch('/api/admin/login', 'POST', null, { password })
    setBusy(false)
    const token = (r.body?.data as { token?: string } | undefined)?.token
    if (r.status === 200 && token) {
      setPassword('')
      onToken(token)
    } else if (r.status === 401) {
      setError('Wrong password.')
    } else {
      setError(describe(r))
    }
  }

  return (
    <form onSubmit={submit} className={card + ' max-w-md'}>
      <h1 className="font-serif text-2xl font-bold">Admin sign-in</h1>
      <label className="flex flex-col gap-1 text-sm font-semibold">
        Password
        <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} className={field} required />
      </label>
      {error && <p role="alert" className="text-burgundy font-semibold">{error}</p>}
      <button type="submit" disabled={busy || password === ''} className={btn}>{busy ? 'Signing in…' : 'Sign in'}</button>
    </form>
  )
}

function EntryPanel({ token, onUnauthorized }: { token: string; onUnauthorized: () => void }) {
  const [hospitals, setHospitals] = useState<Hospital[] | null>(null)
  const [hospitalsError, setHospitalsError] = useState<string | null>(null)
  const [hospitalId, setHospitalId] = useState('')
  const [resource, setResource] = useState('icu_bed')
  const [status, setStatus] = useState<'reported' | 'unreported'>('reported')
  const [total, setTotal] = useState('')
  const [occupied, setOccupied] = useState('')
  const [vacant, setVacant] = useState('')
  const [sourceType, setSourceType] = useState('official_dashboard')
  const [sourceUrl, setSourceUrl] = useState('')
  const [reportedAt, setReportedAt] = useState(nowIstInput())
  const [note, setNote] = useState('')
  const [verified, setVerified] = useState(false)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [rows, setRows] = useState<Row[]>([])
  const [historyError, setHistoryError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)
  const [rowError, setRowError] = useState<string | null>(null)

  useEffect(() => {
    const ctrl = new AbortController()
    apiGet<Hospital[]>('/api/hospitals?limit=100', ctrl.signal)
      .then((r) => setHospitals(Array.isArray(r.data) ? r.data : []))
      .catch((e) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setHospitalsError(e instanceof ApiError ? e.message : 'Could not load hospitals.')
      })
    return () => ctrl.abort()
  }, [])

  useEffect(() => {
    if (!hospitalId) return
    const ctrl = new AbortController()
    apiGet<Row[]>(`/api/hospitals/${encodeURIComponent(hospitalId)}/availability/history?limit=50`, ctrl.signal)
      .then((r) => {
        setHistoryError(null)
        setRows(Array.isArray(r.data) ? r.data : [])
      })
      .catch((e) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setHistoryError(e instanceof ApiError ? e.message : 'Could not load recent entries.')
      })
    return () => ctrl.abort()
  }, [hospitalId, reload])

  const guard = useCallback(
    (r: Result): boolean => {
      if (r.status === 401) {
        onUnauthorized()
        return true
      }
      return false
    },
    [onUnauthorized],
  )

  async function submit(e: FormEvent) {
    e.preventDefault()
    setFormError(null)
    setSaved(null)
    if (!hospitalId) return setFormError('Choose a hospital.')

    let t: number | null = null
    let o: number | null = null
    let v: number | null = null
    if (status === 'reported') {
      const pt = toInt(total)
      const po = toInt(occupied)
      const pv = toInt(vacant)
      if (pt === 'bad' || po === 'bad' || pv === 'bad') return setFormError('Enter whole numbers (0 or more).')
      t = pt
      o = po
      v = pv
      const given = [t, o, v].filter((x) => x !== null).length
      if (given < 2) return setFormError('For reported status, at least two of total/occupied/vacant must be provided')
      if (t !== null && o !== null && o > t) return setFormError('Invalid values: occupied cannot exceed total')
      if (t !== null && v !== null && v > t) return setFormError('Invalid values: vacant cannot exceed total')
      if (t !== null && o !== null && v !== null && v !== t - o) return setFormError('Inconsistent values: vacant must equal total - occupied')
    }

    const utc = istInputToUtc(reportedAt)
    if (!utc) return setFormError('Enter the as-of time shown by the source.')
    if (new Date(utc).getTime() > Date.now()) return setFormError('The as-of time cannot be in the future.')

    const url = sourceUrl.trim()
    if (url && !isHttpUrl(url)) return setFormError('The source link must start with http:// or https://')
    if (sourceType !== 'phone_confirmation' && !url) return setFormError('Add the source link. Only a phone confirmation can go without one.')

    const body: Record<string, unknown> = {
      hospital_id: Number(hospitalId),
      resource_type: resource,
      report_status: status,
      verification: verified ? 'verified' : 'unverified',
      source_type: sourceType,
      source_url: url || null,
      reported_at: utc,
      note: note.trim() || null,
    }
    if (status === 'reported') {
      body.total = t
      body.occupied = o
      body.vacant = v
    }

    setBusy(true)
    const r = await adminFetch('/api/admin/availability', 'POST', token, body)
    setBusy(false)
    if (guard(r)) return
    if (r.status === 201 || r.status === 200) {
      const id = (r.body?.data as { id?: number } | undefined)?.id
      setSaved(`Saved${id ? ` as record #${id}` : ''}.`)
      setTotal('')
      setOccupied('')
      setVacant('')
      setNote('')
      setVerified(false)
      setReportedAt(nowIstInput())
      setReload((n) => n + 1)
    } else {
      setFormError(describe(r))
    }
  }

  async function markVerified(id: number) {
    setRowError(null)
    const r = await adminFetch(`/api/admin/availability/${id}`, 'PATCH', token, { verification: 'verified' })
    if (guard(r)) return
    if (r.status === 200) setReload((n) => n + 1)
    else setRowError(describe(r))
  }

  async function remove(id: number) {
    if (!window.confirm(`Delete record #${id}? This cannot be undone.`)) return
    setRowError(null)
    const r = await adminFetch(`/api/admin/availability/${id}`, 'DELETE', token)
    if (guard(r)) return
    if (r.status === 204 || r.status === 200) setReload((n) => n + 1)
    else setRowError(describe(r))
  }

  if (hospitalsError) return <ErrorBox message={hospitalsError} />
  if (!hospitals) return <Loading text="Loading hospitals..." />

  const unreported = status === 'unreported'
  const sorted = [...rows].sort((a, b) => b.reported_at.localeCompare(a.reported_at) || b.id - a.id)

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={submit} className={card}>
        <h2 className="font-serif text-xl font-bold">Enter availability</h2>
        <p className="text-sm text-coffee">
          Copy what the source shows. Never estimate. If a source does not show a resource, save it as not reported or leave it out.
          The as-of time is the time the source states, in India time.
        </p>

        <label className="flex flex-col gap-1 text-sm font-semibold">
          Hospital
          <select value={hospitalId} onChange={(e) => { setHospitalId(e.target.value); setSaved(null); setRows([]); setHistoryError(null); setRowError(null) }} className={field} required>
            <option value="">Choose a hospital</option>
            {hospitals.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Resource
            <select value={resource} onChange={(e) => setResource(e.target.value)} className={field}>
              {Object.entries(RESOURCE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Status
            <select value={status} onChange={(e) => setStatus(e.target.value as 'reported' | 'unreported')} className={field}>
              <option value="reported">Reported by the source</option>
              <option value="unreported">Not reported by the source</option>
            </select>
          </label>
        </div>

        <fieldset disabled={unreported} className="grid gap-3 sm:grid-cols-3 disabled:opacity-50">
          <legend className="text-sm font-semibold mb-1">Numbers (fill any two; the third is calculated)</legend>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Total
            <input inputMode="numeric" value={total} onChange={(e) => setTotal(e.target.value)} className={field} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Occupied
            <input inputMode="numeric" value={occupied} onChange={(e) => setOccupied(e.target.value)} className={field} />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Vacant
            <input inputMode="numeric" value={vacant} onChange={(e) => setVacant(e.target.value)} className={field} />
          </label>
        </fieldset>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm font-semibold">
            As-of time shown by the source (IST)
            <input type="datetime-local" value={reportedAt} onChange={(e) => setReportedAt(e.target.value)} className={field} required />
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold">
            Source type
            <select value={sourceType} onChange={(e) => setSourceType(e.target.value)} className={field}>
              {SOURCE_CHOICES.map((s) => <option key={s} value={s}>{SOURCE_LABELS[s] ?? s}</option>)}
            </select>
          </label>
        </div>

        <label className="flex flex-col gap-1 text-sm font-semibold">
          Source link
          <input type="url" inputMode="url" placeholder="https://" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} className={field} />
        </label>

        <label className="flex flex-col gap-1 text-sm font-semibold">
          Note (optional)
          <input value={note} onChange={(e) => setNote(e.target.value)} className={field} />
        </label>

        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} className="mt-1 size-5" />
          <span>I checked these numbers against the source, or by phone. This marks the record verified.</span>
        </label>

        {formError && <p role="alert" className="text-burgundy font-semibold">{formError}</p>}
        {saved && <p role="status" className="font-semibold text-coffee-dark">{saved}</p>}
        <button type="submit" disabled={busy} className={btn + ' w-fit'}>{busy ? 'Saving…' : 'Save entry'}</button>
      </form>

      <section aria-labelledby="recent-h" className={card}>
        <h2 id="recent-h" className="font-serif text-xl font-bold">Recent entries</h2>
        {!hospitalId ? (
          <p className="text-coffee">Choose a hospital to see its latest entries.</p>
        ) : historyError ? (
          <p role="alert" className="text-burgundy font-semibold">{historyError}</p>
        ) : sorted.length === 0 ? (
          <p className="text-coffee">No entries for this hospital yet.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {sorted.map((r) => (
              <li key={r.id} className="rounded-lg border border-line p-3 flex flex-col gap-1">
                <div className="font-semibold">
                  {RESOURCE_LABELS[r.resource_type] ?? r.resource_type}:{' '}
                  {r.report_status === 'unreported' ? 'Not reported' : `${r.vacant} vacant of ${r.total} (${r.occupied} occupied)`}
                </div>
                <div className="text-sm text-coffee">
                  As of {formatIST(r.reported_at)}. {SOURCE_LABELS[r.source_type] ?? r.source_type}.{' '}
                  {r.verification === 'verified' ? 'Verified.' : 'Not verified.'}
                  {isHttpUrl(r.source_url) && <> <a className="underline text-burgundy" href={r.source_url} target="_blank" rel="noopener noreferrer">Source</a></>}
                </div>
                {r.note && <div className="text-sm text-coffee">{r.note}</div>}
                <div className="flex gap-2 pt-1">
                  {r.verification !== 'verified' && (
                    <button type="button" onClick={() => markVerified(r.id)} className={btnLight}>Mark verified</button>
                  )}
                  <button type="button" onClick={() => remove(r.id)} className={btnLight}>Delete record #{r.id}</button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {rowError && <p role="alert" className="text-burgundy font-semibold">{rowError}</p>}
      </section>
    </div>
  )
}

export default function Admin() {
  useEffect(() => {
    const m = document.createElement('meta')
    m.name = 'robots'
    m.content = 'noindex'
    document.head.appendChild(m)
    return () => { m.remove() }
  }, [])
  const [token, setToken] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const unauthorized = useCallback(() => {
    setToken(null)
    setNotice('Your session ended. Sign in again.')
  }, [])

  if (!token) {
    return (
      <div className="flex flex-col gap-4">
        {notice && <p role="status" className="text-coffee">{notice}</p>}
        <LoginForm onToken={(t) => { setNotice(null); setToken(t) }} />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-serif text-2xl font-bold">Admin</h1>
        <button type="button" onClick={() => { setToken(null); setNotice('Signed out.') }} className={btnLight}>Sign out</button>
      </div>
      <EntryPanel token={token} onUnauthorized={unauthorized} />
    </div>
  )
}
