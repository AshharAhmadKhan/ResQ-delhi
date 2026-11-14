import { Hono } from 'hono';
import { corsMiddleware } from './middleware/cors';
import hospitals from './routes/hospitals';
import availability from './routes/availability';
import opd from './routes/opd';
import departments from './routes/departments';
import dashboard from './routes/dashboard';
import admin from './routes/admin';
import queue from './routes/queue';
import { errorResponse } from './lib/response';
import { bodyLimit } from 'hono/body-limit';

type Bindings = {
  DB: D1Database;
  ADMIN_PASSWORD: string;
  JWT_SECRET: string;
  ALLOW_DEMO_DATA?: string;
};

const app = new Hono<{ Bindings: Bindings }>();

// Apply CORS middleware
app.use('*', corsMiddleware);

// Reject oversized admin request bodies (64 KB) with 413
app.use('/api/admin/*', bodyLimit({
  maxSize: 64 * 1024,
  onError: (c) => errorResponse(c, 'PAYLOAD_TOO_LARGE', 'Request body too large', 413),
}));

// Malformed JSON on admin write requests => 400 (before routes parse the body)
app.use('/api/admin/*', async (c, next) => {
  const method = c.req.method;
  if (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') {
    const text = await c.req.raw.clone().text();
    if (text.length > 0) {
      try {
        JSON.parse(text);
      } catch {
        return errorResponse(c, 'BAD_REQUEST', 'Malformed JSON in request body', 400);
      }
    }
  }
  await next();
});

// Health check
app.get('/api/health', (c) => {
  return c.json({
    status: 'ok',
    time: new Date().toISOString()
  });
});

// Public routes
app.route('/api/hospitals', hospitals);
app.route('/api/hospitals/:id/availability', availability);
app.route('/api/hospitals/:id/opd', opd);
app.route('/api/departments', departments);
app.route('/api/dashboard', dashboard);
app.route('/api/queue', queue);

// Admin routes
app.route('/api/admin', admin);

// Consistent JSON for unknown routes and unexpected errors
app.notFound((c) => errorResponse(c, 'NOT_FOUND', 'Route not found', 404));
app.onError((err, c) => {
  console.error('Unhandled error:', err);
  return errorResponse(c, 'INTERNAL_ERROR', 'Internal server error', 500);
});

export default app;
