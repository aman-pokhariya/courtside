// The dashboard's Security page: turning two-factor login on and off (Part 18).
// Every route here is behind requireAdmin, and the risky ones also ask for
// your password, so a stolen session cookie alone can't switch 2FA off.
import bcrypt from 'bcryptjs';
import QRCode from 'qrcode';
import { Admin } from '../models/Admin.js';
import { HttpError } from '../utils/httpError.js';
import { checkTotp, hashRecoveryCode, newRecoveryCodes, newTotpSecret, totpLink } from '../utils/twoFactor.js';

async function currentAdmin(req, extraFields = '') {
  const admin = await Admin.findById(req.adminId).select(extraFields);
  if (!admin) throw new HttpError(401, 'Please log in again');
  return admin;
}

async function requirePassword(admin, password) {
  if (!(await bcrypt.compare(password, admin.passwordHash))) {
    throw new HttpError(401, 'That password is not correct', [{ field: 'password', message: 'That password is not correct' }]);
  }
}

function issueRecoveryCodes(admin) {
  const codes = newRecoveryCodes();
  admin.recoveryCodeHashes = codes.map(hashRecoveryCode);
  return codes; // shown once, never stored in readable form
}

// GET /api/admin/security
export async function getSecurity(req, res) {
  const admin = await currentAdmin(req, '+recoveryCodeHashes');
  res.json({ twoFactorEnabled: admin.twoFactorEnabled, recoveryCodesLeft: admin.recoveryCodeHashes.length });
}

// POST /api/admin/security/2fa/setup: makes a new secret and its QR code.
// Nothing changes for logins until you confirm a code with /enable.
export async function startTwoFactorSetup(req, res) {
  const admin = await currentAdmin(req);
  if (admin.twoFactorEnabled) throw new HttpError(409, 'Two-factor login is already on.');

  const secret = newTotpSecret();
  admin.totpPendingSecret = secret;
  await admin.save();

  const link = totpLink(secret, admin.email);
  res.json({ secret, qrCode: await QRCode.toDataURL(link, { margin: 1, width: 240 }) });
}

// POST /api/admin/security/2fa/enable with { code }: proves your app is set up correctly.
export async function enableTwoFactor(req, res) {
  const admin = await currentAdmin(req, '+totpPendingSecret');
  if (admin.twoFactorEnabled) throw new HttpError(409, 'Two-factor login is already on.');
  if (!admin.totpPendingSecret) throw new HttpError(400, 'Start the setup first.');

  const step = checkTotp(admin.totpPendingSecret, req.body.code);
  if (step === null) {
    throw new HttpError(400, 'That code is not correct', [{ field: 'code', message: 'That code is not correct. Try the newest one in your app.' }]);
  }

  admin.totpSecret = admin.totpPendingSecret;
  admin.totpPendingSecret = null;
  admin.totpLastStep = step;
  admin.twoFactorEnabled = true;
  const recoveryCodes = issueRecoveryCodes(admin);
  await admin.save();
  res.json({ twoFactorEnabled: true, recoveryCodes });
}

// POST /api/admin/security/2fa/disable with { password }
export async function disableTwoFactor(req, res) {
  const admin = await currentAdmin(req, '+passwordHash');
  await requirePassword(admin, req.body.password);

  admin.twoFactorEnabled = false;
  admin.totpSecret = null;
  admin.totpPendingSecret = null;
  admin.totpLastStep = 0;
  admin.recoveryCodeHashes = [];
  await admin.save();
  res.json({ twoFactorEnabled: false });
}

// POST /api/admin/security/recovery-codes with { password }: replaces all recovery codes.
export async function regenerateRecoveryCodes(req, res) {
  const admin = await currentAdmin(req, '+passwordHash');
  if (!admin.twoFactorEnabled) throw new HttpError(400, 'Turn on two-factor login first.');
  await requirePassword(admin, req.body.password);

  const recoveryCodes = issueRecoveryCodes(admin);
  await admin.save();
  res.json({ recoveryCodes });
}
