/**
 * Standard response and error formatting
 */

import { Context } from 'hono';

export interface SuccessResponse<T> {
  data: T;
  meta?: Record<string, any>;
}

export interface ErrorResponse {
  error: {
    code: string;
    message: string;
    details?: any[];
  };
}

export function successResponse<T>(c: Context, data: T, meta?: Record<string, any>, status = 200) {
  const response: SuccessResponse<T> = { data };
  if (meta) {
    response.meta = meta;
  }
  return c.json(response, status);
}

export function errorResponse(c: Context, code: string, message: string, status = 400, details?: any[]) {
  const response: ErrorResponse = {
    error: {
      code,
      message,
      ...(details && { details }),
    },
  };
  return c.json(response, status);
}
