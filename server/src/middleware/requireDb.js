import { config } from '../config/env.js';
import { isDbConnected } from '../config/db.js';

// Answers right away with a clear message when MongoDB isn't connected,
// instead of letting the request hang.
export function requireDb(req, res, next) {
  if (isDbConnected()) return next();
  res.status(503).json({
    message: config.isProd
      ? 'The database is unavailable right now. Please try again in a moment.'
      : 'The database is not connected. Add MONGODB_URI to server/.env and restart (guide Part 2).',
  });
}
