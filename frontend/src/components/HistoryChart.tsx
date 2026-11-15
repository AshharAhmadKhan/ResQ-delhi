import { useEffect, useMemo, useState } from 'react'
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { apiGet, ApiError } from '../lib/api'
import type { ResourceType } from '../lib/detailTypes'
import type { Freshness } from '../lib/types'
import { formatIST } from '../lib/time'
import { SOURCE_LABELS } from '../lib/sources'
import { ErrorBox, Loading } from './Status'
import { FreshnessBadge } from './Badges'

type Rec = {
  id: number
  resource_type: ResourceType
  report_status: 'reported' | 'unreported'
  total: number | null
  occupied: number | null
  vacant: number | null
  verification: string
  source_type: string
  reported_at: string
  freshness: Freshness | null
}

const TABS: { key: ResourceType; label: string }[] = [
  { key: 'general_bed', label: 'General beds' },
  { key: 'icu_bed', label: 'ICU beds' },
  { key: 'ventilator', label: 'Ventilators' },
]

const axisTime = (ms: number) =>
  new Date(ms).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })

export default function HistoryChart({ hospitalId, initialType = 'general_bed' }: { hospitalId: number; initialType?: ResourceType }) {
  const [rt, setRt] = useState<ResourceType>(initialType)
  const [recs, setRecs] = useState<Rec[] | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const ctrl = new AbortController()
    setLoading(true)
    setError(null)
    apiGet<Rec[]>(`/api/hospitals/${hospitalId}/availability/history?resourceType=${rt}&limit=100`, ctrl.signal)
      .then((r) => { setRecs(r.data); setLoading(false) })
      .catch((e) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setError(e instanceof ApiError ? e.message : 'Something went wrong.')
        setLoading(false)
      })
    return () => ctrl.abort()
  }, [hospitalId, rt, retry])

  const sorted = useMemo(() => [...(recs ?? [])].sort((a, b) => Date.parse(a.reported_at) - Date.parse(b.reported_at)), [recs])
  const chartData = useMemo(
    () => sorted.filter((r) => r.report_status === 'reported').map((r) => ({ ts: Date.parse(r.reported_at), vacant: r.vacant, total: r.total })),
    [sorted],
  )
  const tabLabel = TABS.find((t) => t.key === rt)!.label

  return (
    <section aria-labelledby="hist-h" className="rounded-xl border border-line bg-white p-4 flex flex-col gap-3">
      <h2 id="hist-h" className="font-serif text-xl font-bold">Availability history</h2>
      <div role="group" aria-label="Choose resource" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            aria-pressed={rt === t.key}
            onClick={() => setRt(t.key)}
            className={'min-h-11 rounded-full border px-4 text-sm font-semibold ' + (rt === t.key ? 'bg-burgundy text-cream border-burgundy' : 'bg-white text-coffee-dark border-coffee')}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <ErrorBox message={error} onRetry={() => setRetry((n) => n + 1)} />}
      {loading && !recs && <Loading text="Loading history..." />}

      {recs && !error && (
        <div className={loading ? 'opacity-60' : ''}>
          {recs.length === 0 ? (
            <p className="text-coffee">No history has been recorded for {tabLabel.toLowerCase()} yet.</p>
          ) : (
            <>
              {chartData.length === 1 && <p className="text-sm text-coffee mb-2">Only one report so far, so there is no trend yet.</p>}
              {chartData.length === 0 ? (
                <p className="text-coffee">All records for this resource are marked not reported, so there is nothing to plot.</p>
              ) : (
                <div role="img" aria-label={`Line chart of vacant and total ${tabLabel.toLowerCase()} over time. A data table follows.`} className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 8, right: 12, bottom: 8, left: 0 }}>
                      <CartesianGrid stroke="#E4D8CC" strokeDasharray="3 3" />
                      <XAxis dataKey="ts" type="number" scale="time" domain={['dataMin', 'dataMax']} tickFormatter={axisTime} tick={{ fontSize: 11, fill: '#6F4E37' }} />
                      <YAxis allowDecimals={false} domain={[0, 'auto']} width={36} tick={{ fontSize: 11, fill: '#6F4E37' }} />
                      <Tooltip labelFormatter={(v) => `${axisTime(Number(v))} IST`} />
                      <Legend />
                      <Line type="monotone" dataKey="vacant" name="Vacant" stroke="#6B1E2E" strokeWidth={2} dot={{ r: 4 }} />
                      <Line type="monotone" dataKey="total" name="Total" stroke="#6F4E37" strokeWidth={2} strokeDasharray="5 4" dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
              <details className="mt-3">
                <summary className="min-h-11 inline-flex items-center cursor-pointer font-semibold text-burgundy underline">Show data table</summary>
                <div className="overflow-x-auto mt-2">
                  <table className="w-full min-w-[32rem] text-left text-sm border-collapse">
                    <thead>
                      <tr className="text-coffee">
                        <th scope="col" className="py-2 pr-3">As of (IST)</th>
                        <th scope="col" className="py-2 pr-3">Vacant</th>
                        <th scope="col" className="py-2 pr-3">Total</th>
                        <th scope="col" className="py-2 pr-3">Freshness</th>
                        <th scope="col" className="py-2">Source</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...sorted].reverse().map((r) => (
                        <tr key={r.id} className="border-t border-line">
                          <td className="py-2 pr-3 font-semibold">{formatIST(r.reported_at)}</td>
                          <td className="py-2 pr-3">{r.report_status === 'reported' ? r.vacant : 'Not reported'}</td>
                          <td className="py-2 pr-3">{r.report_status === 'reported' ? r.total : '-'}</td>
                          <td className="py-2 pr-3"><FreshnessBadge freshness={r.freshness} /></td>
                          <td className="py-2">{SOURCE_LABELS[r.source_type] ?? r.source_type}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            </>
          )}
        </div>
      )}
    </section>
  )
}
