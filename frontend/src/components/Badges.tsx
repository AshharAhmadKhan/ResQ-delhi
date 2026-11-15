import type { Freshness } from '../lib/types'

const base = 'inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap'

export function FreshnessBadge({ freshness }: { freshness: Freshness | null }) {
  if (!freshness) return null
  const styles: Record<Freshness, string> = {
    fresh: 'text-[#1E5A36] bg-[#E2F1E7] border-[#1E5A36]',
    aging: 'text-[#6B4400] bg-[#FBEBC8] border-[#6B4400]',
    stale: 'text-[#4F3624] bg-[#EFE7DE] border-[#4F3624] border-dashed',
  }
  const text: Record<Freshness, string> = { fresh: 'Fresh', aging: 'Aging', stale: 'Stale' }
  return <span className={`${base} ${styles[freshness]}`}>{text[freshness]}</span>
}

export function DemoBadge() {
  return <span className={`${base} text-burgundy bg-[#F6E6E9] border-burgundy`}>DEMO DATA</span>
}

export function NotReportedBadge() {
  return <span className={`${base} text-coffee-dark bg-[#EFE7DE] border-coffee`}>Not reported</span>
}

export function VerificationBadge({ verified }: { verified: boolean }) {
  return verified ? (
    <span className={`${base} text-[#1E5A36] bg-[#E2F1E7] border-[#1E5A36]`}>Verified</span>
  ) : (
    <span className={`${base} text-coffee-dark bg-[#EFE7DE] border-coffee`}>Unverified</span>
  )
}
