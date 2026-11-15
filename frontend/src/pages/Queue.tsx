import { useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { apiGet, ApiError } from '../lib/api'
import type { HospitalListItem } from '../lib/types'
import type { Department, QueueSummary, TokenLookup, TokenStatus } from '../lib/queueTypes'
import { formatIST } from '../lib/time'
import { ErrorBox, Loading } from '../components/Status'

const field = 'min-h-11 rounded-lg border border-coffee bg-white px-3 text-base'
const card = 'rounded-xl border border-line bg-white p-4 flex flex-col gap-3'
const pill = 'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-bold whitespace-nowrap'

const STATUS: Record<TokenStatus, { text: string; cls: string }> = {
  waiting: { text: 'Waiting', cls: 'text-[#6B4400] bg-[#FBEBC8] border-[#6B4400]' },
  serving: { text: 'Being served now', cls: 'text-[#1E5A36] bg-[#E2F1E7] border-[#1E5A36]' },
  completed: { text: 'Completed', cls: 'text-coffee-dark bg-[#EFE7DE] border-coffee' },
  cancelled: { text: 'Cancelled', cls: 'text-coffee-dark bg-[#EFE7DE] border-coffee border-dashed' },
  no_show: { text: 'No show', cls: 'text-coffee-dark bg-[#EFE7DE] border-coffee border-dashed' },
}

const posInt = (s: string | null) => { const n = Number(s); return Number.isInteger(n) && n > 0 ? n : null }
const minutes = (m: number) => (m === 0 ? 'No wait' : `About ${m} minutes`)
const niceDate = (d: string) => { const x = new Date(d + 'T00:00:00'); return Number.isNaN(x.getTime()) ? d : x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) }

const tokenText = (t: TokenLookup) =>
  t.status === 'completed' ? 'This token has been completed.'
  : t.status === 'cancelled' ? 'This token was cancelled.'
  : t.status === 'no_show' ? 'This token was marked as no show.'
  : t.message ?? (t.estimatedWaitMinutes !== null ? 'Estimated wait: ' + minutes(t.estimatedWaitMinutes).toLowerCase() : 'No estimate available.')

function SimulatedBanner() {
  return (
    <div role="note" className="rounded-xl border-2 border-burgundy bg-[#F6E6E9] p-4">
      <p className="font-bold text-burgundy">Prototype / simulated queue – not connected to any hospital</p>
      <p className="text-sm mt-1">Everything on this page is for demonstration. It does not reflect any real hospital queue, and estimates are not guaranteed times.</p>
    </div>
  )
}

export default function Queue() {
  const [params, setParams] = useSearchParams()
  const hid = posInt(params.get('hospital'))
  const did = posInt(params.get('department'))

  const [hospitals, setHospitals] = useState<HospitalListItem[] | null>(null)
  const [depts, setDepts] = useState<Department[] | null>(null)
  const [listError, setListError] = useState<string | null>(null)

  const [summary, setSummary] = useState<QueueSummary | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)

  const [tokenInput, setTokenInput] = useState('')
  const [token, setToken] = useState<TokenLookup | null>(null)
  const [tokenLoading, setTokenLoading] = useState(false)
  const [tokenError, setTokenError] = useState<string | null>(null)

  useEffect(() => {
    const ctrl = new AbortController()
    Promise.all([
      apiGet<HospitalListItem[]>('/api/hospitals?limit=100', ctrl.signal),
      apiGet<Department[]>('/api/departments', ctrl.signal),
    ])
      .then(([h, d]) => { setHospitals(h.data); setDepts(d.data) })
      .catch((e) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setListError(e instanceof ApiError ? e.message : 'Could not load hospitals and departments.')
      })
    return () => ctrl.abort()
  }, [])

  useEffect(() => {
    setToken(null); setTokenError(null)
    if (!hid || !did) { setSummary(null); setError(null); return }
    const ctrl = new AbortController()
    setLoading(true); setError(null)
    apiGet<QueueSummary>(`/api/queue/${hid}/${did}`, ctrl.signal)
      .then((r) => { setSummary(r.data); setLoading(false) })
      .catch((e) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setSummary(null)
        setError(e instanceof ApiError ? e.message : 'Something went wrong.')
        setLoading(false)
      })
    return () => ctrl.abort()
  }, [hid, did, retry])

  function pick(key: 'hospital' | 'department', v: string) {
    setParams((prev) => { const n = new URLSearchParams(prev); if (v) n.set(key, v); else n.delete(key); return n })
  }

  async function lookup(e: FormEvent) {
    e.preventDefault()
    const n = Number(tokenInput.trim())
    if (!Number.isInteger(n) || n < 1) { setToken(null); setTokenError('Enter your token number, for example 15.'); return }
    setTokenLoading(true); setTokenError(null)
    try {
      const r = await apiGet<TokenLookup>(`/api/queue/${hid}/${did}/tokens/${n}`)
      setToken(r.data)
    } catch (err) {
      setToken(null)
      setTokenError(err instanceof ApiError && err.status === 404 ? `Token ${n} was not found in today's queue for this department.` : err instanceof ApiError ? err.message : 'Something went wrong.')
    }
    setTokenLoading(false)
  }

  const s = summary
  const estimate = !s ? null : !s.config ? 'Not available: this queue has not been set up yet.' : s.config.activeDoctors === 0 ? 'No doctors currently active.' : s.estimatedWaitForNewTokenMinutes === null ? 'Not available.' : minutes(s.estimatedWaitForNewTokenMinutes)

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-serif text-2xl sm:text-3xl font-bold">OPD queue (prototype)</h1>
      <SimulatedBanner />

      <section aria-label="Choose queue" className={card + ' md:flex-row md:items-end'}>
        {listError && <ErrorBox message={listError} />}
        {!hospitals && !listError && <Loading text="Loading..." />}
        {hospitals && depts && (
          <>
            <div className="flex flex-col gap-1 md:flex-1">
              <label htmlFor="q-hospital" className="text-sm font-semibold">Hospital</label>
              <select id="q-hospital" className={field} value={hid ?? ''} onChange={(e) => pick('hospital', e.target.value)}>
                <option value="">Choose a hospital</option>
                {hospitals.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1 md:flex-1">
              <label htmlFor="q-dept" className="text-sm font-semibold">Department</label>
              <select id="q-dept" className={field} value={did ?? ''} onChange={(e) => pick('department', e.target.value)}>
                <option value="">Choose a department</option>
                {depts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
          </>
        )}
      </section>

      {!(hid && did) && !listError && <p className="rounded-xl border border-line bg-white p-4 text-coffee">Choose a hospital and a department to see its simulated queue.</p>}
      {error && <ErrorBox message={error} onRetry={() => setRetry((n) => n + 1)} />}
      {loading && !s && <Loading text="Loading queue..." />}

      {s && !error && (
        <>
          <section aria-labelledby="qs-h" className={card + (loading ? ' opacity-60' : '')}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 id="qs-h" className="font-serif text-xl font-bold">{s.hospitalName}: {s.departmentName}</h2>
              {s.simulated && <span className={`${pill} text-burgundy bg-[#F6E6E9] border-burgundy`}>Simulated</span>}
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg bg-sand p-3">
                <p className="text-xs text-coffee">Waiting now</p>
                <p className="text-3xl font-bold">{s.waitingCount}</p>
              </div>
              <div className="rounded-lg bg-sand p-3">
                <p className="text-xs text-coffee">Currently serving</p>
                {s.currentlyServing.length === 0 ? <p className="font-semibold">No one yet</p> : (
                  <p className="flex flex-wrap gap-1.5 mt-1">{s.currentlyServing.map((t) => <span key={t} className="rounded-md bg-burgundy text-cream font-bold px-2 py-0.5">Token {t}</span>)}</p>
                )}
              </div>
              <div className="rounded-lg bg-sand p-3">
                <p className="text-xs text-coffee">Estimated wait for a new token</p>
                <p className="font-bold text-lg">{estimate}</p>
                <p className="text-xs text-coffee">An estimate, not a guaranteed time.</p>
              </div>
            </div>
            <dl className="border-t border-line pt-3 grid grid-cols-[9rem_1fr] gap-x-3 gap-y-1.5 text-sm">
              <dt className="text-coffee">Queue date</dt><dd className="font-semibold">{niceDate(s.queueDate)}</dd>
              <dt className="text-coffee">Doctors active</dt><dd className="font-semibold">{s.config ? s.config.activeDoctors : 'Not set'}</dd>
              <dt className="text-coffee">Avg consultation</dt><dd className="font-semibold">{s.config ? `${s.config.avgConsultMinutes} minutes` : 'Not set'}</dd>
              <dt className="text-coffee">Last updated</dt><dd className="font-semibold">{s.queueLastUpdated ? formatIST(s.queueLastUpdated) : 'No activity yet today'}</dd>
            </dl>
            <button onClick={() => setRetry((n) => n + 1)} className="min-h-11 w-fit rounded-lg border border-burgundy px-4 font-semibold text-burgundy">Refresh</button>
          </section>

          <section aria-labelledby="tk-h" className={card}>
            <h2 id="tk-h" className="font-serif text-xl font-bold">Check a token</h2>
            <form onSubmit={lookup} className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="flex flex-col gap-1">
                <label htmlFor="token" className="text-sm font-semibold">Token number</label>
                <input id="token" inputMode="numeric" value={tokenInput} onChange={(e) => setTokenInput(e.target.value)} placeholder="e.g. 15" className={field + ' w-full sm:w-40'} />
              </div>
              <button type="submit" disabled={tokenLoading} className="min-h-11 rounded-lg bg-burgundy px-5 font-semibold text-cream disabled:opacity-60">{tokenLoading ? 'Checking...' : 'Check token'}</button>
            </form>
            <div aria-live="polite">
              {tokenError && <p className="text-burgundy font-semibold">{tokenError}</p>}
              {token && (
                <div className="rounded-lg bg-sand p-3 flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-serif text-lg font-bold">Token {token.tokenNumber}</span>
                    <span className={`${pill} ${STATUS[token.status]?.cls ?? ''}`}>{STATUS[token.status]?.text ?? token.status}</span>
                    {token.simulated && <span className={`${pill} text-burgundy bg-[#F6E6E9] border-burgundy`}>Simulated</span>}
                  </div>
                  {token.patientsAhead !== null && token.status === 'waiting' && <p><span className="text-2xl font-bold">{token.patientsAhead}</span> <span className="font-semibold">waiting ahead of you</span></p>}
                  <p className="font-semibold">{tokenText(token)}</p>
                  <p className="text-xs text-coffee">Last updated {formatIST(token.updatedAt)}. Estimates are not guaranteed times.</p>
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  )
}
