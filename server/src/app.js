// Builds the Express app: middleware first, then routes, then error handling.
// The order of app.use() calls matters, because requests flow through them top to bottom.
import cookieParser from 'cookie-parser';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import { config } from './config/env.js';
import { errorHandler, notFound } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { requireAdmin } from './middleware/requireAdmin.js';
import { requireDb } from './middleware/requireDb.js';
import adminRoutes from './routes/admin.routes.js';
import authRoutes from './routes/auth.routes.js';
import healthRoutes from './routes/health.routes.js';
import publicRoutes from './routes/public.routes.js';

export function createApp() {
  const app = express();

  // Behind Vercel and Render, this lets Express see the visitor's real IP address.
  app.set('trust proxy', config.trustProxy);

  app.use(helmet()); // safe HTTP headers
  if (config.NODE_ENV === 'development') app.use(morgan('dev')); // logs each request in your terminal
  app.use(express.json({ limit: '1mb' })); // reads JSON bodies into req.body
  app.use(cookieParser()); // reads cookies into req.cookies

  app.use('/api/health', healthRoutes);

  app.use('/api', apiLimiter, requireDb);
  app.use('/api/public', publicRoutes); // open to everyone, read only
  app.use('/api/auth', authRoutes); // login, logout, "who am I"
  app.use('/api/admin', requireAdmin, adminRoutes); // everything in here is locked

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
