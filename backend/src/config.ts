/**
 * ResQ Configuration
 */

export const config = {
  // Freshness thresholds (in hours)
  freshness: {
    fresh: 6,    // < 6 hours = fresh
    aging: 24,   // 6-24 hours = aging
    // > 24 hours = stale
  },

  // Pagination
  pagination: {
    defaultLimit: 20,
    maxLimit: 100,
  },

  // CORS
  cors: {
    allowedOrigins: [
      'http://localhost:5173',
      // Pages frontend origin will be added in production
    ],
  },
} as const;
