/**
 * Hospital routes (public)
 */

import { Hono } from 'hono';
import { successResponse, errorResponse } from '../lib/response';
import { hospitalListQuerySchema, idParamSchema, compareQuerySchema } from '../lib/validation';
import { getDemoDataFilter } from '../lib/db-utils';
import { calculateFreshness } from '../lib/freshness';
import { config } from '../config';

type Bindings = {
  DB: D1Database;
  ALLOW_DEMO_DATA?: string;
};

const hospitals = new Hono<{ Bindings: Bindings }>();

// GET /api/hospitals - List hospitals with filters
hospitals.get('/', async (c) => {
  try {
    const query = hospitalListQuerySchema.parse(c.req.query());
    
    let sql = `
      SELECT DISTINCT h.id, h.name, h.short_name, h.category, h.specialty_type,
             h.address, h.phone, h.website
      FROM hospitals h
      WHERE h.is_active = 1
    `;
    
    const params: any[] = [];
    
    // Search filter
    if (query.search) {
      sql += ` AND (h.name LIKE ? OR h.short_name LIKE ?)`;
      const searchPattern = `%${query.search}%`;
      params.push(searchPattern, searchPattern);
    }
    
    // Category filter
    if (query.category) {
      sql += ` AND h.category = ?`;
      params.push(query.category);
    }
    
    // Specialty filter
    if (query.specialty) {
      sql += ` AND h.specialty_type = ?`;
      params.push(query.specialty);
    }
    
    // HasIcu or freshness filters require joining availability
    if (query.hasIcu === 'true' || query.freshness) {
      const demoFilter = getDemoDataFilter(c.env, 'a');
      const demoWhere = demoFilter ? `AND ${demoFilter}` : '';
      
      sql += `
        AND EXISTS (
          SELECT 1 FROM current_availability a
          WHERE a.hospital_id = h.id
            AND a.resource_type = 'icu_bed'
            AND a.report_status = 'reported'
            ${demoWhere}
        )
      `;
      
        // Freshness filter: pick the matching hospital ids first (same
        // calculateFreshness as the response), so count, filter and paging agree.
        if (query.freshness) {
          const idsResult = await c.env.DB.prepare(
            `SELECT a.hospital_id AS id, a.reported_at AS reported_at
             FROM current_availability a
             WHERE a.resource_type = 'icu_bed'
               AND a.report_status = 'reported'
               ${demoWhere}
               AND a.hospital_id IN (SELECT id FROM (${sql}))`
          ).bind(...params).all();
          const freshIds = (idsResult.results || [])
            .filter((r: any) => calculateFreshness(r.reported_at) === query.freshness)
            .map((r: any) => Number(r.id));
          sql += freshIds.length > 0 ? ` AND h.id IN (${freshIds.join(',')})` : ` AND 1 = 0`;
        }
    }
    
    // Get total count
    const countSql = `SELECT COUNT(*) as total FROM (${sql})`;
    const countResult = await c.env.DB.prepare(countSql).bind(...params).first<{ total: number }>();
    const total = countResult?.total || 0;
    
    // Add pagination
    sql += ` ORDER BY h.name COLLATE NOCASE LIMIT ? OFFSET ?`;
    params.push(query.limit, query.offset);
    
    const result = await c.env.DB.prepare(sql).bind(...params).all();
    
    let hospitals = result.results || [];
    
    // Fetch availability for all hospitals in the page (ONE query, no N+1)
    if (hospitals.length > 0) {
      const hospitalIds = hospitals.map((h: any) => h.id).join(',');
      const demoFilter = getDemoDataFilter(c.env, 'a');
      const demoWhere = demoFilter ? `AND ${demoFilter}` : '';
      
      const availSql = `
        SELECT a.hospital_id, a.resource_type, a.report_status, a.vacant, a.total, 
               a.reported_at, a.source_type, a.verification
        FROM current_availability a
        WHERE a.hospital_id IN (${hospitalIds})
          ${demoWhere}
      `;
      
      const availResult = await c.env.DB.prepare(availSql).all();
      
      // Build availability map by hospital_id
      const availMap = new Map<number, any>();
      for (const row of (availResult.results || [])) {
        const hospitalId = (row as any).hospital_id;
        if (!availMap.has(hospitalId)) {
          availMap.set(hospitalId, {});
        }
        const availability = availMap.get(hospitalId);
        const resourceType = (row as any).resource_type;
        
        if ((row as any).report_status === 'reported') {
          availability[resourceType] = {
            status: 'reported',
            vacant: (row as any).vacant,
            total: (row as any).total,
            reported_at: (row as any).reported_at,
            freshness: calculateFreshness((row as any).reported_at),
            source_type: (row as any).source_type,
            verification: (row as any).verification,
          };
        } else {
          availability[resourceType] = {
            status: 'unreported',
            vacant: null,
            total: null,
            reported_at: null,
            freshness: null,
            source_type: (row as any).source_type,
            verification: null,
          };
        }
      }
      
      // Add availability to each hospital
      hospitals = hospitals.map((h: any) => {
        const availability = availMap.get(h.id) || {};
        
        // Ensure all three resource types are present
        const resourceTypes = ['general_bed', 'icu_bed', 'ventilator'];
        for (const resourceType of resourceTypes) {
          if (!availability[resourceType]) {
            availability[resourceType] = {
              status: 'unreported',
              vacant: null,
              total: null,
              reported_at: null,
              freshness: null,
              source_type: null,
              verification: null,
            };
          }
        }
        
        return {
          ...h,
          availability,
        };
      });
      
    }
    
    return successResponse(c, hospitals, {
      total,
      limit: query.limit,
      offset: query.offset,
    });
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return errorResponse(c, 'VALIDATION_ERROR', 'Invalid query parameters', 422, error.errors);
    }
    console.error('Error fetching hospitals:', error);
    return errorResponse(c, 'INTERNAL_ERROR', 'Failed to fetch hospitals', 500);
  }
});

// GET /api/hospitals/compare - Compare hospitals
hospitals.get('/compare', async (c) => {
  try {
    const query = compareQuerySchema.parse(c.req.query());
    const ids = query.ids.split(',').map(id => parseInt(id.trim(), 10));
    
    if (ids.length < 2 || ids.length > 3) {
      return errorResponse(c, 'VALIDATION_ERROR', 'Must provide 2-3 hospital IDs', 422);
    }
    
    const placeholders = ids.map(() => '?').join(',');
    
    // Fetch hospitals
    const hospitalsSql = `
      SELECT id, name, short_name, category, specialty_type, address, phone, website
      FROM hospitals
      WHERE id IN (${placeholders}) AND is_active = 1
    `;
    
    const hospitalsResult = await c.env.DB.prepare(hospitalsSql).bind(...ids).all();
    
    if (!hospitalsResult.results || hospitalsResult.results.length !== ids.length) {
      return errorResponse(c, 'NOT_FOUND', 'One or more hospitals not found', 404);
    }
    
    // Fetch current availability for all resource types
    const demoFilter = getDemoDataFilter(c.env, 'a');
    const demoWhere = demoFilter ? `AND ${demoFilter}` : '';
    
    const availSql = `
      SELECT a.*
      FROM current_availability a
      WHERE a.hospital_id IN (${placeholders})
        ${demoWhere}
    `;
    
    const availResult = await c.env.DB.prepare(availSql).bind(...ids).all();
    
    // Fetch OPD schedules (hospital-wide registration times)
    const opdSql = `
      SELECT hospital_id, day_of_week, registration_start, registration_end
      FROM opd_schedules
      WHERE hospital_id IN (${placeholders})
        AND department_id IS NULL
      ORDER BY day_of_week, registration_start
    `;
    
    const opdResult = await c.env.DB.prepare(opdSql).bind(...ids).all();
    
    // Build comparison data
    const comparison = hospitalsResult.results.map((hospital: any) => {
      const availability = (availResult.results || [])
        .filter((a: any) => a.hospital_id === hospital.id)
        .map((a: any) => ({
          resource_type: a.resource_type,
          report_status: a.report_status,
          total: a.total,
          occupied: a.occupied,
          vacant: a.vacant,
          source_type: a.source_type,
          source_url: a.source_url,
          reported_at: a.reported_at,
          freshness: calculateFreshness(a.reported_at),
        }));
      
      const opdSchedules = (opdResult.results || [])
        .filter((o: any) => o.hospital_id === hospital.id);
      
      return {
        ...hospital,
        availability,
        opd_registration: opdSchedules,
      };
    });
    
    return successResponse(c, comparison);
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return errorResponse(c, 'VALIDATION_ERROR', 'Invalid query parameters', 422, error.errors);
    }
    console.error('Error comparing hospitals:', error);
    return errorResponse(c, 'INTERNAL_ERROR', 'Failed to compare hospitals', 500);
  }
});

// GET /api/hospitals/:id - Get hospital details
hospitals.get('/:id', async (c) => {
  try {
    const { id } = idParamSchema.parse(c.req.param());
    
    // Fetch hospital
    const hospitalSql = `
      SELECT * FROM hospitals WHERE id = ? AND is_active = 1
    `;
    
    const hospital = await c.env.DB.prepare(hospitalSql).bind(id).first();
    
    if (!hospital) {
      return errorResponse(c, 'NOT_FOUND', 'Hospital not found', 404);
    }
    
    // Fetch current availability (all resource types)
    const demoFilter = getDemoDataFilter(c.env, 'a');
    const demoWhere = demoFilter ? `AND ${demoFilter}` : '';
    
    const availSql = `
      SELECT * FROM current_availability a
      WHERE a.hospital_id = ?
        ${demoWhere}
    `;
    
    const availResult = await c.env.DB.prepare(availSql).bind(id).all();
    
    const availability = (availResult.results || []).map((a: any) => ({
      resource_type: a.resource_type,
      report_status: a.report_status,
      total: a.total,
      occupied: a.occupied,
      vacant: a.vacant,
      verification: a.verification,
      verified_at: a.verified_at,
      source_type: a.source_type,
      source_url: a.source_url,
      reported_at: a.reported_at,
      freshness: calculateFreshness(a.reported_at),
      note: a.note,
    }));
    
    // Fetch reference capacity
    const capacitySql = `
      SELECT * FROM capacity_reference WHERE hospital_id = ?
    `;
    
    const capacityResult = await c.env.DB.prepare(capacitySql).bind(id).all();
    
    // Fetch departments with OPD schedules
    const deptSql = `
      SELECT DISTINCT d.id, d.name, d.slug
      FROM departments d
      JOIN opd_schedules o ON d.id = o.department_id
      WHERE o.hospital_id = ?
    `;
    
    const deptResult = await c.env.DB.prepare(deptSql).bind(id).all();
    
    return successResponse(c, {
      ...hospital,
      availability,
      reference_capacity: capacityResult.results || [],
      departments_with_opd: deptResult.results || [],
    });
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return errorResponse(c, 'VALIDATION_ERROR', 'Invalid hospital ID', 422, error.errors);
    }
    console.error('Error fetching hospital:', error);
    return errorResponse(c, 'INTERNAL_ERROR', 'Failed to fetch hospital', 500);
  }
});

export default hospitals;
