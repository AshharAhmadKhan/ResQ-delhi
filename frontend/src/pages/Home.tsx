import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { apiGet, ApiError } from '../lib/api'
import { ErrorBox, Loading } from '../components/Status'
import { ICU_DASHBOARD_URL } from '../lib/officialLinks'

type Pair = { total: number; vacant: number }
type Summary = {
  total_hospitals: number
  hospitals_with_fresh_data: number
  stale_data_count: number
  general_beds: Pair
  icu_beds: Pair
}

const card = 'rounded-xl border border-line bg-white p-4 flex flex-col gap-1'
const linkCard = card + ' min-h-11 hover:border-burgundy focus-visible:outline-2 focus-visible:outline-burgundy'
const num = (x: number) => x.toLocaleString('en-IN')

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className={card}>
      <p className="text-sm text-coffee">{label}</p>
      <p className="text-3xl font-bold text-coffee-dark">{value}</p>
      {note && <p className="text-xs text-coffee">{note}</p>}
    </div>
  )
}

function Beds({ label, pair }: { label: string; pair: Pair }) {
  if (pair.total === 0) {
    return <Stat label={label} value="Not reported" note="No figures are currently reported." />
  }
  return <Stat label={label} value={num(pair.vacant)} note={`vacant, out of ${num(pair.total)} beds in reports`} />
}

export default function Home() {
  const [data, setData] = useState<Summary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const ctrl = new AbortController()
    setError(null)
    apiGet<Summary>('/api/dashboard/summary', ctrl.signal)
      .then((r) => setData(r.data))
      .catch((e) => {
        if (e instanceof DOMException && e.name === 'AbortError') return
        setError(e instanceof ApiError ? e.message : 'Something went wrong. Is the API running?')
      })
    return () => ctrl.abort()
  }, [retry])

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <h1 className="font-serif text-2xl sm:text-3xl font-bold">Delhi hospital resources, at a glance</h1>
        <p className="text-coffee">
          Bed, ICU and ventilator reports for Delhi government hospitals, each with its source and time. ResQ is an
          information tool, not an emergency service.
        </p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Link to="/hospitals" className="min-h-11 inline-flex items-center justify-center rounded-lg bg-burgundy px-5 font-semibold text-cream">
          Find a hospital
        </Link>
        <Link to="/hospitals?hasIcu=true" className="min-h-11 inline-flex items-center justify-center rounded-lg border border-burgundy px-5 font-semibold text-burgundy">
          Hospitals with ICU data
        </Link>
      </div>

      <section aria-labelledby="sum-h" className="flex flex-col gap-3">
        <h2 id="sum-h" className="font-serif text-xl font-bold">Summary of reports</h2>
        {error && <ErrorBox message={error} onRetry={() => setRetry((n) => n + 1)} />}
        {!data && !error && <Loading text="Loading summary..." />}
        {data && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Hospitals listed" value={num(data.total_hospitals)} />
              <Stat
                label="Fresh ICU reports (under 6 h)"
                value={num(data.hospitals_with_fresh_data)}
                note={`${num(data.stale_data_count)} with data older than 24 hours`}
              />
              <Beds label="General beds" pair={data.general_beds} />
              <Beds label="ICU beds" pair={data.icu_beds} />
            </div>
            <p className="text-sm text-coffee">
              These totals add up the latest report from each hospital. Some reports may be older or may be demo data,
              so open a hospital to see the source and the time of each figure before relying on it.
            </p>
          </>
        )}
      </section>

      <section aria-labelledby="go-h" className="flex flex-col gap-3">
        <h2 id="go-h" className="font-serif text-xl font-bold">Explore</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Link to="/hospitals" className={linkCard}>
            <span className="font-serif text-lg font-bold text-burgundy">Hospitals</span>
            <span className="text-sm text-coffee">Search and filter, with availability, OPD schedules and history.</span>
          </Link>
          <Link to="/compare?ids=1,22" className={linkCard}>
            <span className="font-serif text-lg font-bold text-burgundy">Compare</span>
            <span className="text-sm text-coffee">Put two or three hospitals side by side. This opens an example.</span>
          </Link>
          <Link to="/queue" className={linkCard}>
            <span className="font-serif text-lg font-bold text-burgundy">Queue (prototype)</span>
            <span className="text-sm text-coffee">A simulated OPD queue, not connected to any hospital.</span>
          </Link>
        </div>
      </section>
      <section aria-labelledby="off-h" className="flex flex-col gap-3">
        <h2 id="off-h" className="font-serif text-xl font-bold">Official sources and help</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <a href={ICU_DASHBOARD_URL} target="_blank" rel="noopener noreferrer" className={linkCard}>
            <span className="font-serif text-lg font-bold text-burgundy">Official Delhi ICU bed dashboard</span>
            <span className="text-sm text-coffee">
              Run by the Delhi government. Hospitals update it themselves, so check the time shown there. Opens in a new tab.
            </span>
          </a>
          <a href="tel:102" className={linkCard}>
            <span className="font-serif text-lg font-bold text-burgundy">Call 102</span>
            <span className="text-sm text-coffee">
              The Delhi health department lists 102 as the toll-free number for ICU bed information. In an emergency you can also call 112.
            </span>
          </a>
        </div>
      </section>
      <p className="text-sm text-coffee">
        Work at a hospital? Direct updates from hospitals are planned for later.{' '}
        <Link to="/for-hospitals" className="font-semibold text-burgundy underline">Read more</Link>
      </p>
    </div>
  )
}
