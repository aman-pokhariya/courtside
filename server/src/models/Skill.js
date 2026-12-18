import { Schema, model } from 'mongoose';
import { SKILL_CATEGORIES } from '../constants.js';
import { schemaOptions } from './shared.js';

const skillSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 40 },
    category: { type: String, enum: SKILL_CATEGORIES, default: 'Other' },
    order: { type: Number, default: 0 },
  },
  schemaOptions,
);

export const SKILL_SORT = { order: 1, name: 1 };

export const Skill = model('Skill', skillSchema);
