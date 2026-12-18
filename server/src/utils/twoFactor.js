// Time-based one-time passwords (TOTP), the 6-digit codes in apps like Google
// Authenticator (Part 18). Your phone and the server share a secret. Every 30
// seconds both turn "secret + current time" into the same 6 digits, so a code
// proves you have your phone without sending the secret anywhere.
import crypto from 'node:crypto';
import * as OTPAuth from 'otpauth';

const ISSUER = 'Portfolio Dashboard'; // the name your authenticator app shows
const PERIOD_SECONDS = 30;

export function newTotpSecret() {
  return new OTPAuth.Secret({ size: 20 }).base32; // 160 random bits, the standard size
}

function totp(secret, label = 'admin') {
  return new OTPAuth.TOTP({
    issuer: ISSUER,
    label,
    algorithm: 'SHA1', // what every authenticator app supports
    digits: 6,
    period: PERIOD_SECONDS,
    secret: OTPAuth.Secret.fromBase32(secret),
  });
}

// The otpauth:// link inside the QR code you scan.
export function totpLink(secret, email) {
  return totp(secret, email).toString();
}

// Returns the 30-second "time step" of a valid code, or null.
// window: 1 also accepts the code from just before and after, in case your
// phone's clock is a few seconds off.
export function checkTotp(secret, code) {
  const token = String(code).replace(/\s/g, '');
  if (!/^\d{6}$/.test(token)) return null;
  const now = Date.now(); // read the clock once, so the step can't change halfway through
  const delta = totp(secret).validate({ token, window: 1, timestamp: now });
  if (delta === null) return null;
  return Math.floor(now / 1000 / PERIOD_SECONDS) + delta;
}

// Recovery codes let you in if you lose your phone. Each works once.
// They look like "4f9a-c21e-07bd": 48 random bits, far too many to guess
// with only 5 tries every 15 minutes.
export function newRecoveryCodes(count = 8) {
  return Array.from({ length: count }, () =>
    crypto.randomBytes(6).toString('hex').match(/.{4}/g).join('-'),
  );
}

const normalize = (code) => String(code).toLowerCase().replace(/[^a-f0-9]/g, '');

// Only hashes are stored, like passwords. SHA-256 is enough here because the
// codes are long and random, unlike passwords people choose.
export function hashRecoveryCode(code) {
  return crypto.createHash('sha256').update(normalize(code)).digest('hex');
}

export function looksLikeRecoveryCode(code) {
  return normalize(code).length === 12;
}
