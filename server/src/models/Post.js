import { Schema, model } from 'mongoose';
import { fileSchema, schemaOptions } from './shared.js';

// A blog post, written in Markdown from the dashboard (Part 13).
const postSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true }, // used in the URL
    summary: { type: String, required: true, trim: true, maxlength: 300 }, // shown on the post card
    content: { type: String, default: '' }, // Markdown
    tags: { type: [String], default: [] },
    coverImage: { type: fileSchema, default: null },
    published: { type: Boolean, default: false }, // drafts stay hidden from visitors
    publishedAt: { type: Date, default: null }, // filled in the first time you publish
    readingMinutes: { type: Number, default: 1 }, // worked out from the content on every save
    views: { type: Number, default: 0 }, // anonymous count, only shown in the dashboard (Part 12)
  },
  schemaOptions,
);

export const POST_SORT = { publishedAt: -1, createdAt: -1 };

export const Post = model('Post', postSchema);
