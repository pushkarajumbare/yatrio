import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { apiRouter } from './routes/api.js';
import { logger } from './utils/logger.js';
import { checkGeoapifyHealth } from './services/geoapifyClient.js';

// Load environment variables reliably regardless of working directory
const serverEnvPath = path.resolve(process.cwd(), 'server', '.env');
const localServerEnvPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(serverEnvPath)) {
  dotenv.config({ path: serverEnvPath });
}
if (fs.existsSync(localServerEnvPath)) {
  dotenv.config({ path: localServerEnvPath });
}
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173';

// Middleware
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (like mobile apps, curl, or same-origin)
    if (!origin) return callback(null, true);
    if (origin === CLIENT_ORIGIN || origin.includes('localhost') || origin.includes('127.0.0.1')) {
      return callback(null, true);
    }
    return callback(null, true); // Permissive in dev mode for seamless local evaluation
  },
  credentials: true
}));

app.use(express.json({ limit: '5mb' }));

// Request logger
app.use((req: Request, res: Response, next: NextFunction) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// Mount Routes
app.use('/api', apiRouter);

// Root route
app.get('/', (req: Request, res: Response) => {
  res.json({
    app: 'Yatrio Travel Platform API',
    version: '1.0.0',
    documentation: '/api/health'
  });
});

// Centralized error handling
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  logger.error('Unhandled server error', { status: err?.status, code: err?.code });
  res.status(500).json({
    error: 'Internal server error',
    message: 'An unexpected error occurred'
  });
});

process.on('uncaughtException', (err) => {
  logger.error('CRITICAL: Uncaught Exception intercepted', { name: err?.name, code: (err as any)?.code });
});

process.on('unhandledRejection', (reason) => {
  logger.error('CRITICAL: Unhandled Promise Rejection intercepted', { reasonType: reason instanceof Error ? reason.name : typeof reason });
});

app.listen(PORT, () => {
  console.log(`===============================================`);
  console.log(`  🌟 YATRIO API SERVER RUNNING ON PORT ${PORT} `);
  console.log(`  🔗 Health Check: http://localhost:${PORT}/api/health`);
  console.log(`===============================================`);

  checkGeoapifyHealth().then(diag => {
    logger.info('Geoapify initialization status', {
      configured: diag.configured,
      live: diag.live,
      status: diag.status,
      message: diag.message
    });
  }).catch(err => {
    logger.debug('Geoapify initialization diagnostic error', { err: err?.message });
  });
});
