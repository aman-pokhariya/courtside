// Run by "npm run setup" in the project root.
// Creates server/.env from .env.example and fills in a random JWT_SECRET.
// It never overwrites an existing .env, so your settings are safe.
import crypto from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const envPath = fileURLToPath(new URL('../../.env', import.meta.url));
const examplePath = fileURLToPath(new URL('../../.env.example', import.meta.url));

if (existsSync(envPath)) {
  console.log('\nserver/.env already exists, so it was left unchanged.');
} else {
  const secret = crypto.randomBytes(48).toString('hex');
  const text = readFileSync(examplePath, 'utf8').replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${secret}`);
  writeFileSync(envPath, text);
  console.log('\nCreated server/.env with a random JWT_SECRET.');
  console.log('Next: add your MongoDB connection string to it (guide Part 2).');
}
