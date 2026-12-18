import { Schema, model } from 'mongoose';
import { fileSchema, schemaOptions } from './shared.js';

const socialsSchema = new Schema(
  {
    github: { type: String, default: '' },
    linkedin: { type: String, default: '' },
    instagram: { type: String, default: '' },
    x: { type: String, default: '' },
    leetcode: { type: String, default: '' },
    website: { type: String, default: '' },
  },
  { _id: false },
);

// Only one profile document exists. It powers the hero, about and contact sections.
const profileSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    headline: { type: String, default: '', trim: true, maxlength: 120 },
    pronouns: { type: String, default: '', trim: true, maxlength: 30 }, // like "she/her", used by the AI chat too
    roles: { type: [String], default: [] }, // the typing animation in the hero
    bio: { type: String, default: '' }, // Markdown
    location: { type: String, default: '', trim: true },
    email: { type: String, default: '', trim: true, lowercase: true }, // public contact email
    openToWork: { type: Boolean, default: false },
    avatar: { type: fileSchema, default: null },
    resume: { type: fileSchema, default: null },
    socials: { type: socialsSchema, default: () => ({}) },
  },
  schemaOptions,
);

export const Profile = model('Profile', profileSchema);
