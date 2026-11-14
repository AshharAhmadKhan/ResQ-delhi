/**
 * Zod validation schemas
 */

import { z } from 'zod';

// Query parameters for hospital list
export const hospitalListQuerySchema = z.object({
  search: z.string().optional(),
  category: z.enum(['delhi_govt', 'mcd_ndmc', 'central_govt', 'society_autonomous']).optional(),
  specialty: z.string().optional(),
  hasIcu: z.enum(['true', 'false']).optional(),
  freshness: z.enum(['fresh', 'aging', 'stale']).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

// Query parameters for compare
export const compareQuerySchema = z.object({
  ids: z.string().refine(
    (val) => {
      const ids = val.split(',').map(id => id.trim());
      return ids.length >= 2 && ids.length <= 3 && ids.every(id => /^\d+$/.test(id));
    },
    { message: 'Must provide 2-3 comma-separated hospital IDs' }
  ),
});

// Query parameters for availability history
export const availabilityHistoryQuerySchema = z.object({
  resourceType: z.enum(['general_bed', 'icu_bed', 'ventilator']).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});

// Query parameters for OPD schedules
export const opdQuerySchema = z.object({
  day: z.coerce.number().int().min(1).max(7).optional(),
});

// Path parameters
export const idParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});
