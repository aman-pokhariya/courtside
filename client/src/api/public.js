// Calls that visitors make. None of them needs a login.
import { api } from './client.js';

// Vercel's CDN keeps a copy of public data for about a minute (see the server's
// public.controller.js). Right after you edit something in the dashboard, this
// browser asks for "fresh" data for 10 minutes, so you see your change at once.
const FRESH_KEY = 'portfolio:fresh-until';

export function markContentChanged() {
  try {
    localStorage.setItem(FRESH_KEY, String(Date.now() + 10 * 60_000));
  } catch {
    // Some browsers block storage. The site still works, edits just show up a minute later.
  }
}

function freshParams() {
  try {
    const until = Number(localStorage.getItem(FRESH_KEY));
    return until > Date.now() ? { fresh: until } : undefined;
  } catch {
    return undefined;
  }
}

const slugPath = (slug) => encodeURIComponent(slug);

export const fetchPortfolio = () => api.get('/public/portfolio', { params: freshParams() }).then((res) => res.data);

export const fetchProject = (slug) => api.get(`/public/projects/${slugPath(slug)}`, { params: freshParams() }).then((res) => res.data);

// Part 13: the blog
export const fetchPosts = () => api.get('/public/posts', { params: freshParams() }).then((res) => res.data);

export const fetchPost = (slug) => api.get(`/public/posts/${slugPath(slug)}`, { params: freshParams() }).then((res) => res.data);

// Part 15: GitHub stats, or null when the profile has no GitHub link
export const fetchGithub = () => api.get('/public/github').then((res) => res.data);

export const sendContactMessage = (data) => api.post('/public/contact', data).then((res) => res.data);

// Part 16: the AI chat. The whole conversation is sent each time, because the server remembers nothing.
export const askChat = (messages) => api.post('/public/chat', { messages }).then((res) => res.data.reply);

// Part 12: anonymous counters. Failures are ignored on purpose: a lost count must never bother a visitor.
const quietly = (request) => request.then(() => undefined).catch(() => undefined);

export const recordView = (kind, slug) => quietly(api.post(`/public/${kind}/${slugPath(slug)}/view`));

export const recordVisit = () => quietly(api.post('/public/visit'));
