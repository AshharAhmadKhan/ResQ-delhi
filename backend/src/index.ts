import { Hono } from 'hono';

type Bindings = {
  DB: D1Database;
  ADMIN_PASSWORD: string;
  JWT_SECRET: string;
  ALLOW_DEMO_DATA: string;
};

const app = new Hono<{ Bindings: Bindings }>();

app.get('/api/health', (c) => {
  return c.json({
    status: 'ok',
    time: new Date().toISOString()
  });
});

export default app;
