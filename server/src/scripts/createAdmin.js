// Creates your one admin account, or resets its email and password.
// Reads ADMIN_EMAIL and ADMIN_PASSWORD from server/.env:
//
//   npm run create-admin
//
// Afterwards, delete ADMIN_PASSWORD from server/.env.
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { connectDB, disconnectDB } from '../config/db.js';
import { config } from '../config/env.js';
import { Admin } from '../models/Admin.js';

const input = z.object({
  ADMIN_EMAIL: z
    .string({ error: 'ADMIN_EMAIL is missing' })
    .trim()
    .toLowerCase()
    .refine((value) => z.email().safeParse(value).success, 'ADMIN_EMAIL is not a valid email address'),
  ADMIN_PASSWORD: z
    .string({ error: 'ADMIN_PASSWORD is missing' })
    .min(10, 'ADMIN_PASSWORD must be at least 10 characters long'),
});

async function main() {
  const parsed = input.safeParse({ ADMIN_EMAIL: config.ADMIN_EMAIL, ADMIN_PASSWORD: config.ADMIN_PASSWORD });
  if (!parsed.success) {
    console.error('Fix these lines in server/.env, then run the command again:');
    for (const issue of parsed.error.issues) console.error(`  - ${issue.message}`);
    process.exitCode = 1;
    return;
  }

  const connected = await connectDB();
  if (!connected) {
    console.error('Add MONGODB_URI to server/.env first (guide Part 2).');
    process.exitCode = 1;
    return;
  }

  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = parsed.data;
  // 12 "salt rounds" makes each guess slow for an attacker but still quick for one login.
  const passwordHash = await bcrypt.hash(password, 12);

  const existing = await Admin.findOne();
  if (existing) {
    existing.email = email;
    existing.passwordHash = passwordHash;
    await existing.save();
    console.log(`Updated the admin account. You can now log in as ${email}.`);
  } else {
    await Admin.create({ email, passwordHash });
    console.log(`Created the admin account. You can now log in as ${email}.`);
  }

  console.log('\nNext: delete the ADMIN_PASSWORD line from server/.env so the password is not left in a file.');
}

main()
  .catch((error) => {
    console.error(`Could not create the admin: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => disconnectDB());
