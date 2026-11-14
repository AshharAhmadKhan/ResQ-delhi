/**
 * IST (Asia/Kolkata, UTC+05:30) date utilities
 * 
 * queue_date is computed in IST (not UTC) so tokens roll over at local midnight.
 */

/**
 * Get the current date in IST timezone as 'YYYY-MM-DD'
 */
export function getTodayIST(): string {
  const now = new Date();
  // Convert to IST by adding 5 hours 30 minutes (19800000 ms)
  const istTime = new Date(now.getTime() + 19800000);
  return istTime.toISOString().split('T')[0];
}

/**
 * Convert a UTC ISO string to IST date string 'YYYY-MM-DD'
 */
export function toISTDate(utcIsoString: string): string {
  const utcDate = new Date(utcIsoString);
  const istTime = new Date(utcDate.getTime() + 19800000);
  return istTime.toISOString().split('T')[0];
}
