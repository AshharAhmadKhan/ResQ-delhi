/**
 * JWT authentication middleware
 */

import { Context, Next } from 'hono';
import { verifyToken } from '../lib/auth';
import { errorResponse } from '../lib/response';

export async function jwtMiddleware(c: Context, next: Next) {
  const authHeader = c.req.header('Authorization');
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return errorResponse(c, 'UNAUTHORIZED', 'Missing or invalid authorization header', 401);
  }
  
  const token = authHeader.substring(7); // Remove 'Bearer ' prefix
  
  if (!token) {
    return errorResponse(c, 'UNAUTHORIZED', 'Missing token', 401);
  }
  
  const payload = await verifyToken(token, c.env.JWT_SECRET);
  
  if (!payload) {
    return errorResponse(c, 'UNAUTHORIZED', 'Invalid or expired token', 401);
  }
  
  // Store payload in context for use in routes
  c.set('jwtPayload', payload);
  
  await next();
}
