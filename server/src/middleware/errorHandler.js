// The last stop for every request.
// Express 5 sends errors thrown in async controllers here automatically,
// so controllers don't need try/catch blocks.
import mongoose from 'mongoose';
import multer from 'multer';
import { config } from '../config/env.js';
import { MAX_UPLOAD_MB } from '../constants.js';
import { HttpError } from '../utils/httpError.js';

// Runs when no route matched the URL.
export function notFound(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

// Express knows this is an error handler because it has 4 parameters.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  // Errors we threw on purpose, like "Project not found".
  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message, ...(err.errors && { errors: err.errors }) });
  }

  // Mongoose schema rules failed, like a missing required field.
  if (err instanceof mongoose.Error.ValidationError) {
    const errors = Object.values(err.errors).map((e) => ({ field: e.path, message: e.message }));
    return res.status(400).json({ message: 'Please fix the highlighted fields', errors });
  }

  // An id in the URL isn't a valid MongoDB id, like /api/admin/projects/abc.
  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({ message: `Invalid ${err.path}: ${err.value}` });
  }

  // A unique field already exists, like two projects with the same slug.
  if (err?.code === 11000) {
    const field = Object.keys(err.keyValue ?? {})[0] ?? 'value';
    return res.status(409).json({
      message: `That ${field} is already used`,
      errors: [{ field, message: `This ${field} is already used` }],
    });
  }

  // Upload problems, like a file that is too big.
  if (err instanceof multer.MulterError) {
    const tooBig = err.code === 'LIMIT_FILE_SIZE';
    return res.status(tooBig ? 413 : 400).json({
      message: tooBig ? `The file is too large. The limit is ${MAX_UPLOAD_MB} MB.` : err.message,
    });
  }

  // The request body wasn't valid JSON, or was too large.
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'The request body is not valid JSON' });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ message: 'The request body is too large' });
  }

  // Anything else is a bug or an outage. Log it, and hide the details from visitors in production.
  console.error('[error]', err);
  res.status(500).json({ message: config.isProd ? 'Something went wrong on the server' : err.message });
}
