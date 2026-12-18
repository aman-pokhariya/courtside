// Rate limits: how many requests one IP address may make in a time window.
// They slow down password guessing and contact-form spam.
import { rateLimit } from 'express-rate-limit';

const shared = { standardHeaders: 'draft-8', legacyHeaders: false };

// A generous limit for the whole API.
export const apiLimiter = rateLimit({
  ...shared,
  windowMs: 15 * 60 * 1000,
  limit: 300,
  message: { message: 'Too many requests. Please slow down and try again in a few minutes.' },
});

// 5 wrong passwords per 15 minutes. Successful logins don't count.
export const loginLimiter = rateLimit({
  ...shared,
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  message: { message: 'Too many failed login attempts. Please try again in 15 minutes.' },
});

// 5 contact messages per hour.
export const contactLimiter = rateLimit({
  ...shared,
  windowMs: 60 * 60 * 1000,
  limit: 5,
  message: { message: 'You have sent several messages already. Please try again in an hour.' },
});

// Part 18: 5 wrong two-factor codes per 15 minutes. A 6-digit code has a
// million possibilities, so guessing at this speed would take decades.
export const twoFactorLimiter = rateLimit({
  ...shared,
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  message: { message: 'Too many wrong codes. Please try again in 15 minutes.' },
});

// Part 18: actions in the dashboard that ask for your password again.
export const passwordCheckLimiter = rateLimit({
  ...shared,
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  message: { message: 'Too many wrong passwords. Please try again in 15 minutes.' },
});

// Part 12: view and visit counters. Real visitors open a handful of pages.
export const viewLimiter = rateLimit({
  ...shared,
  windowMs: 15 * 60 * 1000,
  limit: 60,
  message: { message: 'Too many requests.' },
});

// Part 16: 15 AI chat questions per 10 minutes for each visitor, on top of the daily limit.
export const chatLimiter = rateLimit({
  ...shared,
  windowMs: 10 * 60 * 1000,
  limit: 15,
  message: { message: "You've asked a lot of questions in a short time. Please wait a few minutes." },
});
