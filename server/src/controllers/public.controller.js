// Read-only data for visitors. No login needed, and nothing is ever written here.
import { config } from '../config/env.js';
import { Certificate, CERTIFICATE_SORT } from '../models/Certificate.js';
import { Education, EDUCATION_SORT } from '../models/Education.js';
import { Experience, EXPERIENCE_SORT } from '../models/Experience.js';
import { Post, POST_SORT } from '../models/Post.js';
import { Profile } from '../models/Profile.js';
import { Project, PROJECT_SORT } from '../models/Project.js';
import { Skill, SKILL_SORT } from '../models/Skill.js';
import { HttpError } from '../utils/httpError.js';

// Caching rules for public data.
// - Browsers keep a copy but always check for a newer one ("no-cache").
// - Vercel's CDN keeps a copy for 60 seconds, and when that copy is older it can
//   still serve it for up to a day while it fetches a fresh one in the background.
//   Visitors then never wait for Render's free server to wake up.
// - "?fresh=..." skips the CDN copy. The dashboard adds it right after you edit.
export function setPublicCaching(req, res, maxAgeSeconds = 60) {
  res.set('Cache-Control', 'no-cache');
  res.set('CDN-Cache-Control', req.query.fresh ? 'no-store' : `public, max-age=${maxAgeSeconds}, stale-while-revalidate=86400`);
}

// View counts are private (Part 12), so visitors never receive them.
const PUBLISHED = { published: true };

// GET /api/public/portfolio: everything the home page needs, in one request.
export async function getPortfolio(req, res) {
  // Promise.all runs the queries at the same time instead of one after another.
  const [profile, projects, skills, experiences, educations, certificates, posts, postCount] = await Promise.all([
    Profile.findOne().lean(),
    Project.find(PUBLISHED).sort(PROJECT_SORT).select('-description -views').lean(),
    Skill.find().sort(SKILL_SORT).lean(),
    Experience.find().sort(EXPERIENCE_SORT).lean(),
    Education.find().sort(EDUCATION_SORT).lean(),
    Certificate.find().sort(CERTIFICATE_SORT).lean(),
    Post.find(PUBLISHED).sort(POST_SORT).limit(3).select('-content -views').lean(),
    Post.countDocuments(PUBLISHED),
  ]);

  setPublicCaching(req, res);
  res.json({
    profile,
    projects,
    skills,
    experiences,
    educations,
    certificates,
    posts,
    postCount,
    // Lets the website hide features that aren't set up yet, like the AI chat before you add its key.
    features: { chat: config.chatEnabled },
  });
}

// GET /api/public/projects/:slug: one project, including its long description.
export async function getProjectBySlug(req, res) {
  const project = await Project.findOne({ slug: req.params.slug, ...PUBLISHED }).select('-views').lean();
  if (!project) throw new HttpError(404, 'Project not found');

  setPublicCaching(req, res);
  res.json(project);
}

// GET /api/public/posts: every published blog post, without the long content.
export async function getPosts(req, res) {
  const posts = await Post.find(PUBLISHED).sort(POST_SORT).select('-content -views').lean();
  setPublicCaching(req, res);
  res.json(posts);
}

// GET /api/public/posts/:slug: one blog post, including its content.
export async function getPostBySlug(req, res) {
  const post = await Post.findOne({ slug: req.params.slug, ...PUBLISHED }).select('-views').lean();
  if (!post) throw new HttpError(404, 'Post not found');

  setPublicCaching(req, res);
  res.json(post);
}
