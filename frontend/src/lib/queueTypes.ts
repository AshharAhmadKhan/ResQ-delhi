export type Department = { id: number; name: string; slug: string }

export type QueueSummary = {
  hospitalId: number
  hospitalName: string
  departmentId: number
  departmentName: string
  queueDate: string
  waitingCount: number
  currentlyServing: number[]
  config: { avgConsultMinutes: number; activeDoctors: number } | null
  estimatedWaitForNewTokenMinutes: number | null
  queueLastUpdated: string | null
  simulated: boolean
}

export type TokenStatus = 'waiting' | 'serving' | 'completed' | 'cancelled' | 'no_show'

export type TokenLookup = {
  tokenNumber: number
  status: TokenStatus
  patientsAhead: number | null
  estimatedWaitMinutes: number | null
  message: string | null
  queueDate: string
  createdAt: string
  updatedAt: string
  simulated: boolean
}
