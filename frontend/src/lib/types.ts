export type Freshness = 'fresh' | 'aging' | 'stale'

export type ResourceAvail = {
  status: 'reported' | 'unreported'
  vacant: number | null
  total: number | null
  reported_at: string | null
  freshness: Freshness | null
  source_type: string
  verification: string
}

export type HospitalListItem = {
  id: number
  name: string
  short_name: string | null
  category: string
  specialty_type: string
  address: string | null
  phone: string | null
  website: string | null
  availability: {
    general_bed?: ResourceAvail | null
    icu_bed?: ResourceAvail | null
    ventilator?: ResourceAvail | null
  }
}
