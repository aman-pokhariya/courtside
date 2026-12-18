// Login, logout and "who am I". There is deliberately no register function.
import bcrypt from 'bcryptjs';
import { Admin } from '../models/Admin.js';
import {
  clearAuthCookie,
  clearTwoFactorCookie,
  readTwoFactorAdminId,
  setAuthCookie,
  setTwoFactorCookie,
  TWO_FACTOR_COOKIE,
} from '../utils/authCookie.js';
import { HttpError } from '../utils/httpError.js';
import { checkTotp, hashRecoveryCode, looksLikeRecoveryCode } from '../utils/twoFactor.js';

// bcrypt.compare is slow on purpose. When an email doesn't exist we still
// compare against this dummy hash, so a wrong email takes as long as a wrong
// password and an attacker can't time the response to find real emails.
const DUMMY_HASH = bcrypt.hashSync('this-is-not-a-real-password', 12);

// POST /api/auth/login
export async function login(req, res) {
  const { email, password } = req.body;

  const admin = await Admin.findOne({ email }).select('+passwordHash');
  const passwordMatches = await bcrypt.compare(password, admin?.passwordHash ?? DUMMY_HASH);

  // The same message for "no such email" and "wrong password" reveals nothing.
  if (!admin || !passwordMatches) {
    throw new HttpError(401, 'Invalid email or password');
  }

  // Part 18: with two-factor login on, the password alone isn't enough.
  if (admin.twoFactorEnabled) {
    setTwoFactorCookie(res, admin._id);
    return res.json({ twoFactorRequired: true });
  }

  setAuthCookie(res, admin._id);
  res.json({ admin: { email: admin.email } });
}

// Checks a 6-digit code or a recovery code, and saves what it used up.
async function checkSecondFactor(admin, code) {
  if (looksLikeRecoveryCode(code)) {
    const hash = hashRecoveryCode(code);
    if (!admin.recoveryCodeHashes.includes(hash)) return false;
    admin.recoveryCodeHashes = admin.recoveryCodeHashes.filter((saved) => saved !== hash); // each code works once
    await admin.save();
    return true;
  }

  const step = checkTotp(admin.totpSecret, code);
  // A code that was already used (same or older time step) is refused, so a
  // code someone saw over your shoulder can't be replayed.
  if (step === null || step <= admin.totpLastStep) return false;
  admin.totpLastStep = step;
  await admin.save();
  return true;
}

// POST /api/auth/2fa with { code }: the second step of logging in.
export async function verifyTwoFactorLogin(req, res) {
  const adminId = readTwoFactorAdminId(req.cookies?.[TWO_FACTOR_COOKIE]);
  if (!adminId) throw new HttpError(401, 'That took too long. Please log in with your password again.');

  const admin = await Admin.findById(adminId).select('+totpSecret +totpLastStep +recoveryCodeHashes');
  if (!admin?.twoFactorEnabled) throw new HttpError(401, 'Please log in with your password again.');

  if (!(await checkSecondFactor(admin, req.body.code))) {
    throw new HttpError(401, 'That code is not correct. Check your authenticator app and try again.');
  }

  clearTwoFactorCookie(res);
  setAuthCookie(res, admin._id);
  res.json({ admin: { email: admin.email }, recoveryCodesLeft: admin.recoveryCodeHashes.length });
}

// POST /api/auth/logout
export function logout(req, res) {
  clearAuthCookie(res);
  clearTwoFactorCookie(res);
  res.json({ message: 'Logged out' });
}

// GET /api/auth/me (behind requireAdmin). The dashboard calls this on load,
// because JavaScript can't read the httpOnly cookie to find out by itself.
export async function me(req, res) {
  const admin = await Admin.findById(req.adminId).lean();
  if (!admin) {
    clearAuthCookie(res);
    throw new HttpError(401, 'This admin account no longer exists. Please log in again.');
  }
  res.json({ admin: { email: admin.email } });
}
