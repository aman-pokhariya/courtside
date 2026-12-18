import { Schema, model } from 'mongoose';
import { fileSchema, schemaOptions } from './shared.js';

const projectSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 100 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true }, // used in the URL
    summary: { type: String, required: true, trim: true, maxlength: 300 }, // card text
    description: { type: String, default: '' }, // Markdown for the detail page
    techStack: { type: [String], default: [] },
    coverImage: { type: fileSchema, default: null },
    liveUrl: { type: String, default: '' },
    githubUrl: { type: String, default: '' },
    featured: { type: Boolean, default: false },
    published: { type: Boolean, default: true }, // false hides it from visitors
    order: { type: Number, default: 0 }, // lower numbers show first. Drag and drop in the dashboard sets it (Part 12)
    ballTier: { type: Number, min: 1, max: 5, default: 2 }, // 1 = Street Rubber ($15) ... 5 = MVP Gold ($500)
    ballPrice: { type: Number, min: 0, max: 100000, default: null }, // optional custom price override on the ball rack
    ballLabel: { type: String, default: '', trim: true, maxlength: 40 }, // optional custom tier label override
    views: { type: Number, default: 0 }, // anonymous count, only shown in the dashboard (Part 12)
  },
  schemaOptions,
);

// Your drag-and-drop order decides everything. "featured" only adds a badge and a bigger card.
export const PROJECT_SORT = { order: 1, createdAt: -1 };

export const Project = model('Project', projectSchema);
