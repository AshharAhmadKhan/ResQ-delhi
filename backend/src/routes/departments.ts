/**
 * Department routes (public)
 */

import { Hono } from 'hono';
import { successResponse, errorResponse } from '../lib/response';

type Bindings = {
  DB: D1Database;
};

const departments = new Hono<{ Bindings: Bindings }>();

// GET /api/departments - List all departments
departments.get('/', async (c) => {
  try {
    const sql = 'SELECT * FROM departments ORDER BY name';
    const result = await c.env.DB.prepare(sql).all();
    
    return successResponse(c, result.results || []);
  } catch (error: any) {
    console.error('Error fetching departments:', error);
    return errorResponse(c, 'INTERNAL_ERROR', 'Failed to fetch departments', 500);
  }
});

export default departments;
