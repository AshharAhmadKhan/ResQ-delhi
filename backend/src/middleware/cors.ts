/**
 * CORS middleware
 */

import { Context, Next } from 'hono';
import { config } from '../config';

export async function corsMiddleware(c: Context, next: Next) {
  const origin = c.req.header('Origin');
  
  // Allow configured origins
  if (origin && config.cors.allowedOrigins.includes(origin)) {
    c.header('Access-Control-Allow-Origin', origin);
  }
  
  c.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  c.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  c.header('Access-Control-Max-Age', '86400');
  
  // Handle preflight
  if (c.req.method === 'OPTIONS') {
    return c.text('', 204);
  }
  
  await next();
}
