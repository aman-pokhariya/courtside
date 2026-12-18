import { Schema, model } from 'mongoose';
import { schemaOptions } from './shared.js';

const educationSchema = new Schema(
  {
    institution: { type: String, required: true, trim: true, maxlength: 120 },
    degree: { type: String, required: true, trim: true, maxlength: 120 },
    startYear: { type: Number, required: true },
    endYear: { type: Number, default: null }, // null means "Present"
    score: { type: String, default: '', trim: true }, // like "8.6 CGPA"
    description: { type: String, default: '' },
  },
  schemaOptions,
);

export const EDUCATION_SORT = { startYear: -1 };

export const Education = model('Education', educationSchema);
