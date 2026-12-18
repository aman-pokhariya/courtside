// Everything about the login cookies lives here, so login, logout and the
// requireAdmin lock always agree on their names and settings.
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';

export const AUTH_COOKIE = 'portfolio_session';
export const SESSION_DAYS = 7;

// Part 18: after a correct password, an admin with two-factor login gets this
// short-lived cookie instead. It only allows the next step: entering the code.
export const TWO_FACTOR_COOKIE = 'portfolio_2fa';
const TWO_FACTOR_MINUTES = 5;

// The "audience" claim says what a token is for. Both cookies are signed with
// the same JWT_SECRET, so without it a half-finished 2FA token could be pasted
// into the session cookie to skip the code.
const SESSION_AUDIENCE = 'admin-session';
const TWO_FACTOR_AUDIENCE = 'admin-2fa';

function cookieOptions(path = '/') {
  return {
    httpOnly: true, // JavaScript in the browser can never read it
    secure: config.isProd, // only sent over HTTPS in production
    sameSite: 'strict', // never sent with requests that start on other websites
    path,
  };
}

function sign(adminId, audience, expiresIn) {
  return jwt.sign({ sub: String(adminId) }, config.JWT_SECRET, { algorithm: 'HS256', audience, expiresIn });
}

// Returns the admin id inside a valid token for that audience, or null if the token is missing, fake, expired or meant for something else.
function verify(token, audience) {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'], audience });
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

export function setAuthCookie(res, adminId) {
  // The token says "this is admin <id>" and is signed with JWT_SECRET, so it can't be faked.
  const token = sign(adminId, SESSION_AUDIENCE, `${SESSION_DAYS}d`);
  res.cookie(AUTH_COOKIE, token, { ...cookieOptions(), maxAge: SESSION_DAYS * 24 * 60 * 60 * 1000 });
}

export function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE, cookieOptions());
}

export function readAdminId(token) {
  return verify(token, SESSION_AUDIENCE);
}

// The 2FA cookie is only sent to /api/auth, the one place that needs it.
export function setTwoFactorCookie(res, adminId) {
  const token = sign(adminId, TWO_FACTOR_AUDIENCE, `${TWO_FACTOR_MINUTES}m`);
  res.cookie(TWO_FACTOR_COOKIE, token, { ...cookieOptions('/api/auth'), maxAge: TWO_FACTOR_MINUTES * 60 * 1000 });
}

export function clearTwoFactorCookie(res) {
  res.clearCookie(TWO_FACTOR_COOKIE, cookieOptions('/api/auth'));
}

export function readTwoFactorAdminId(token) {
  return verify(token, TWO_FACTOR_AUDIENCE);
}
