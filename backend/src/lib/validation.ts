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

// Admin: Login
export const loginSchema = z.object({
  password: z.string().min(1),
});

// Admin: Hospital create/update
export const hospitalCreateSchema = z.object({
  name: z.string().min(1).max(255),
  short_name: z.string().max(100).optional().nullable(),
  category: z.enum(['delhi_govt', 'mcd_ndmc', 'central_govt', 'society_autonomous']),
  specialty_type: z.enum(['general', 'ayush', 'homeopathy', 'eye', 'maternity_child', 'cancer', 'mental_health', 'dental', 'liver', 'super_speciality', 'other']).default('general'),
  address: z.string().optional().nullable(),
  pincode: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  website: z.string().url().optional().nullable(),
  latitude: z.number().min(-90).max(90).optional().nullable(),
  longitude: z.number().min(-180).max(180).optional().nullable(),
  info_source_url: z.string().url().optional().nullable(),
  info_verified_on: z.string().optional().nullable(),
}).strict();

export const hospitalUpdateSchema = hospitalCreateSchema.partial().strict();

// Admin: Department create
export const departmentCreateSchema = z.object({
  name: z.string().min(1).max(255),
  slug: z.string().min(1).max(255),
}).strict();

// Admin: Availability create
export const availabilityCreateSchema = z.object({
  hospital_id: z.number().int().positive(),
  resource_type: z.enum(['general_bed', 'icu_bed', 'ventilator']),
  report_status: z.enum(['reported', 'unreported']).default('reported'),
  total: z.number().int().min(0).optional().nullable(),
  occupied: z.number().int().min(0).optional().nullable(),
  vacant: z.number().int().min(0).optional().nullable(),
  verification: z.enum(['unverified', 'verified']).default('unverified'),
  source_type: z.enum(['official_dashboard', 'hospital_report', 'hospital_website', 'phone_confirmation', 'demo']),
  source_url: z.string().url().optional().nullable(),
  reported_at: z.string().datetime(),
  note: z.string().optional().nullable(),
}).strict().refine(
  (data) => {
    if (data.report_status === 'unreported') {
      return true; // Unreported can have nulls
    }
    // For reported status, validate the numbers
    const { total, occupied, vacant } = data;
    
    // At least two must be provided
    const providedCount = [total, occupied, vacant].filter(v => v !== null && v !== undefined).length;
    if (providedCount < 2) {
      return false;
    }
    
    return true;
  },
  { message: 'For reported status, at least two of total/occupied/vacant must be provided' }
);

// Admin: Availability update (only verification and note)
export const availabilityUpdateSchema = z.object({
  verification: z.enum(['unverified', 'verified']).optional(),
  note: z.string().optional().nullable(),
}).strict();

// Admin: OPD schedule create/update
export const opdScheduleCreateSchema = z.object({
  hospital_id: z.number().int().positive(),
  department_id: z.number().int().positive().optional().nullable(),
  clinic_type: z.enum(['morning', 'special']).default('morning'),
  day_of_week: z.number().int().min(1).max(7),
  registration_start: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
  registration_end: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
  notes: z.string().optional().nullable(),
  source_url: z.string().url(),
  verified_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
}).strict();

export const opdScheduleUpdateSchema = opdScheduleCreateSchema.omit({ hospital_id: true }).partial().strict();

// Admin: Capacity reference upsert
export const capacityReferenceSchema = z.object({
  hospital_id: z.number().int().positive().optional().nullable(),
  agency_category: z.string().optional().nullable(),
  year_label: z.string().min(1),
  sanctioned_beds: z.number().int().min(0),
  functional_beds: z.number().int().min(0).optional().nullable(),
  source_url: z.string().url(),
  note: z.string().optional().nullable(),
}).strict().refine(
  (data) => data.hospital_id !== null || data.agency_category !== null,
  { message: 'Either hospital_id or agency_category must be provided' }
);

// Queue: queue-config upsert
export const queueConfigSchema = z.object({
  hospitalId: z.number().int().positive(),
  departmentId: z.number().int().positive(),
  avgConsultMinutes: z.number().int().positive(),
  activeDoctors: z.number().int().min(0),
}).strict();

// Queue: issue token
export const issueTokenSchema = z.object({
  hospitalId: z.number().int().positive(),
  departmentId: z.number().int().positive(),
}).strict();

// Queue: update token status
export const updateTokenStatusSchema = z.object({
  status: z.enum(['waiting', 'serving', 'completed', 'cancelled', 'no_show']),
}).strict();

// Queue: seed demo
export const seedDemoSchema = z.object({
  hospitalId: z.number().int().positive(),
  departmentId: z.number().int().positive(),
  count: z.number().int().min(1).max(50).optional().default(10),
}).strict();

// Queue: reset
export const resetQueueSchema = z.object({
  hospitalId: z.number().int().positive(),
  departmentId: z.number().int().positive(),
}).strict();

// Queue: delete config
export const deleteQueueConfigSchema = z.object({
  hospitalId: z.number().int().positive(),
  departmentId: z.number().int().positive(),
}).strict();
