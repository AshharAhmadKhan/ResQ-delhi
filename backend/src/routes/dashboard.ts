/**
 * Dashboard summary route (public)
 */

import { Hono } from 'hono';
import { successResponse, errorResponse } from '../lib/response';
import { getDemoDataFilter } from '../lib/db-utils';
import { calculateFreshness } from '../lib/freshness';

type Bindings = {
  DB: D1Database;
  ALLOW_DEMO_DATA?: string;
};

const dashboard = new Hono<{ Bindings: Bindings }>();

// GET /api/dashboard/summary - Dashboard summary
dashboard.get('/summary', async (c) => {
  try {
    const demoFilter = getDemoDataFilter(c.env, 'a');
    const demoWhere = demoFilter ? `AND ${demoFilter}` : '';
    
    // Total listed hospitals
    const totalHospitalsResult = await c.env.DB.prepare(
      'SELECT COUNT(*) as count FROM hospitals WHERE is_active = 1'
    ).first<{ count: number }>();
    
    const totalHospitals = totalHospitalsResult?.count || 0;
    
    // Hospitals with fresh ICU data
    const freshHospitalsSql = `
      SELECT DISTINCT a.hospital_id, a.reported_at
      FROM current_availability a
      WHERE a.resource_type = 'icu_bed'
        AND a.report_status = 'reported'
        ${demoWhere}
    `;
    
    const freshHospitalsResult = await c.env.DB.prepare(freshHospitalsSql).all();
    const freshHospitals = (freshHospitalsResult.results || []).filter((row: any) => 
      calculateFreshness(row.reported_at) === 'fresh'
    ).length;
    
    // Stale data count
    const staleCount = (freshHospitalsResult.results || []).filter((row: any) => 
      calculateFreshness(row.reported_at) === 'stale'
    ).length;
    
    // General bed totals
    const generalBedsSql = `
      SELECT 
        SUM(CASE WHEN report_status = 'reported' THEN total ELSE 0 END) as total_beds,
        SUM(CASE WHEN report_status = 'reported' THEN vacant ELSE 0 END) as vacant_beds
      FROM current_availability a
      WHERE a.resource_type = 'general_bed'
        AND a.report_status = 'reported'
        ${demoWhere}
    `;
    
    const generalBedsResult = await c.env.DB.prepare(generalBedsSql).first<{
      total_beds: number | null;
      vacant_beds: number | null;
    }>();
    
    // ICU bed totals
    const icuBedsSql = `
      SELECT 
        SUM(CASE WHEN report_status = 'reported' THEN total ELSE 0 END) as total_beds,
        SUM(CASE WHEN report_status = 'reported' THEN vacant ELSE 0 END) as vacant_beds
      FROM current_availability a
      WHERE a.resource_type = 'icu_bed'
        AND a.report_status = 'reported'
        ${demoWhere}
    `;
    
    const icuBedsResult = await c.env.DB.prepare(icuBedsSql).first<{
      total_beds: number | null;
      vacant_beds: number | null;
    }>();
    
    return successResponse(c, {
      total_hospitals: totalHospitals,
      hospitals_with_fresh_data: freshHospitals,
      stale_data_count: staleCount,
      general_beds: {
        total: generalBedsResult?.total_beds || 0,
        vacant: generalBedsResult?.vacant_beds || 0,
      },
      icu_beds: {
        total: icuBedsResult?.total_beds || 0,
        vacant: icuBedsResult?.vacant_beds || 0,
      },
    });
  } catch (error: any) {
    console.error('Error fetching dashboard summary:', error);
    return errorResponse(c, 'INTERNAL_ERROR', 'Failed to fetch dashboard summary', 500);
  }
});

export default dashboard;
