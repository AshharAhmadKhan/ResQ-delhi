import { Link } from 'react-router'
import type { HospitalListItem } from '../lib/types'
import { CATEGORY_LABELS, SPECIALTY_LABELS, label } from '../lib/labels'
import { DemoBadge } from './Badges'
import ResourceRow from './ResourceRow'

export default function HospitalCard({ h }: { h: HospitalListItem }) {
  const a = h.availability ?? {}
  const isDemo = [a.general_bed, a.icu_bed, a.ventilator].some((r) => r?.source_type === 'demo')
  return (
    <article className="rounded-xl border border-line bg-white p-4 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-serif text-lg font-bold leading-snug">
          <Link to={`/hospitals/${h.id}`} className="hover:underline text-coffee-dark">
            {h.name}
          </Link>
        </h2>
        {isDemo && <DemoBadge />}
      </div>
      <p className="text-sm text-coffee">
        {label(CATEGORY_LABELS, h.category)}
        {h.specialty_type !== 'general' && <> · {label(SPECIALTY_LABELS, h.specialty_type)}</>}
      </p>
      <div className="flex flex-col gap-2">
        <ResourceRow label="General beds" r={a.general_bed} />
        <ResourceRow label="ICU beds" r={a.icu_bed} />
        <ResourceRow label="Ventilators" r={a.ventilator} />
      </div>
      <Link
        to={`/hospitals/${h.id}`}
        className="mt-auto min-h-11 inline-flex items-center justify-center rounded-lg border border-burgundy text-burgundy font-semibold hover:bg-[#F6E6E9]"
      >
        View details
      </Link>
    </article>
  )
}
