import type { Freshness, HospitalListItem } from './types'
import type { ResourceType } from './detailTypes'

export type CompareAvail = {
  resource_type: ResourceType
  report_status: 'reported' | 'unreported'
  total: number | null
  occupied: number | null
  vacant: number | null
  source_type: string
  source_url: string | null
  reported_at: string
  freshness: Freshness | null
}

export type CompareItem = Omit<HospitalListItem, 'availability'> & {
  availability: CompareAvail[]
  opd_registration: unknown[]
}
