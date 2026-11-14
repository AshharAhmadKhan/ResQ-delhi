/**
 * Admin routes
 */

import { Hono } from 'hono';
import { jwtMiddleware } from '../middleware/jwt';
import { successResponse, errorResponse } from '../lib/response';
import { constantTimeCompare, createToken } from '../lib/auth';
import {
  loginSchema,
  hospitalCreateSchema,
  hospitalUpdateSchema,
  departmentCreateSchema,
  availabilityCreateSchema,
  availabilityUpdateSchema,
  opdScheduleCreateSchema,
  opdScheduleUpdateSchema,
  capacityReferenceSchema,
  idParamSchema,
} from '../lib/validation';

type Bindings = {
  DB: D1Database;
  ADMIN_PASSWORD: string;
  JWT_SECRET: string;
};

const admin = new Hono<{ Bindings: Bindings }>();

// POST /api/admin/login - No JWT required
admin.post('/login', async (c) => {
  try {
    const body = await c.req.json();
    const { password } = loginSchema.parse(body);
    
    // Constant-time comparison
    if (!constantTimeCompare(password, c.env.ADMIN_PASSWORD)) {
      return errorResponse(c, 'UNAUTHORIZED', 'Invalid password', 401);
    }
    
    const { token, expiresAt } = await createToken(c.env);
    
    return successResponse(c, { token, expiresAt });
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return errorResponse(c, 'VALIDATION_ERROR', 'Invalid request body', 422, error.errors);
    }
    console.error('Login error:', error);
    return errorResponse(c, 'INTERNAL_ERROR', 'Login failed', 500);
  }
});

// Apply JWT middleware to all other admin routes
admin.use('/*', jwtMiddleware);

// =============================================================================
// HOSPITALS
// =============================================================================

// POST /api/admin/hospitals - Create hospital
admin.post('/hospitals', async (c) => {
  try {
    const body = await c.req.json();
    const data = hospitalCreateSchema.parse(body);
    
    const sql = `
      INSERT INTO hospitals (
        name, short_name, category, specialty_type, address, pincode,
        phone, website, latitude, longitude, info_source_url, info_verified_on
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    const result = await c.env.DB.prepare(sql)
      .bind(
        data.name,
        data.short_name || null,
        data.category,
        data.specialty_type || 'general',
        data.address || null,
        data.pincode || null,
        data.phone || null,
        data.website || null,
        data.latitude || null,
        data.longitude || null,
        data.info_source_url || null,
        data.info_verified_on || null
      )
      .run();
    
    if (!result.success) {
      return errorResponse(c, 'DATABASE_ERROR', 'Failed to create hospital', 500);
    }
    
    const hospital = await c.env.DB.prepare('SELECT * FROM hospitals WHERE id = ?')
      .bind(result.meta.last_row_id)
      .first();
    
    return successResponse(c, hospital, undefined, 201);
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return errorResponse(c, 'VALIDATION_ERROR', 'Invalid request body', 422, error.errors);
    }
    if (error.message?.includes('UNIQUE constraint failed')) {
      return errorResponse(c, 'CONFLICT', 'Hospital with this name already exists', 409);
    }
    console.error('Create hospital error:', error);
    return errorResponse(c, 'INTERNAL_ERROR', 'Failed to create hospital', 500);
  }
});

// PUT /api/admin/hospitals/:id - Update hospital
admin.put('/hospitals/:id', async (c) => {
  try {
    const { id } = idParamSchema.parse(c.req.param());
    const body = await c.req.json();
    const data = hospitalUpdateSchema.parse(body);
    
    // Check hospital exists
    const existing = await c.env.DB.prepare('SELECT id FROM hospitals WHERE id = ?')
      .bind(id)
      .first();
    
    if (!existing) {
      return errorResponse(c, 'NOT_FOUND', 'Hospital not found', 404);
    }
    
    // Build update query
    const updates: string[] = [];
    const values: any[] = [];
    
    if (data.name !== undefined) {
      updates.push('name = ?');
      values.push(data.name);
    }
    if (data.short_name !== undefined) {
      updates.push('short_name = ?');
      values.push(data.short_name);
    }
    if (data.category !== undefined) {
      updates.push('category = ?');
      values.push(data.category);
    }
    if (data.specialty_type !== undefined) {
      updates.push('specialty_type = ?');
      values.push(data.specialty_type);
    }
    if (data.address !== undefined) {
      updates.push('address = ?');
      values.push(data.address);
    }
    if (data.pincode !== undefined) {
      updates.push('pincode = ?');
      values.push(data.pincode);
    }
    if (data.phone !== undefined) {
      updates.push('phone = ?');
      values.push(data.phone);
    }
    if (data.website !== undefined) {
      updates.push('website = ?');
      values.push(data.website);
    }
    if (data.latitude !== undefined) {
      updates.push('latitude = ?');
      values.push(data.latitude);
    }
    if (data.longitude !== undefined) {
      updates.push('longitude = ?');
      values.push(data.longitude);
    }
    if (data.info_source_url !== undefined) {
      updates.push('info_source_url = ?');
      values.push(data.info_source_url);
    }
    if (data.info_verified_on !== undefined) {
      updates.push('info_verified_on = ?');
      values.push(data.info_verified_on);
    }
    
    // Always update updated_at
    updates.push("updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')");
    values.push(id);
    
    const sql = `UPDATE hospitals SET ${updates.join(', ')} WHERE id = ?`;
    
    await c.env.DB.prepare(sql).bind(...values).run();
    
    const hospital = await c.env.DB.prepare('SELECT * FROM hospitals WHERE id = ?')
      .bind(id)
      .first();
    
    return successResponse(c, hospital);
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return errorResponse(c, 'VALIDATION_ERROR', 'Invalid request body', 422, error.errors);
    }
    console.error('Update hospital error:', error);
    return errorResponse(c, 'INTERNAL_ERROR', 'Failed to update hospital', 500);
  }
});

// DELETE /api/admin/hospitals/:id - Soft delete hospital
admin.delete('/hospitals/:id', async (c) => {
  try {
    const { id } = idParamSchema.parse(c.req.param());
    
    const existing = await c.env.DB.prepare('SELECT id FROM hospitals WHERE id = ?')
      .bind(id)
      .first();
    
    if (!existing) {
      return errorResponse(c, 'NOT_FOUND', 'Hospital not found', 404);
    }
    
    await c.env.DB.prepare(
      "UPDATE hospitals SET is_active = 0, updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?"
    ).bind(id).run();
    
    return c.body(null, 204);
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return errorResponse(c, 'VALIDATION_ERROR', 'Invalid hospital ID', 422, error.errors);
    }
    console.error('Delete hospital error:', error);
    return errorResponse(c, 'INTERNAL_ERROR', 'Failed to delete hospital', 500);
  }
});

// =============================================================================
// AVAILABILITY
// =============================================================================

// POST /api/admin/availability - Create availability record
admin.post('/availability', async (c) => {
  try {
    const body = await c.req.json();
    const data = availabilityCreateSchema.parse(body);
    
    // Compute missing value if two are provided
    let { total, occupied, vacant } = data;
    
    if (data.report_status === 'reported') {
      const provided = [total, occupied, vacant].filter(v => v !== null && v !== undefined);
      
      if (provided.length === 2) {
        if (total !== null && total !== undefined && occupied !== null && occupied !== undefined) {
          vacant = total - occupied;
        } else if (total !== null && total !== undefined && vacant !== null && vacant !== undefined) {
          occupied = total - vacant;
        } else if (occupied !== null && occupied !== undefined && vacant !== null && vacant !== undefined) {
          total = occupied + vacant;
        }
      }
      
      // Validate consistency
      if (total !== null && occupied !== null && vacant !== null) {
        if (vacant !== total - occupied) {
          return errorResponse(c, 'VALIDATION_ERROR', 'Inconsistent values: vacant must equal total - occupied', 422);
        }
        if (occupied > total) {
          return errorResponse(c, 'VALIDATION_ERROR', 'Invalid values: occupied cannot exceed total', 422);
        }
      }
      
      // Check all non-negative
      if ((total !== null && total < 0) || (occupied !== null && occupied < 0) || (vacant !== null && vacant < 0)) {
        return errorResponse(c, 'VALIDATION_ERROR', 'Values must be non-negative', 422);
      }
    } else {
      // Unreported: set all to null
      total = null;
      occupied = null;
      vacant = null;
    }
    
    const sql = `
      INSERT INTO availability_records (
        hospital_id, resource_type, report_status, total, occupied, vacant,
        verification, source_type, source_url, reported_at, note
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    const result = await c.env.DB.prepare(sql)
      .bind(
        data.hospital_id,
        data.resource_type,
        data.report_status,
        total,
        occupied,
        vacant,
        data.verification || 'unverified',
        data.source_type,
        data.source_url || null,
        data.reported_at,
        data.note || null
      )
      .run();
    
    if (!result.success) {
      return errorResponse(c, 'DATABASE_ERROR', 'Failed to create availability record', 500);
    }
    
    const record = await c.env.DB.prepare('SELECT * FROM availability_records WHERE id = ?')
      .bind(result.meta.last_row_id)
      .first();
    
    return successResponse(c, record, undefined, 201);
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return errorResponse(c, 'VALIDATION_ERROR', 'Invalid request body', 422, error.errors);
    }
    console.error('Create availability error:', error);
    return errorResponse(c, 'INTERNAL_ERROR', 'Failed to create availability record', 500);
  }
});

// PATCH /api/admin/availability/:id - Update verification and note only
admin.patch('/availability/:id', async (c) => {
  try {
    const { id } = idParamSchema.parse(c.req.param());
    const body = await c.req.json();
    const data = availabilityUpdateSchema.parse(body);
    
    const existing = await c.env.DB.prepare('SELECT id FROM availability_records WHERE id = ?')
      .bind(id)
      .first();
    
    if (!existing) {
      return errorResponse(c, 'NOT_FOUND', 'Availability record not found', 404);
    }
    
    const updates: string[] = [];
    const values: any[] = [];
    
    if (data.verification !== undefined) {
      updates.push('verification = ?');
      values.push(data.verification);
      
      if (data.verification === 'verified') {
        updates.push("verified_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')");
      }
    }
    
    if (data.note !== undefined) {
      updates.push('note = ?');
      values.push(data.note);
    }
    
    if (updates.length === 0) {
      return errorResponse(c, 'VALIDATION_ERROR', 'No fields to update', 422);
    }
    
    values.push(id);
    const sql = `UPDATE availability_records SET ${updates.join(', ')} WHERE id = ?`;
    
    await c.env.DB.prepare(sql).bind(...values).run();
    
    const record = await c.env.DB.prepare('SELECT * FROM availability_records WHERE id = ?')
      .bind(id)
      .first();
    
    return successResponse(c, record);
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return errorResponse(c, 'VALIDATION_ERROR', 'Invalid request body', 422, error.errors);
    }
    console.error('Update availability error:', error);
    return errorResponse(c, 'INTERNAL_ERROR', 'Failed to update availability record', 500);
  }
});

// DELETE /api/admin/availability/:id - Delete availability record
admin.delete('/availability/:id', async (c) => {
  try {
    const { id } = idParamSchema.parse(c.req.param());
    
    const existing = await c.env.DB.prepare('SELECT id FROM availability_records WHERE id = ?')
      .bind(id)
      .first();
    
    if (!existing) {
      return errorResponse(c, 'NOT_FOUND', 'Availability record not found', 404);
    }
    
    await c.env.DB.prepare('DELETE FROM availability_records WHERE id = ?')
      .bind(id)
      .run();
    
    return c.body(null, 204);
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return errorResponse(c, 'VALIDATION_ERROR', 'Invalid ID', 422, error.errors);
    }
    console.error('Delete availability error:', error);
    return errorResponse(c, 'INTERNAL_ERROR', 'Failed to delete availability record', 500);
  }
});

// =============================================================================
// DEPARTMENTS
// =============================================================================

// POST /api/admin/departments - Create department
admin.post('/departments', async (c) => {
  try {
    const body = await c.req.json();
    const data = departmentCreateSchema.parse(body);
    
    const result = await c.env.DB.prepare('INSERT INTO departments (name, slug) VALUES (?, ?)')
      .bind(data.name, data.slug)
      .run();
    
    if (!result.success) {
      return errorResponse(c, 'DATABASE_ERROR', 'Failed to create department', 500);
    }
    
    const department = await c.env.DB.prepare('SELECT * FROM departments WHERE id = ?')
      .bind(result.meta.last_row_id)
      .first();
    
    return successResponse(c, department, undefined, 201);
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return errorResponse(c, 'VALIDATION_ERROR', 'Invalid request body', 422, error.errors);
    }
    if (error.message?.includes('UNIQUE constraint failed')) {
      return errorResponse(c, 'CONFLICT', 'Department with this name or slug already exists', 409);
    }
    console.error('Create department error:', error);
    return errorResponse(c, 'INTERNAL_ERROR', 'Failed to create department', 500);
  }
});

// =============================================================================
// OPD SCHEDULES
// =============================================================================

// POST /api/admin/opd-schedules - Create OPD schedule
admin.post('/opd-schedules', async (c) => {
  try {
    const body = await c.req.json();
    const data = opdScheduleCreateSchema.parse(body);
    
    const sql = `
      INSERT INTO opd_schedules (
        hospital_id, department_id, clinic_type, day_of_week,
        registration_start, registration_end, notes, source_url, verified_on
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    const result = await c.env.DB.prepare(sql)
      .bind(
        data.hospital_id,
        data.department_id || null,
        data.clinic_type || 'morning',
        data.day_of_week,
        data.registration_start,
        data.registration_end,
        data.notes || null,
        data.source_url,
        data.verified_on
      )
      .run();
    
    if (!result.success) {
      return errorResponse(c, 'DATABASE_ERROR', 'Failed to create OPD schedule', 500);
    }
    
    const schedule = await c.env.DB.prepare('SELECT * FROM opd_schedules WHERE id = ?')
      .bind(result.meta.last_row_id)
      .first();
    
    return successResponse(c, schedule, undefined, 201);
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return errorResponse(c, 'VALIDATION_ERROR', 'Invalid request body', 422, error.errors);
    }
    if (error.message?.includes('UNIQUE constraint failed')) {
      return errorResponse(c, 'CONFLICT', 'OPD schedule already exists for this combination', 409);
    }
    console.error('Create OPD schedule error:', error);
    return errorResponse(c, 'INTERNAL_ERROR', 'Failed to create OPD schedule', 500);
  }
});

// PUT /api/admin/opd-schedules/:id - Update OPD schedule
admin.put('/opd-schedules/:id', async (c) => {
  try {
    const { id } = idParamSchema.parse(c.req.param());
    const body = await c.req.json();
    const data = opdScheduleUpdateSchema.parse(body);
    
    const existing = await c.env.DB.prepare('SELECT id FROM opd_schedules WHERE id = ?')
      .bind(id)
      .first();
    
    if (!existing) {
      return errorResponse(c, 'NOT_FOUND', 'OPD schedule not found', 404);
    }
    
    const updates: string[] = [];
    const values: any[] = [];
    
    if (data.department_id !== undefined) {
      updates.push('department_id = ?');
      values.push(data.department_id);
    }
    if (data.clinic_type !== undefined) {
      updates.push('clinic_type = ?');
      values.push(data.clinic_type);
    }
    if (data.day_of_week !== undefined) {
      updates.push('day_of_week = ?');
      values.push(data.day_of_week);
    }
    if (data.registration_start !== undefined) {
      updates.push('registration_start = ?');
      values.push(data.registration_start);
    }
    if (data.registration_end !== undefined) {
      updates.push('registration_end = ?');
      values.push(data.registration_end);
    }
    if (data.notes !== undefined) {
      updates.push('notes = ?');
      values.push(data.notes);
    }
    if (data.source_url !== undefined) {
      updates.push('source_url = ?');
      values.push(data.source_url);
    }
    if (data.verified_on !== undefined) {
      updates.push('verified_on = ?');
      values.push(data.verified_on);
    }
    
    if (updates.length === 0) {
      return errorResponse(c, 'VALIDATION_ERROR', 'No fields to update', 422);
    }
    
    values.push(id);
    const sql = `UPDATE opd_schedules SET ${updates.join(', ')} WHERE id = ?`;
    
    await c.env.DB.prepare(sql).bind(...values).run();
    
    const schedule = await c.env.DB.prepare('SELECT * FROM opd_schedules WHERE id = ?')
      .bind(id)
      .first();
    
    return successResponse(c, schedule);
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return errorResponse(c, 'VALIDATION_ERROR', 'Invalid request body', 422, error.errors);
    }
    console.error('Update OPD schedule error:', error);
    return errorResponse(c, 'INTERNAL_ERROR', 'Failed to update OPD schedule', 500);
  }
});

// DELETE /api/admin/opd-schedules/:id - Delete OPD schedule
admin.delete('/opd-schedules/:id', async (c) => {
  try {
    const { id } = idParamSchema.parse(c.req.param());
    
    const existing = await c.env.DB.prepare('SELECT id FROM opd_schedules WHERE id = ?')
      .bind(id)
      .first();
    
    if (!existing) {
      return errorResponse(c, 'NOT_FOUND', 'OPD schedule not found', 404);
    }
    
    await c.env.DB.prepare('DELETE FROM opd_schedules WHERE id = ?')
      .bind(id)
      .run();
    
    return c.body(null, 204);
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return errorResponse(c, 'VALIDATION_ERROR', 'Invalid ID', 422, error.errors);
    }
    console.error('Delete OPD schedule error:', error);
    return errorResponse(c, 'INTERNAL_ERROR', 'Failed to delete OPD schedule', 500);
  }
});

// =============================================================================
// CAPACITY REFERENCE
// =============================================================================

// PUT /api/admin/capacity-reference - Upsert capacity reference
admin.put('/capacity-reference', async (c) => {
  try {
    const body = await c.req.json();
    const data = capacityReferenceSchema.parse(body);
    
    // Check if exists
    let existing;
    if (data.hospital_id) {
      existing = await c.env.DB.prepare(
        'SELECT id FROM capacity_reference WHERE hospital_id = ? AND year_label = ?'
      ).bind(data.hospital_id, data.year_label).first();
    } else {
      existing = await c.env.DB.prepare(
        'SELECT id FROM capacity_reference WHERE agency_category = ? AND year_label = ?'
      ).bind(data.agency_category, data.year_label).first();
    }
    
    if (existing) {
      // Update
      const sql = `
        UPDATE capacity_reference
        SET sanctioned_beds = ?, functional_beds = ?, source_url = ?, note = ?
        WHERE id = ?
      `;
      
      await c.env.DB.prepare(sql)
        .bind(
          data.sanctioned_beds,
          data.functional_beds || null,
          data.source_url,
          data.note || null,
          (existing as any).id
        )
        .run();
      
      const record = await c.env.DB.prepare('SELECT * FROM capacity_reference WHERE id = ?')
        .bind((existing as any).id)
        .first();
      
      return successResponse(c, record);
    } else {
      // Insert
      const sql = `
        INSERT INTO capacity_reference (
          hospital_id, agency_category, year_label, sanctioned_beds,
          functional_beds, source_url, note
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `;
      
      const result = await c.env.DB.prepare(sql)
        .bind(
          data.hospital_id || null,
          data.agency_category || null,
          data.year_label,
          data.sanctioned_beds,
          data.functional_beds || null,
          data.source_url,
          data.note || null
        )
        .run();
      
      const record = await c.env.DB.prepare('SELECT * FROM capacity_reference WHERE id = ?')
        .bind(result.meta.last_row_id)
        .first();
      
      return successResponse(c, record, undefined, 201);
    }
  } catch (error: any) {
    if (error.name === 'ZodError') {
      return errorResponse(c, 'VALIDATION_ERROR', 'Invalid request body', 422, error.errors);
    }
    console.error('Upsert capacity reference error:', error);
    return errorResponse(c, 'INTERNAL_ERROR', 'Failed to upsert capacity reference', 500);
  }
});

export default admin;
