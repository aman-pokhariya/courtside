// GET /api/public/github: your GitHub stats, or null when no GitHub link is set (Part 15).
import { Profile } from '../models/Profile.js';
import { getGithubStats, resolveGithubUsername } from '../services/github.js';
import { HttpError } from '../utils/httpError.js';
import { setPublicCaching } from './public.controller.js';

export async function getGithub(req, res) {
  const profile = await Profile.findOne().select('socials.github').lean();
  const username = resolveGithubUsername(profile);
  if (!username) {
    setPublicCaching(req, res);
    return res.json(null);
  }

  let stats;
  try {
    stats = await getGithubStats(username);
  } catch (error) {
    console.warn(`[github] ${error.message}`);
    if (error.status === 404) throw new HttpError(404, `GitHub has no user called "${username}". Check the GitHub link in your profile.`);
    throw new HttpError(502, 'GitHub stats are not available right now.');
  }

  // Caching headers only on success, so the CDN never keeps a copy of an error.
  setPublicCaching(req, res, 600);
  res.json(stats);
}
