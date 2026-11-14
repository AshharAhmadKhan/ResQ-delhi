/**
 * Public queue endpoints (GET only)
 */

import { Hono } from 'hono';
import { successResponse, errorResponse } from '../lib/response';
import { calculateWaitTime, calculateWaitTimeForNewToken } from '../lib/queue';
import { getTodayIST } from '../lib/ist';

type Bindings = {
  DB: D1Database;
};

const queue = new Hono<{ Bindings: Bindings }>();

/**
 * GET /api/queue/:hospitalId/:departmentId
 * 
 * Today's queue summary (IST):
 * - waiting count
 * - currently serving token numbers
 * - config (avg_consult_minutes, active_doctors)
 * - estimated_wait_for_new_token_minutes
 * - queue_last_updated
 * - simulated: true
 * 
 * Returns 404 if hospital or department unknown or inactive.
 * Returns 200 with config null if no queue_config exists.
 */
queue.get('/:hospitalId/:departmentId', async (c) => {
  const hospitalId = parseInt(c.req.param('hospitalId'));
  const departmentId = parseInt(c.req.param('departmentId'));

  if (isNaN(hospitalId) || isNaN(departmentId)) {
    return errorResponse(c, 'VALIDATION_ERROR', 'Invalid hospital or department ID', 422);
  }

  const queueDate = getTodayIST();

  // Verify hospital exists and is active
  const hospital = await c.env.DB.prepare(
    'SELECT id, name FROM hospitals WHERE id = ? AND is_active = 1'
  ).bind(hospitalId).first();

  if (!hospital) {
    return errorResponse(c, 'NOT_FOUND', 'Hospital not found or inactive', 404);
  }

  // Verify department exists
  const department = await c.env.DB.prepare(
    'SELECT id, name FROM departments WHERE id = ?'
  ).bind(departmentId).first();

  if (!department) {
    return errorResponse(c, 'NOT_FOUND', 'Department not found', 404);
  }

  // Get queue config (may not exist)
  const config = await c.env.DB.prepare(
    'SELECT avg_consult_minutes, active_doctors, updated_at FROM queue_config WHERE hospital_id = ? AND department_id = ?'
  ).bind(hospitalId, departmentId).first<{
    avg_consult_minutes: number;
    active_doctors: number;
    updated_at: string;
  }>();

  // Get today's tokens for this queue
  const tokensResult = await c.env.DB.prepare(
    `SELECT token_number, status, updated_at 
     FROM tokens 
     WHERE hospital_id = ? AND department_id = ? AND queue_date = ?
     ORDER BY token_number ASC`
  ).bind(hospitalId, departmentId, queueDate).all();

  const tokens = tokensResult.results || [];

  // Count waiting tokens
  const waitingCount = tokens.filter((t: any) => t.status === 'waiting').length;

  // Get currently serving tokens
  const servingTokens = tokens
    .filter((t: any) => t.status === 'serving')
    .map((t: any) => t.token_number);

  // Calculate queue_last_updated (latest updated_at among tokens and config)
  let queueLastUpdated: string | null = null;
  
  const allUpdatedAts = tokens.map((t: any) => t.updated_at);
  if (config?.updated_at) {
    allUpdatedAts.push(config.updated_at);
  }

  if (allUpdatedAts.length > 0) {
    queueLastUpdated = allUpdatedAts.sort().reverse()[0];
  }

  // Calculate estimated wait for a new token
  let estimatedWaitForNewTokenMinutes: number | null = null;

  if (config) {
    const estimate = calculateWaitTimeForNewToken(
      waitingCount,
      config.avg_consult_minutes,
      config.active_doctors
    );
    estimatedWaitForNewTokenMinutes = estimate.estimatedWaitMinutes;
  }

  return successResponse(c, {
    hospitalId,
    hospitalName: hospital.name,
    departmentId,
    departmentName: department.name,
    queueDate,
    waitingCount,
    currentlyServing: servingTokens,
    config: config ? {
      avgConsultMinutes: config.avg_consult_minutes,
      activeDoctors: config.active_doctors,
    } : null,
    estimatedWaitForNewTokenMinutes,
    queueLastUpdated,
    simulated: true,
  });
});

/**
 * GET /api/queue/:hospitalId/:departmentId/tokens/:tokenNumber
 * 
 * Patient lookup:
 * - status
 * - patients ahead (count of waiting tokens with lower token_number)
 * - estimated wait
 * - message
 * - last updated
 * - simulated: true
 * 
 * Returns 404 if token not found.
 */
queue.get('/:hospitalId/:departmentId/tokens/:tokenNumber', async (c) => {
  const hospitalId = parseInt(c.req.param('hospitalId'));
  const departmentId = parseInt(c.req.param('departmentId'));
  const tokenNumber = parseInt(c.req.param('tokenNumber'));

  if (isNaN(hospitalId) || isNaN(departmentId) || isNaN(tokenNumber)) {
    return errorResponse(c, 'VALIDATION_ERROR', 'Invalid parameters', 422);
  }

  const queueDate = getTodayIST();

  // Get the token
  const token = await c.env.DB.prepare(
    `SELECT id, token_number, status, created_at, updated_at
     FROM tokens
     WHERE hospital_id = ? AND department_id = ? AND queue_date = ? AND token_number = ?`
  ).bind(hospitalId, departmentId, queueDate, tokenNumber).first<{
    id: number;
    token_number: number;
    status: string;
    created_at: string;
    updated_at: string;
  }>();

  if (!token) {
    return errorResponse(c, 'NOT_FOUND', 'Token not found', 404);
  }

  // Get queue config
  const config = await c.env.DB.prepare(
    'SELECT avg_consult_minutes, active_doctors FROM queue_config WHERE hospital_id = ? AND department_id = ?'
  ).bind(hospitalId, departmentId).first<{
    avg_consult_minutes: number;
    active_doctors: number;
  }>();

  // Count patients ahead (only waiting tokens with lower token_number)
  const patientsAheadResult = await c.env.DB.prepare(
    `SELECT COUNT(*) as count
     FROM tokens
     WHERE hospital_id = ? AND department_id = ? AND queue_date = ?
       AND status = 'waiting' AND token_number < ?`
  ).bind(hospitalId, departmentId, queueDate, tokenNumber).first<{ count: number }>();

  const patientsAhead = patientsAheadResult?.count || 0;

  // Calculate wait time estimate
  let estimatedWaitMinutes: number | null = null;
  let message: string | null = null;

  if (config) {
    const estimate = calculateWaitTime(
      token.status as any,
      patientsAhead,
      config.avg_consult_minutes,
      config.active_doctors
    );
    estimatedWaitMinutes = estimate.estimatedWaitMinutes;
    message = estimate.message;
  }

  return successResponse(c, {
    tokenNumber: token.token_number,
    status: token.status,
    patientsAhead,
    estimatedWaitMinutes,
    message,
    queueDate,
    createdAt: token.created_at,
    updatedAt: token.updated_at,
    simulated: true,
  });
});

export default queue;
