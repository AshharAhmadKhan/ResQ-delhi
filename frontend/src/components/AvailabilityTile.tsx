import type { DetailAvail } from '../lib/detailTypes'
import { formatIST } from '../lib/time'
import { SOURCE_LABELS, isHttpUrl } from '../lib/sources'
import { FreshnessBadge, NotReportedBadge, VerificationBadge } from './Badges'

export default function AvailabilityTile({ label, rec }: { label: string; rec?: DetailAvail }) {
  const reported = !!rec && rec.report_status === 'reported' && rec.vacant !== null && rec.total !== null
  return (
    <section className="rounded-xl border border-line bg-white p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-serif text-lg font-bold">{label}</h3>
        {rec && <FreshnessBadge freshness={rec.freshness} />}
      </div>

      {reported ? (
        <div>
          <p className="leading-tight">
            <span className="text-4xl font-bold">{rec.vacant}</span>{' '}
            <span className="text-lg font-semibold">vacant</span>{' '}
            <span className="text-coffee">of {rec.total}</span>
          </p>
          <p className="text-sm text-coffee mt-1">{rec.occupied} occupied</p>
        </div>
      ) : (
        <div className="flex flex-col gap-1 items-start">
          <NotReportedBadge />
          {!rec && <span className="text-sm text-coffee">No report has been entered for this resource.</span>}
        </div>
      )}

      {rec && (
        <>
          <dl className="border-t border-line pt-3 grid grid-cols-[4rem_1fr] gap-x-3 gap-y-2 text-sm items-center">
            <dt className="text-coffee">As of</dt>
            <dd className="font-semibold">{formatIST(rec.reported_at)}</dd>
            <dt className="text-coffee">Source</dt>
            <dd className="font-semibold">
              {SOURCE_LABELS[rec.source_type] ?? rec.source_type}
              {isHttpUrl(rec.source_url) && (
                <> · <a href={rec.source_url} target="_blank" rel="noopener noreferrer" className="font-normal underline text-burgundy">open source</a></>
              )}
            </dd>
            <dt className="text-coffee">Status</dt>
            <dd className="flex flex-wrap items-center gap-2">
              <VerificationBadge verified={rec.verification === 'verified'} />
              {rec.verification === 'verified' && rec.verified_at && <span className="text-xs text-coffee">{formatIST(rec.verified_at)}</span>}
            </dd>
          </dl>
          {rec.note && <p className="text-xs text-coffee">{rec.note}</p>}
        </>
      )}
    </section>
  )
}
