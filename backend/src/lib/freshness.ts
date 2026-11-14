/**
 * Freshness calculation for availability data
 */

import { config } from '../config';

export type Freshness = 'fresh' | 'aging' | 'stale';

/**
 * Calculate freshness based on reported_at timestamp
 * @param reportedAt ISO timestamp when data was reported
 * @returns Freshness level: fresh (<6h), aging (6-24h), stale (>24h)
 */
export function calculateFreshness(reportedAt: string): Freshness {
  const reportedTime = new Date(reportedAt).getTime();
  const now = Date.now();
  const ageInHours = (now - reportedTime) / (1000 * 60 * 60);

  if (ageInHours < config.freshness.fresh) {
    return 'fresh';
  } else if (ageInHours < config.freshness.aging) {
    return 'aging';
  } else {
    return 'stale';
  }
}
