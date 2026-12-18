import { Schema, model } from 'mongoose';
import { schemaOptions } from './shared.js';

// One document per day with anonymous totals, for example { day: "2026-11-01", visits: 42 }.
// It holds numbers only: no IP addresses, no cookies, nothing about who visited (Part 12).
const dailyStatSchema = new Schema(
  {
    day: { type: String, required: true, unique: true }, // "YYYY-MM-DD" in UTC
    visits: { type: Number, default: 0 },
    chatMessages: { type: Number, default: 0 }, // questions the AI chat answered (Part 16)
  },
  schemaOptions,
);

// Today's date as "YYYY-MM-DD" in UTC, so the day changes at the same moment everywhere.
export function todayKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export const DailyStat = model('DailyStat', dailyStatSchema);
