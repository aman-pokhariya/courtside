import { Schema, model } from 'mongoose';
import { fileSchema, schemaOptions } from './shared.js';

const certificateSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 150 },
    issuer: { type: String, required: true, trim: true, maxlength: 100 },
    date: { type: Date, default: null },
    credentialUrl: { type: String, default: '' },
    image: { type: fileSchema, default: null },
  },
  schemaOptions,
);

export const CERTIFICATE_SORT = { date: -1, createdAt: -1 };

export const Certificate = model('Certificate', certificateSchema);
