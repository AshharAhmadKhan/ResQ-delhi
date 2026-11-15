import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { apiGet, ApiError } from '../lib/api'
import type { HospitalListItem } from '../lib/types'
import { CATEGORY_LABELS, FRESHNESS_LABELS, SPECIALTY_LABELS } from '../lib/labels'
import HospitalCard from '../components/HospitalCard'
import { ErrorBox, Loading } from '../components/Status'

const LIMIT = 12
const field = 'min-h-11 rounded-lg border border-coffee bg-white px-3 text-base'

export default function Hospitals() {
  const [params, setParams] = useSearchParams()
  const search = params.get('search') ?? ''
  const category = params.get('category') ?? ''
  const specialty = params.get('specialty') ?? ''
  const freshness = params.get('freshness') ?? ''
  const hasIcu = params.get('hasIcu') === 'true'
  const offset = Math.max(0, Number(params.get('offset')) || 0)

  const [q, setQ] = useState(search)
  const [items, setItems] = useState<HospitalListItem[] | null>(null)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)

  function update(patch: Record<string, string | null>) {
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v)
        else next.delete(k)
      }
      if (!('offset' in patch)) next.delete('offset')
      return next
    })
  }

  useEffect(() => {
    if (q.trim() === search) return
    const t = setTimeout(() => update({ search: q.trim() || null }), 300)
    return () => clearTimeout(t)
  }, [q, search])

  useEffect(() => {
    const ctrl = new AbortController()
    setLoading(true)
    setError(null)
    const qs = new URLSearchParams({ limit: String(LIMIT), offset: String(offset) })
    if (search) qs.set('search', search)
    if (category) qs.set('category', category)
    if (specialty) qs.set('specialty', specialty)
    if (freshness) qs.set('freshness', freshness)
    if (hasIcu) qs.set('hasIcu', 'true')
    apiGet<HospitalListItem[]>(`/api/hospitals?${qs}`, ctrl.signal)
      .then((r) => {
        setItems(r.data)
        setTotal(r.meta?.total ?? r.data.length)
        setLoading(false)
      })
      .catch((e) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setError(e instanceof ApiError ? e.message : 'Something went wrong.')
        setLoading(false)
      })
    return () => ctrl.abort()
  }, [search, category, specialty, freshness, hasIcu, offset, retry])

  const anyFilter = !!(search || category || specialty || freshness || hasIcu)
  const from = total === 0 ? 0 : offset + 1
  const to = Math.min(offset + LIMIT, total)

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-serif text-2xl sm:text-3xl font-bold">Delhi government hospitals</h1>

      <section aria-label="Search and filters" className="rounded-xl border border-line bg-white p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-1 sm:col-span-2 lg:col-span-4">
          <label htmlFor="search" className="text-sm font-semibold">Search hospitals</label>
          <input id="search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, e.g. Lok Nayak" className={field} />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="category" className="text-sm font-semibold">Category</label>
          <select id="category" value={category} onChange={(e) => update({ category: e.target.value || null })} className={field}>
            <option value="">All categories</option>
            {Object.entries(CATEGORY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="specialty" className="text-sm font-semibold">Specialty</label>
          <select id="specialty" value={specialty} onChange={(e) => update({ specialty: e.target.value || null })} className={field}>
            <option value="">All specialties</option>
            {Object.entries(SPECIALTY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="freshness" className="text-sm font-semibold">Data freshness</label>
          <select id="freshness" value={freshness} onChange={(e) => update({ freshness: e.target.value || null })} className={field}>
            <option value="">Any</option>
            {Object.entries(FRESHNESS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div className="flex items-end gap-3">
          <label className="min-h-11 flex items-center gap-2 text-sm font-semibold">
            <input type="checkbox" checked={hasIcu} onChange={(e) => update({ hasIcu: e.target.checked ? 'true' : null })} className="size-5 accent-[#6B1E2E]" />
            Has ICU data
          </label>
          {anyFilter && (
            <button onClick={() => { setQ(''); setParams({}) }} className="min-h-11 px-3 text-sm font-semibold text-burgundy underline">
              Clear all
            </button>
          )}
        </div>
      </section>

      {error && <ErrorBox message={error} onRetry={() => setRetry((n) => n + 1)} />}
      {loading && !items && <Loading text="Loading hospitals..." />}

      {items && !error && (
        <>
          <p className="text-sm text-coffee" aria-live="polite">
            {total === 0 ? 'No hospitals match.' : `Showing ${from} to ${to} of ${total} hospitals`}
          </p>
          {items.length === 0 ? (
            <div className="rounded-xl border border-line bg-white p-6 text-coffee">
              No hospitals match these filters. Try removing a filter or searching a different name.
            </div>
          ) : (
            <div className={`grid gap-4 sm:grid-cols-2 lg:grid-cols-3 ${loading ? 'opacity-60' : ''}`}>
              {items.map((h) => <HospitalCard key={h.id} h={h} />)}
            </div>
          )}
          {total > LIMIT && (
            <nav aria-label="Pagination" className="flex items-center justify-between gap-3">
              <button disabled={offset === 0} onClick={() => update({ offset: String(Math.max(0, offset - LIMIT)) })} className="min-h-11 rounded-lg border border-burgundy px-4 font-semibold text-burgundy disabled:opacity-40">
                Previous
              </button>
              <span className="text-sm text-coffee">Page {Math.floor(offset / LIMIT) + 1} of {Math.ceil(total / LIMIT)}</span>
              <button disabled={offset + LIMIT >= total} onClick={() => update({ offset: String(offset + LIMIT) })} className="min-h-11 rounded-lg bg-burgundy px-4 font-semibold text-cream disabled:opacity-40">
                Next
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  )
}
