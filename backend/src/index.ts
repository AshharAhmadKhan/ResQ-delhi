import { Hono } from 'hono';
import { corsMiddleware } from './middleware/cors';
import hospitals from './routes/hospitals';
import availability from './routes/availability';
import opd from './routes/opd';
import departments from './routes/departments';
import dashboard from './routes/dashboard';
import admin from './routes/admin';
import queue from './routes/queue';

type Bindings = {
  DB: D1Database;
  ADMIN_PASSWORD: string;
  JWT_SECRET: string;
  ALLOW_DEMO_DATA?: string;
};

const app = new Hono<{ Bindings: Bindings }>();

// Apply CORS middleware
app.use('*', corsMiddleware);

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

export default app;
