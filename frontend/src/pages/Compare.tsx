import { OpdCompareCell } from '../components/OpdViews'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { apiGet, ApiError } from '../lib/api'
import type { HospitalListItem } from '../lib/types'
import type { CompareAvail, CompareItem } from '../lib/compareTypes'
import type { ResourceType } from '../lib/detailTypes'
import { CATEGORY_LABELS, SPECIALTY_LABELS, label } from '../lib/labels'
import { SOURCE_LABELS, isHttpUrl } from '../lib/sources'
import { formatIST } from '../lib/time'
import { FreshnessBadge, NotReportedBadge } from '../components/Badges'
import { ErrorBox, Loading } from '../components/Status'

const field = 'w-full min-w-0 min-h-11 rounded-lg border border-coffee bg-white px-3 text-base'

function Row({ name, cells }: { name: string; cells: ReactNode[] }) {
  return (
    <tr className="border-t border-line">
      <th scope="row" className="sticky left-0 bg-white p-3 align-top text-sm font-semibold text-coffee w-28">{name}</th>
      {cells.map((c, i) => <td key={i} className="p-3 align-top">{c}</td>)}
    </tr>
  )
}

function resourceCell(rec?: CompareAvail) {
  if (!rec || rec.report_status !== 'reported' || rec.vacant === null || rec.total === null) return <NotReportedBadge />
  return (
    <div className="flex flex-col gap-1 items-start">
      <p><span className="text-2xl font-bold">{rec.vacant}</span> <span className="font-semibold">vacant</span> <span className="text-coffee">of {rec.total}</span></p>
      <div className="flex flex-wrap items-center gap-2">
        <FreshnessBadge freshness={rec.freshness} />
        <span className="text-xs text-coffee">as of {formatIST(rec.reported_at)}</span>
      </div>
    </div>
  )
}

function sourceCell(h: CompareItem) {
  const types = [...new Set(h.availability.map((a) => a.source_type))]
  if (types.length === 0) return <span className="text-coffee">No data</span>
  const url = h.availability.map((a) => a.source_url).find(isHttpUrl)
  return (
    <span className="font-semibold">
      {types.map((t) => SOURCE_LABELS[t] ?? t).join(', ')}
      {url && <> · <a href={url} target="_blank" rel="noopener noreferrer" className="font-normal underline text-burgundy">open source</a></>}
    </span>
  )
}

function useWide(): boolean {
  const query = '(min-width: 768px)'
  const [wide, setWide] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const m = window.matchMedia(query)
    const on = () => setWide(m.matches)
    m.addEventListener('change', on)
    on()
    return () => m.removeEventListener('change', on)
  }, [])
  return wide
}

export default function Compare() {
  const [params, setParams] = useSearchParams()
  const ids = useMemo(() => {
    const out: number[] = []
    for (const s of (params.get('ids') ?? '').split(',')) {
      const n = Number(s)
      if (Number.isInteger(n) && n > 0 && !out.includes(n)) out.push(n)
    }
    return out.slice(0, 3)
  }, [params])
  const idsKey = ids.join(',')

  const [options, setOptions] = useState<HospitalListItem[] | null>(null)
  const [optError, setOptError] = useState<string | null>(null)
  const [rows, setRows] = useState<CompareItem[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)
  const wide = useWide()

  useEffect(() => {
    const ctrl = new AbortController()
    apiGet<HospitalListItem[]>('/api/hospitals?limit=100', ctrl.signal)
      .then((r) => setOptions(r.data))
      .catch((e) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setOptError(e instanceof ApiError ? e.message : 'Could not load the hospital list.')
      })
    return () => ctrl.abort()
  }, [])

  useEffect(() => {
    if (ids.length < 2) { setRows(null); setError(null); return }
    const ctrl = new AbortController()
    setLoading(true)
    setError(null)
    apiGet<CompareItem[]>(`/api/hospitals/compare?ids=${idsKey}`, ctrl.signal)
      .then((r) => { setRows(r.data); setLoading(false) })
      .catch((e) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setError(e instanceof ApiError ? e.message : 'Something went wrong.')
        setLoading(false)
      })
    return () => ctrl.abort()
  }, [idsKey, retry])

  function setSlot(i: number, v: string) {
    const next = [...ids]
    if (v) next[i] = Number(v)
    else next.splice(i, 1)
    setParams(next.length ? { ids: next.join(',') } : {})
  }

  const slots = Math.min(3, Math.max(2, ids.length + 1))

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-serif text-2xl sm:text-3xl font-bold">Compare hospitals</h1>
      <p className="text-coffee">Pick 2 or 3 hospitals. Figures are as reported by each source and are not live.</p>

      <section aria-label="Choose hospitals" className="rounded-xl border border-line bg-white p-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {optError && <div className="md:col-span-3"><ErrorBox message={optError} /></div>}
        {!options && !optError && <Loading text="Loading hospitals..." />}
        {options && Array.from({ length: slots }, (_, i) => (
          <div key={i} className="flex flex-col gap-1">
            <label htmlFor={`slot-${i}`} className="text-sm font-semibold">Hospital {i + 1}{i >= 2 ? ' (optional)' : ''}</label>
            <select id={`slot-${i}`} value={ids[i] ?? ''} onChange={(e) => setSlot(i, e.target.value)} className={field}>
              <option value="">{i < 2 ? 'Choose a hospital' : 'None'}</option>
              {options.map((o) => (
                <option key={o.id} value={o.id} disabled={ids.includes(o.id) && ids[i] !== o.id}>{o.name}</option>
              ))}
            </select>
          </div>
        ))}
      </section>

      {ids.length < 2 && <p className="rounded-xl border border-line bg-white p-4 text-coffee">Choose at least two hospitals to compare.</p>}
      {error && <ErrorBox message={error} onRetry={() => setRetry((n) => n + 1)} />}
      {loading && !rows && <Loading text="Loading comparison..." />}

      {rows && ids.length >= 2 && !error && !wide && (
        <div className={'flex flex-col gap-3 ' + (loading ? 'opacity-60' : '')}>
          {rows.map((h) => (
            <section key={h.id} className="rounded-xl border border-line bg-white p-4 flex flex-col gap-3">
              <Link to={`/hospitals/${h.id}`} className="font-serif text-lg font-bold underline text-coffee-dark">{h.name}</Link>
              <p className="text-sm text-coffee">{label(CATEGORY_LABELS, h.category)}{h.specialty_type !== 'general' && <>, {label(SPECIALTY_LABELS, h.specialty_type)}</>}</p>
              {([['General beds', 'general_bed'], ['ICU beds', 'icu_bed'], ['Ventilators', 'ventilator']] as [string, ResourceType][]).map(([name, key]) => (
                <div key={key} className="border-t border-line pt-3 flex flex-col gap-1">
                  <h3 className="text-sm font-semibold text-coffee">{name}</h3>
                  {resourceCell(h.availability.find((a) => a.resource_type === key))}
                </div>
              ))}
              <div className="border-t border-line pt-3 flex flex-col gap-1">
                <h3 className="text-sm font-semibold text-coffee">OPD registration</h3>
                <OpdCompareCell hospitalId={h.id} />
              </div>
              <div className="border-t border-line pt-3 flex flex-col gap-1">
                <h3 className="text-sm font-semibold text-coffee">Data source</h3>
                {sourceCell(h)}
              </div>
            </section>
          ))}
        </div>
      )}
      {rows && ids.length >= 2 && !error && wide && (
        <div className={'overflow-x-auto rounded-xl border border-line bg-white ' + (loading ? 'opacity-60' : '')}>
          <table className="w-full min-w-[34rem] text-left border-collapse">
            <caption className="sr-only">Side by side comparison of the selected hospitals</caption>
            <thead>
              <tr>
                <td className="sticky left-0 bg-white w-28" />
                {rows.map((h) => (
                  <th key={h.id} scope="col" className="p-3 align-top font-normal">
                    <div className="flex flex-col items-start gap-1">
                      <Link to={`/hospitals/${h.id}`} className="font-serif text-lg font-bold underline text-coffee-dark">{h.name}</Link>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <Row name="Category" cells={rows.map((h) => <span key={h.id}>{label(CATEGORY_LABELS, h.category)}{h.specialty_type !== 'general' && <>, {label(SPECIALTY_LABELS, h.specialty_type)}</>}</span>)} />
              {([['General beds', 'general_bed'], ['ICU beds', 'icu_bed'], ['Ventilators', 'ventilator']] as [string, ResourceType][]).map(([name, key]) => (
                <Row key={key} name={name} cells={rows.map((h) => <div key={h.id}>{resourceCell(h.availability.find((a) => a.resource_type === key))}</div>)} />
              ))}
              <Row name="OPD registration" cells={rows.map((h) => <OpdCompareCell key={h.id} hospitalId={h.id} />)} />
              <Row name="Data source" cells={rows.map((h) => <div key={h.id}>{sourceCell(h)}</div>)} />
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
