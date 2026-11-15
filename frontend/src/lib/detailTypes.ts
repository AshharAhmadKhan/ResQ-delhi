import type { Freshness } from './types'

export type ResourceType = 'general_bed' | 'icu_bed' | 'ventilator'

export type DetailAvail = {
  resource_type: ResourceType
  report_status: 'reported' | 'unreported'
  total: number | null
  occupied: number | null
  vacant: number | null
  verification: 'unverified' | 'verified'
  verified_at: string | null
  source_type: string
  source_url: string | null
  reported_at: string
  freshness: Freshness | null
  note: string | null
}

// Fields follow the capacity_reference table. Shown only if present.
export type CapacityRef = {
  year_label?: string
  sanctioned_beds?: number
  functional_beds?: number | null
  source_url?: string
  note?: string | null
}

export type HospitalDetail = {
  id: number
  name: string
  short_name: string | null
  category: string
  specialty_type: string
  address: string | null
  pincode: string | null
  phone: string | null
  website: string | null
  latitude: number | null
  longitude: number | null
  info_source_url: string | null
  info_verified_on: string | null
  availability: DetailAvail[]
  reference_capacity: CapacityRef[]
  departments_with_opd: unknown[]
}
