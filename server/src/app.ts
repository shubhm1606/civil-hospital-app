import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { verifyCsrf } from './middleware/auth.js';
import { errorHandler } from './middleware/errorHandler.js';
import auditRoutes from './routes/auditRoutes.js';
import authRoutes from './routes/authRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import doctorRoutes from './routes/doctorRoutes.js';
import emergencyRoutes from './routes/emergencyRoutes.js';
import eventsRoutes from './routes/eventsRoutes.js';
import ipdRoutes from './routes/ipdRoutes.js';
import opdRoutes from './routes/opdRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import staffRoutes from './routes/staffRoutes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: { action: 'sameorigin' },
    })
  );

  const allowedOrigins = env.corsOrigin
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin) || !env.isProd) {
          callback(null, true);
          return;
        }
        callback(new Error('CORS origin not allowed'));
      },
      credentials: true,
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true, limit: '5mb' }));
  app.use(verifyCsrf);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: true, service: 'hospital-api', timezone: env.timezone });
  });

  // API Routes
  app.use('/api/auth', authRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/opd', opdRoutes);
  app.use('/api/ipd', ipdRoutes);
  app.use('/api/emergency', emergencyRoutes);
  app.use('/api/events', eventsRoutes);
  app.use('/api/doctors', doctorRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/settings', settingsRoutes);
  app.use('/api/staff', staffRoutes);
  app.use('/api/audit', auditRoutes);

  // Unknown API route returns clean JSON 404
  app.use('/api/*', (_req, res) => {
    res.status(404).json({ status: false, message: 'API endpoint not found' });
  });

  // In production, serve built React SPA if present
  if (fs.existsSync(env.clientDistDir)) {
    app.use(express.static(env.clientDistDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ status: false, message: 'API endpoint not found' });
        return;
      }
      res.sendFile(path.join(env.clientDistDir, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
