/**
 * Authentication utilities
 */

import { sign, verify } from 'hono/jwt';

type Bindings = {
  ADMIN_PASSWORD: string;
  JWT_SECRET: string;
};

/**
 * Constant-time string comparison to prevent timing attacks
 */
export function constantTimeCompare(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false;
  }
  
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  
  return result === 0;
}

/**
 * Create a JWT token with 8 hour expiry
 */
export async function createToken(env: Bindings): Promise<{ token: string; expiresAt: string }> {
  const now = Math.floor(Date.now() / 1000);
  const expiresIn = 8 * 60 * 60; // 8 hours in seconds
  const exp = now + expiresIn;
  
  const payload = {
    sub: 'admin',
    iat: now,
    exp: exp,
  };
  
  const token = await sign(payload, env.JWT_SECRET);
  const expiresAt = new Date(exp * 1000).toISOString();
  
  return { token, expiresAt };
}

/**
 * Verify a JWT token
 */
export async function verifyToken(token: string, secret: string): Promise<any> {
  try {
    const payload = await verify(token, secret, 'HS256');
    
    // Check expiration
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    
    return payload;
  } catch (error) {
    return null;
  }
}
