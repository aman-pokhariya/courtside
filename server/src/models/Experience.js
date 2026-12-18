import { Schema, model } from 'mongoose';
import { EXPERIENCE_TYPES } from '../constants.js';
import { schemaOptions } from './shared.js';

const experienceSchema = new Schema(
  {
    role: { type: String, required: true, trim: true, maxlength: 100 },
    organization: { type: String, required: true, trim: true, maxlength: 100 },
    type: { type: String, enum: EXPERIENCE_TYPES, default: 'Internship' },
    location: { type: String, default: '', trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, default: null }, // null means "Present"
    points: { type: [String], default: [] }, // bullet points
  },
  schemaOptions,
);

export const EXPERIENCE_SORT = { startDate: -1 };

export const Experience = model('Experience', experienceSchema);
