import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { pool } from './src/db/index.ts';
import { errorHandler } from './server/lib/errors.ts';
import { authRouter } from './server/routes/auth.ts';
import {
  milestonesRouter,
  productivityRouter,
  projectProductivityRouter,
} from './server/routes/productivity.ts';
import {
  attachmentsRouter,
  columnsRouter,
  labelsRouter,
  projectsRouter,
  subtasksRouter,
  tasksRouter,
  workspaceProjectsRouter,
} from './server/routes/projects.ts';
import { usersRouter } from './server/routes/users.ts';
import { invitationsRouter, workspacesRouter } from './server/routes/workspaces.ts';

dotenv.config();

const app = express();
app.disable('x-powered-by');
// Trust Nginx reverse proxy so X-Forwarded-Proto: https and client IPs resolve accurately.
app.set('trust proxy', 1);

app.use(express.json({ limit: '256kb' }));
app.use(cookieParser());

// Health check endpoint
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({
      status: 'healthy',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    res.status(503).json({
      status: 'unhealthy',
      database: 'disconnected',
      error: err instanceof Error ? err.message : 'Unknown error',
      timestamp: new Date().toISOString(),
    });
  }
});

// API security headers (never set X-Frame-Options because preview runs inside an iframe).
app.use('/api', (_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  next();
});

app.use('/api/auth', authRouter);
app.use('/api/users', usersRouter);
app.use('/api/workspaces', workspacesRouter);
app.use('/api/workspaces', workspaceProjectsRouter);
app.use('/api/projects', projectProductivityRouter);
app.use('/api/projects', projectsRouter);
app.use('/api/columns', columnsRouter);
app.use('/api/tasks', tasksRouter);
app.use('/api/subtasks', subtasksRouter);
app.use('/api/labels', labelsRouter);
app.use('/api/attachments', attachmentsRouter);
app.use('/api/milestones', milestonesRouter);
app.use('/api/invitations', invitationsRouter);
app.use('/api', productivityRouter);

// Return clean JSON 404 for unknown API paths.
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.', code: 'NOT_FOUND' });
});

// Centralized sanitized API error handler.
app.use(errorHandler);

async function startServer() {
  const port = Number(process.env['PORT'] || 3000);

  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Taskora server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Taskora server:', err);
  process.exit(1);
});
