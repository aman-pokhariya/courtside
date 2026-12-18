import { Schema, model } from 'mongoose';
import { schemaOptions } from './shared.js';

// A saved copy of data fetched from another service, like your GitHub stats (Part 15).
// It lives in MongoDB rather than in memory because Render's free server forgets
// its memory every time it falls asleep.
const cacheEntrySchema = new Schema(
  {
    key: { type: String, required: true, unique: true }, // like "github:aman-pokhariya"
    value: { type: Schema.Types.Mixed, default: null },
    fetchedAt: { type: Date, required: true },
  },
  schemaOptions,
);

export const CacheEntry = model('CacheEntry', cacheEntrySchema);
