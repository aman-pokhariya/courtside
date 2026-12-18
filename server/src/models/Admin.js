import { Schema, model } from 'mongoose';
import { schemaOptions } from './shared.js';

// Exactly one admin exists, created by "npm run create-admin". There is no sign-up route.
const adminSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // select: false means normal queries never return the hash, not even by accident.
    passwordHash: { type: String, required: true, select: false },

    // Two-factor login (Part 18). Every secret is hidden from normal queries too.
    twoFactorEnabled: { type: Boolean, default: false },
    totpSecret: { type: String, default: null, select: false }, // shared with your authenticator app
    totpPendingSecret: { type: String, default: null, select: false }, // during setup, before you confirm a code
    totpLastStep: { type: Number, default: 0, select: false }, // stops the same code being used twice
    recoveryCodeHashes: { type: [String], default: [], select: false }, // one-time backup codes, hashed
  },
  schemaOptions,
);

export const Admin = model('Admin', adminSchema);
