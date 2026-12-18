// Multer reads a file from a multipart/form-data request into memory,
// so we can hand it straight to Cloudinary without saving it to disk.
import multer from 'multer';
import { config } from '../config/env.js';
import { MAX_UPLOAD_MB } from '../constants.js';
import { HttpError } from '../utils/httpError.js';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'application/pdf'];

// Stops early with a helpful message if Cloudinary keys are missing.
export function requireCloudinary(req, res, next) {
  if (config.cloudinaryEnabled) return next();
  next(new HttpError(503, 'Uploads are not set up yet. Add your Cloudinary keys to server/.env (guide Part 9).'));
}

// Accepts one file sent in the form field named "file".
export const uploadSingleFile = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
  fileFilter(req, file, callback) {
    if (ALLOWED_TYPES.includes(file.mimetype)) return callback(null, true);
    callback(new HttpError(400, 'Only JPG, PNG, WebP, GIF or AVIF images and PDF files are allowed'));
  },
}).single('file');
