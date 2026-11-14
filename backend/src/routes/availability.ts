/**
 * Availability routes (public)
 */

import { Hono } from 'hono';
import { successResponse, errorResponse } from '../lib/response';
import { idParamSchema, availabilityHistoryQuerySchema } from '../lib/validation';
import { getDemoDataFilter } from '../lib/db-utils';
import { calculateFreshness } from '../lib/freshness';

type Bindings = {
  DB: D1Database;
  ALLOW_DEMO_DATA?: string;
};

const availability = new Hono<{ Bindings: Bindings }>();

// GET /api/hospitals/:id/availability - Current availability
availability.get('/', async (c) => {
  try {
    const { id } = idParamSchema.parse(c.req.param());
    
    // Check hospital exists
    const hospitalCheck = await c.env.DB.prepare(
      'SELECT id FROM hospitals WHERE id = ? AND is_active = 1'
    ).bind(id).first();
    
    if (!hospitalCheck) {
      return errorResponse(c, 'NOT_FOUND', 'Hospital not found', 404);
    }
    
    const demoFilter = getDemoDataFilter(c.env, 'a');
    const demoWhere = demoFilter ? `AND ${demoFilter}` : '';
    
    const sql = `
      SELECT * FROM current_availability a
      WHERE a.hospital_id = ?
        ${demoWhere}
    `;
    
    const result = await c.env.DB.prepare(sql).bind(id).all();
    
    const availabilityData = (result.results || []).map((a: any) => ({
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
      recorded_at: a.recorded_at,
      freshness: calculateFreshness(a.reported_at),
      note: a.note,
    }));
    
    return successResponse(c, availabilityData);
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return errorResponse(c, 'VALIDATION_ERROR', 'Invalid hospital ID', 422, error.errors);
    }
    console.error('Error fetching availability:', error);
    return errorResponse(c, 'INTERNAL_ERROR', 'Failed to fetch availability', 500);
  }
});

// GET /api/hospitals/:id/availability/history - Availability history
availability.get('/history', async (c) => {
  try {
    const { id } = idParamSchema.parse(c.req.param());
    const query = availabilityHistoryQuerySchema.parse(c.req.query());
    
    // Check hospital exists
    const hospitalCheck = await c.env.DB.prepare(
      'SELECT id FROM hospitals WHERE id = ? AND is_active = 1'
    ).bind(id).first();
    
    if (!hospitalCheck) {
      return errorResponse(c, 'NOT_FOUND', 'Hospital not found', 404);
    }
    
    const demoFilter = getDemoDataFilter(c.env, 'a');
    const demoWhere = demoFilter ? `AND ${demoFilter}` : '';
    
    let sql = `
      SELECT a.*
      FROM availability_records a
      WHERE a.hospital_id = ?
        ${demoWhere}
    `;
    
    const params: any[] = [id];
    
    if (query.resourceType) {
      sql += ` AND a.resource_type = ?`;
      params.push(query.resourceType);
    }
    
    if (query.from) {
      sql += ` AND a.reported_at >= ?`;
      params.push(query.from);
    }
    
    if (query.to) {
      sql += ` AND a.reported_at <= ?`;
      params.push(query.to);
    }
    
    sql += ` ORDER BY a.reported_at DESC, a.id DESC LIMIT ?`;
    params.push(query.limit);
    
    const result = await c.env.DB.prepare(sql).bind(...params).all();
    
    const history = (result.results || []).map((a: any) => ({
      id: a.id,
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
      recorded_at: a.recorded_at,
      freshness: calculateFreshness(a.reported_at),
      note: a.note,
    }));
    
    return successResponse(c, history);
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return errorResponse(c, 'VALIDATION_ERROR', 'Invalid parameters', 422, error.errors);
    }
    console.error('Error fetching availability history:', error);
    return errorResponse(c, 'INTERNAL_ERROR', 'Failed to fetch availability history', 500);
  }
});

export default availability;
