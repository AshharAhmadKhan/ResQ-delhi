/**
 * OPD schedule routes (public)
 */

import { Hono } from 'hono';
import { successResponse, errorResponse } from '../lib/response';
import { idParamSchema, opdQuerySchema } from '../lib/validation';

type Bindings = {
  DB: D1Database;
};

const opd = new Hono<{ Bindings: Bindings }>();

// GET /api/hospitals/:id/opd - Get OPD schedules
opd.get('/', async (c) => {
  try {
    const { id } = idParamSchema.parse(c.req.param());
    const query = opdQuerySchema.parse(c.req.query());
    
    // Check hospital exists
    const hospitalCheck = await c.env.DB.prepare(
      'SELECT id FROM hospitals WHERE id = ? AND is_active = 1'
    ).bind(id).first();
    
    if (!hospitalCheck) {
      return errorResponse(c, 'NOT_FOUND', 'Hospital not found', 404);
    }
    
    let sql = `
      SELECT o.*, d.name as department_name, d.slug as department_slug
      FROM opd_schedules o
      LEFT JOIN departments d ON o.department_id = d.id
      WHERE o.hospital_id = ?
    `;
    
    const params: any[] = [id];
    
    if (query.day) {
      sql += ` AND o.day_of_week = ?`;
      params.push(query.day);
    }
    
    sql += ` ORDER BY o.day_of_week, o.clinic_type, o.registration_start`;
    
    const result = await c.env.DB.prepare(sql).bind(...params).all();
    
    return successResponse(c, result.results || []);
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return errorResponse(c, 'VALIDATION_ERROR', 'Invalid parameters', 422, error.errors);
    }
    console.error('Error fetching OPD schedules:', error);
    return errorResponse(c, 'INTERNAL_ERROR', 'Failed to fetch OPD schedules', 500);
  }
});

export default opd;
