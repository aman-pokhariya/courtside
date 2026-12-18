// Turns off two-factor login for your admin account (Part 18).
// Use it if you lose your phone AND your recovery codes:
//
//   npm run disable-2fa
//
// It needs MONGODB_URI, which only you have, so it's a safe way back in.
// After logging in with your password, turn two-factor login on again.
import { connectDB, disconnectDB } from '../config/db.js';
import { Admin } from '../models/Admin.js';

async function main() {
  const connected = await connectDB();
  if (!connected) {
    console.error('Add MONGODB_URI to server/.env first (guide Part 2).');
    process.exitCode = 1;
    return;
  }

  const result = await Admin.updateMany(
    {},
    { twoFactorEnabled: false, totpSecret: null, totpPendingSecret: null, totpLastStep: 0, recoveryCodeHashes: [] },
  );

  if (result.matchedCount === 0) {
    console.log('There is no admin account yet. Run "npm run create-admin" first.');
    return;
  }
  console.log('Two-factor login is now off. Log in with your password, then turn it on again in Dashboard > Security.');
}

main()
  .catch((error) => {
    console.error(`Could not turn off two-factor login: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => disconnectDB());
