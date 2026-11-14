/**
 * Queue wait-time calculation logic (Section 8)
 * 
 * Formula:
 * patientsAhead = COUNT(tokens WHERE status = 'waiting' AND token_number < thisToken)
 * estimatedWaitMinutes = ceil(patientsAhead * avg_consult_minutes / active_doctors)
 * 
 * Rules:
 * - Count only WAITING tokens ahead (not the difference in token numbers)
 * - active_doctors = 0 => estimatedWaitMinutes = null, message "No doctors currently active"
 * - Token already serving => wait 0, message "Being served now"
 * - Token completed/cancelled/no_show => no estimate
 * - For a new token (queue summary): patientsAhead = COUNT(status='waiting')
 */

export interface WaitTimeEstimate {
  estimatedWaitMinutes: number | null;
  message: string | null;
  patientsAhead: number;
}

export type TokenStatus = 'waiting' | 'serving' | 'completed' | 'cancelled' | 'no_show';

/**
 * Calculate wait time for a specific token
 */
export function calculateWaitTime(
  tokenStatus: TokenStatus,
  patientsAhead: number,
  avgConsultMinutes: number,
  activeDoctors: number
): WaitTimeEstimate {
  // Terminal statuses have no estimate
  if (tokenStatus === 'completed' || tokenStatus === 'cancelled' || tokenStatus === 'no_show') {
    return {
      estimatedWaitMinutes: null,
      message: null,
      patientsAhead,
    };
  }

  // Already being served
  if (tokenStatus === 'serving') {
    return {
      estimatedWaitMinutes: 0,
      message: 'Being served now',
      patientsAhead: 0,
    };
  }

  // Waiting status: compute estimate
  if (activeDoctors === 0) {
    return {
      estimatedWaitMinutes: null,
      message: 'No doctors currently active',
      patientsAhead,
    };
  }

  const estimatedWaitMinutes = Math.ceil((patientsAhead * avgConsultMinutes) / activeDoctors);

  return {
    estimatedWaitMinutes,
    message: null,
    patientsAhead,
  };
}

/**
 * Calculate wait time for a new token (queue summary)
 */
export function calculateWaitTimeForNewToken(
  totalWaiting: number,
  avgConsultMinutes: number,
  activeDoctors: number
): WaitTimeEstimate {
  if (activeDoctors === 0) {
    return {
      estimatedWaitMinutes: null,
      message: 'No doctors currently active',
      patientsAhead: totalWaiting,
    };
  }

  const estimatedWaitMinutes = Math.ceil((totalWaiting * avgConsultMinutes) / activeDoctors);

  return {
    estimatedWaitMinutes,
    message: null,
    patientsAhead: totalWaiting,
  };
}

/**
 * Validate token status transition
 * 
 * Rules:
 * - waiting → serving | cancelled | no_show
 * - serving → completed | cancelled | no_show
 * - completed/cancelled/no_show are terminal (no transitions)
 */
export function isValidStatusTransition(currentStatus: TokenStatus, newStatus: TokenStatus): boolean {
  if (currentStatus === newStatus) {
    return true; // Same status is allowed
  }

  switch (currentStatus) {
    case 'waiting':
      return ['serving', 'cancelled', 'no_show'].includes(newStatus);
    case 'serving':
      return ['completed', 'cancelled', 'no_show'].includes(newStatus);
    case 'completed':
    case 'cancelled':
    case 'no_show':
      return false; // Terminal statuses
    default:
      return false;
  }
}
