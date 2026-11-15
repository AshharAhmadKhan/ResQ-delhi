import type { ResourceAvail } from '../lib/types'
import { formatIST } from '../lib/time'
import { FreshnessBadge, NotReportedBadge } from './Badges'

export default function ResourceRow({ label, r }: { label: string; r?: ResourceAvail | null }) {
  const reported = r && r.status === 'reported' && r.vacant !== null && r.total !== null
  return (
    <div className="rounded-lg bg-sand p-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs text-coffee">{label}</span>
        {reported ? (
          <span className="font-bold">
            {r.vacant} vacant <span className="font-normal text-coffee">of {r.total}</span>
          </span>
        ) : (
          <NotReportedBadge />
        )}
      </div>
      {reported && (
        <div className="mt-1 flex items-center gap-2">
          <FreshnessBadge freshness={r.freshness} />
          <span className="text-xs text-coffee">as of {formatIST(r.reported_at)}</span>
        </div>
      )}
    </div>
  )
}
