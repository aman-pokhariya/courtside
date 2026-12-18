// Zod schemas: the rules every request body must follow before it reaches
// the database. Zod also removes any field that isn't listed here, so nobody
// can sneak in extra fields like { "isAdmin": true }.
import { z } from 'zod';
import { EXPERIENCE_TYPES, SKILL_CATEGORIES } from '../constants.js';
import { isHttpUrl, isSafeLink } from '../utils/links.js';

const EMAIL_MESSAGE = 'Enter a valid email address';
const isEmail = (value) => z.email().safeParse(value).success;

// ---------- small building blocks ----------

const requiredText = (label, max) =>
  z
    .string({ error: `${label} is required` })
    .trim()
    .min(1, `${label} is required`)
    .max(max, `${label} must be ${max} characters or fewer`);

const optionalText = (label, max) =>
  z.string().trim().max(max, `${label} must be ${max} characters or fewer`).default('');

const email = z
  .string({ error: EMAIL_MESSAGE })
  .trim()
  .toLowerCase()
  .refine(isEmail, EMAIL_MESSAGE);

const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .refine((value) => value === '' || isEmail(value), EMAIL_MESSAGE)
  .default('');

const link = (label) =>
  z
    .string()
    .trim()
    .max(500, `${label} is too long`)
    .refine((value) => value === '' || isSafeLink(value), `${label} must start with https:// or be a path on this site like /demos/page.html`)
    .default('');

const textList = (label, maxItems, maxLength) =>
  z
    .array(z.string().trim().min(1).max(maxLength, `Each ${label} must be ${maxLength} characters or fewer`))
    .max(maxItems, `Add at most ${maxItems} ${label}s`)
    .default([]);

// A file that was uploaded to Cloudinary, or null for "no file".
const file = z
  .object({
    url: z.string().trim().refine(isHttpUrl, 'The file link must start with https://'),
    publicId: z.string().trim().min(1).max(300),
  })
  .nullable()
  .default(null);

const emptyToNull = (value) => (value === '' || value === undefined ? null : value);

const requiredDate = (label) =>
  z.preprocess((value) => (value === null || value === undefined ? '' : value), z.coerce.date({ error: `${label} is required` }));

const optionalDate = z.preprocess(emptyToNull, z.coerce.date({ error: 'Enter a valid date' }).nullable());

const year = (label) =>
  z.coerce
    .number({ error: `${label} must be a year like 2024` })
    .int(`${label} must be a year like 2024`)
    .min(1950, `${label} must be a year like 2024`)
    .max(2100, `${label} must be a year like 2024`);

const optionalYear = (label) => z.preprocess(emptyToNull, year(label).nullable());

const order = z.coerce.number().int().min(-999).max(999).default(0);

// ---------- schemas used by the routes ----------

export const loginSchema = z.object({
  email,
  password: z.string({ error: 'Password is required' }).min(1, 'Password is required').max(200),
});

export const contactSchema = z.object({
  name: requiredText('Name', 80).regex(/^[^\r\n]*$/, 'Name must be on one line'),
  email,
  message: z
    .string({ error: 'Message is required' })
    .trim()
    .min(10, 'Message should be at least 10 characters')
    .max(3000, 'Message must be 3000 characters or fewer'),
  // Honeypot: a hidden field that people never see. Bots fill in every field.
  website: z.string().max(200).default(''),
});

export const profileSchema = z.object({
  name: requiredText('Name', 80),
  headline: optionalText('Headline', 120),
  pronouns: optionalText('Pronouns', 30),
  roles: textList('role', 8, 60),
  bio: optionalText('Bio', 5000),
  location: optionalText('Location', 80),
  email: optionalEmail,
  openToWork: z.boolean().default(false),
  avatar: file,
  resume: file,
  socials: z
    .object({
      github: link('GitHub link'),
      linkedin: link('LinkedIn link'),
      instagram: link('Instagram link'),
      x: link('X link'),
      leetcode: link('LeetCode link'),
      website: link('Website link'),
    })
    .default({ github: '', linkedin: '', instagram: '', x: '', leetcode: '', website: '' }),
});

export const projectSchema = z.object({
  title: requiredText('Title', 100),
  slug: z.string().trim().max(80).default(''), // empty means "make it from the title"
  summary: requiredText('Summary', 300),
  description: optionalText('Description', 20000),
  techStack: textList('technology', 20, 40),
  coverImage: file,
  liveUrl: link('Live link'),
  githubUrl: link('GitHub link'),
  featured: z.boolean().default(false),
  published: z.boolean().default(true),
  order,
  ballTier: z.coerce.number().int().min(1).max(5).default(2),
  ballPrice: z.preprocess(
    emptyToNull,
    z.coerce.number({ error: 'Ball price must be a number' }).int('Ball price must be a whole number').min(0).max(100000).nullable(),
  ),
  ballLabel: optionalText('Ball label', 40),
});

export const skillSchema = z.object({
  name: requiredText('Name', 40),
  category: z.enum(SKILL_CATEGORIES, { error: 'Pick a category from the list' }).default('Other'),
  order,
});

export const experienceSchema = z
  .object({
    role: requiredText('Role', 100),
    organization: requiredText('Organization', 100),
    type: z.enum(EXPERIENCE_TYPES, { error: 'Pick a type from the list' }).default('Internship'),
    location: optionalText('Location', 80),
    startDate: requiredDate('Start date'),
    endDate: optionalDate,
    points: textList('point', 10, 300),
  })
  .refine((data) => !data.endDate || data.endDate >= data.startDate, {
    error: 'End date must be after the start date',
    path: ['endDate'],
  });

export const educationSchema = z
  .object({
    institution: requiredText('Institution', 120),
    degree: requiredText('Degree', 120),
    startYear: year('Start year'),
    endYear: optionalYear('End year'),
    score: optionalText('Score', 40),
    description: optionalText('Description', 1000),
  })
  .refine((data) => data.endYear === null || data.endYear >= data.startYear, {
    error: 'End year must be the same as or after the start year',
    path: ['endYear'],
  });

export const certificateSchema = z.object({
  title: requiredText('Title', 150),
  issuer: requiredText('Issuer', 100),
  date: optionalDate,
  credentialUrl: link('Credential link'),
  image: file,
});

export const postSchema = z.object({
  title: requiredText('Title', 120),
  slug: z.string().trim().max(80).default(''), // empty means "make it from the title"
  summary: requiredText('Summary', 300),
  content: optionalText('Post', 50000),
  tags: textList('tag', 10, 30),
  coverImage: file,
  published: z.boolean().default(false),
  publishedAt: optionalDate, // empty means "now, when you first publish"
});

// ---------- Part 12: drag-and-drop order ----------

const objectId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid id');

// The ids of every item, in the new order you dragged them into.
export const reorderSchema = z.object({
  ids: z.array(objectId).min(1, 'Send at least one id').max(500),
});

// ---------- Part 16: the AI chat ----------

// The whole conversation so far. The browser keeps it, because the server stores nothing.
export const chatSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1, 'Type a question first').max(2000, 'That message is too long'),
      }),
    )
    .min(1)
    .max(12, 'This chat is getting long. Refresh the page to start a new one.')
    // Zod still runs these checks when .min(1) failed, so they must cope with an empty list.
    .refine((messages) => messages[0]?.role === 'user' && messages.at(-1)?.role === 'user', 'The chat must start and end with a question')
    .refine(
      (messages) => messages.filter((message) => message.role === 'user').every((message) => message.content.length <= 500),
      'Questions must be 500 characters or fewer',
    ),
});

// ---------- Part 18: two-factor login ----------

// A 6-digit code from your authenticator app, or one of your recovery codes.
export const twoFactorCodeSchema = z.object({
  code: z
    .string({ error: 'Enter the code' })
    .trim()
    .min(6, 'Enter the 6-digit code')
    .max(20, 'That code is too long'),
});

export const passwordConfirmSchema = z.object({
  password: z.string({ error: 'Enter your password' }).min(1, 'Enter your password').max(200),
});
