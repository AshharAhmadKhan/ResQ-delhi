import { OpdSection } from '../components/OpdViews'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { apiGet, ApiError } from '../lib/api'
import type { HospitalDetail as Detail, ResourceType } from '../lib/detailTypes'
import { CATEGORY_LABELS, SPECIALTY_LABELS, label } from '../lib/labels'
import { isHttpUrl } from '../lib/sources'
import AvailabilityTile from '../components/AvailabilityTile'
import HistoryChart from '../components/HistoryChart'
import { ErrorBox, Loading } from '../components/Status'

const RESOURCES: { key: ResourceType; label: string }[] = [
  { key: 'general_bed', label: 'General beds' },
  { key: 'icu_bed', label: 'ICU beds' },
  { key: 'ventilator', label: 'Ventilators' },
]

const card = 'rounded-xl border border-line bg-white p-4 flex flex-col gap-2'

export default function HospitalDetail() {
  const { id } = useParams()
  const [h, setH] = useState<Detail | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const ctrl = new AbortController()
    setLoading(true)
    setError(null)
    setNotFound(false)
    apiGet<Detail>(`/api/hospitals/${encodeURIComponent(id ?? '')}`, ctrl.signal)
      .then((r) => { setH(r.data); setLoading(false) })
      .catch((e) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        if (e instanceof ApiError && (e.status === 404 || e.status === 422)) setNotFound(true)
        else setError(e instanceof ApiError ? e.message : 'Something went wrong.')
        setLoading(false)
      })
    return () => ctrl.abort()
  }, [id, retry])

  const back = <Link to="/hospitals" className="text-sm font-semibold text-burgundy underline w-fit min-h-11 inline-flex items-center">Back to all hospitals</Link>

  if (loading) return <Loading text="Loading hospital..." />
  if (notFound) return <div className="flex flex-col gap-2"><h1 className="font-serif text-2xl font-bold">Hospital not found</h1><p className="text-coffee">It may have been removed or the link is wrong.</p>{back}</div>
  if (error || !h) return <div className="flex flex-col gap-3">{back}<ErrorBox message={error ?? 'Something went wrong.'} onRetry={() => setRetry((n) => n + 1)} /></div>

  const byType = new Map(h.availability.map((a) => [a.resource_type, a]))
  const firstWithData = RESOURCES.find((r) => { const a = byType.get(r.key) as { report_status?: string } | undefined; return !!a && a.report_status !== 'unreported' })?.key ?? 'general_bed'
  const pinLat = h.latitude
  const pinLon = h.longitude
  const hasPin = typeof pinLat === 'number' && typeof pinLon === 'number' && Number.isFinite(pinLat) && Number.isFinite(pinLon)
  const hasContact = !!(h.address || h.pincode || h.phone || h.website || hasPin)

  return (
    <div className="flex flex-col gap-4">
      {back}
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-start gap-2">
          <h1 className="font-serif text-2xl sm:text-3xl font-bold">{h.name}</h1>
        </div>
        <p className="text-coffee">
          {label(CATEGORY_LABELS, h.category)}
          {h.specialty_type !== 'general' && <> · {label(SPECIALTY_LABELS, h.specialty_type)}</>}
        </p>
      </div>

      <section aria-labelledby="avail-h" className="flex flex-col gap-3">
        <h2 id="avail-h" className="font-serif text-xl font-bold">Current availability</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {RESOURCES.map((r) => <AvailabilityTile key={r.key} label={r.label} rec={byType.get(r.key)} />)}
        </div>
      </section>

      <HistoryChart key={h.id} hospitalId={h.id} initialType={firstWithData} />

      <div className="grid gap-4 md:grid-cols-2">
        <section aria-labelledby="contact-h" className={card}>
          <h2 id="contact-h" className="font-serif text-xl font-bold">Contact</h2>
          {hasContact ? (
            <ul className="flex flex-col gap-1">
              {(h.address || h.pincode) && <li>{[h.address, h.pincode].filter(Boolean).join(', ')}</li>}
              {h.phone && <li><a className="underline text-burgundy" href={`tel:${h.phone.replace(/\s/g, '')}`}>{h.phone}</a></li>}
              {(isHttpUrl(h.website) || hasPin) && (
                <li className="flex flex-wrap gap-x-4">
                  {isHttpUrl(h.website) && <a className="underline text-burgundy" href={h.website} target="_blank" rel="noopener noreferrer">Hospital website</a>}
                  {hasPin && <a className="underline text-burgundy" aria-label="Open the hospital pin in OpenStreetMap" href={`https://www.openstreetmap.org/?mlat=${pinLat}&mlon=${pinLon}#map=17/${pinLat}/${pinLon}`} target="_blank" rel="noopener noreferrer">Map</a>}
                </li>
              )}
            </ul>
          ) : (
            <p className="text-coffee">Contact details have not been added yet.</p>
          )}
          {(hasPin || h.info_verified_on) && (
            <p className="text-xs text-coffee">
              {hasPin && <>© <a className="underline" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a></>}
              {hasPin && h.info_verified_on && ' · '}
              {h.info_verified_on && <>Verified {h.info_verified_on}</>}
            </p>
          )}
        </section>

        <section aria-labelledby="cap-h" className={card}>
          <h2 id="cap-h" className="font-serif text-xl font-bold">Reference capacity</h2>
          {h.reference_capacity.length === 0 ? (
            <p className="text-coffee">Not added yet. When available it is shown with its year and is never a current occupancy figure.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {h.reference_capacity.map((c, i) => (
                <li key={i}>
                  <strong>{c.year_label ? `Reference capacity (${c.year_label})` : 'Reference capacity'}</strong>
                  {c.sanctioned_beds !== undefined && <>: {c.sanctioned_beds} sanctioned beds</>}
                  {c.functional_beds != null && <>, {c.functional_beds} functional</>}
                  {isHttpUrl(c.source_url) && <> (<a className="underline text-burgundy" href={c.source_url} target="_blank" rel="noopener noreferrer">source</a>)</>}
                  {c.note && <span className="block text-sm text-coffee">{c.note}</span>}
                </li>
              ))}
              <li className="text-xs text-coffee">Historical figure, not current occupancy.</li>
            </ul>
          )}
        </section>
      </div>

      <section aria-labelledby="opd-h" className={card}>
        <h2 id="opd-h" className="font-serif text-xl font-bold">OPD schedule</h2>
        <OpdSection hospitalId={h.id} />
      </section>
    </div>
  )
}
