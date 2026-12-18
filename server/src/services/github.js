// Fetches your public GitHub stats (Part 15) and keeps a copy in MongoDB for
// 6 hours. Without a token GitHub allows 60 requests an hour per server, and
// Render shares its servers with other people, so asking GitHub on every page
// view would soon be refused. With the copy, GitHub is asked about 4 times a day.
import { config } from '../config/env.js';
import { CacheEntry } from '../models/CacheEntry.js';

const API = 'https://api.github.com';
const FRESH_FOR_MS = 6 * 60 * 60 * 1000;
const LANGUAGE_REPOS = 12; // languages are measured in your 12 most recently updated repositories
const TOP_LANGUAGES = 6;
const SHOWN_REPOS = 6;

// GitHub usernames: letters, digits and single hyphens, up to 39 characters.
const USERNAME = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;

// "https://github.com/aman-pokhariya" becomes "aman-pokhariya".
export function githubUsernameFrom(link = '') {
  const match = String(link).match(/github\.com\/([^/?#]+)/i);
  return match && USERNAME.test(match[1]) ? match[1] : null;
}

// GITHUB_USERNAME in the server settings wins. Otherwise the link in your profile is used.
export function resolveGithubUsername(profile) {
  if (config.GITHUB_USERNAME && USERNAME.test(config.GITHUB_USERNAME)) return config.GITHUB_USERNAME;
  return githubUsernameFrom(profile?.socials?.github);
}

async function github(path, init = {}) {
  const response = await fetch(`${API}${path}`, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'portfolio-api', // GitHub refuses requests without one
      ...(config.GITHUB_TOKEN && { Authorization: `Bearer ${config.GITHUB_TOKEN}` }),
      ...init.headers,
    },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    const error = new Error(`GitHub answered ${response.status} for ${path}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

// Turns { JavaScript: 300, CSS: 100 } into the top languages with percentages.
function topLanguages(totals) {
  const sum = Object.values(totals).reduce((total, value) => total + value, 0);
  if (sum === 0) return [];
  const sorted = Object.entries(totals).sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, TOP_LANGUAGES).map(([name, value]) => ({ name, percent: (value / sum) * 100 }));
  const rest = sorted.slice(TOP_LANGUAGES).reduce((total, [, value]) => total + value, 0);
  if (rest > 0) top.push({ name: 'Other', percent: (rest / sum) * 100 });
  return top.map((language) => ({ ...language, percent: Math.round(language.percent * 10) / 10 }));
}

// Bytes of code per language, from GitHub's languages endpoint for each repository.
// If those requests fail (for example the hourly limit is used up), fall back to
// counting each repository's main language instead.
async function measureLanguages(repos) {
  const results = await Promise.allSettled(repos.slice(0, LANGUAGE_REPOS).map((repo) => github(`/repos/${repo.full_name}/languages`)));
  const bytes = {};
  for (const result of results) {
    if (result.status !== 'fulfilled') continue;
    for (const [name, size] of Object.entries(result.value)) bytes[name] = (bytes[name] ?? 0) + size;
  }
  if (Object.keys(bytes).length > 0) return { measuredBy: 'bytes', languages: topLanguages(bytes) };

  const counts = {};
  for (const repo of repos) if (repo.language) counts[repo.language] = (counts[repo.language] ?? 0) + 1;
  return { measuredBy: 'repos', languages: topLanguages(counts) };
}

const CONTRIBUTIONS_QUERY = `query ($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount contributionLevel } }
      }
    }
  }
}`;

const LEVELS = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

// The green squares graph. GitHub only shares it through its GraphQL API,
// which needs a token, so without GITHUB_TOKEN this returns null.
async function fetchContributions(username) {
  if (!config.GITHUB_TOKEN) return null;
  try {
    const result = await github('/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: CONTRIBUTIONS_QUERY, variables: { login: username } }),
    });
    const calendar = result.data?.user?.contributionsCollection?.contributionCalendar;
    if (!calendar) return null;
    const days = calendar.weeks.flatMap((week) => week.contributionDays);
    return {
      total: calendar.totalContributions,
      start: days[0]?.date ?? null, // the date of the first square; the others follow day by day
      days: days.map((day) => [day.contributionCount, LEVELS[day.contributionLevel] ?? 0]),
    };
  } catch (error) {
    console.warn(`[github] Could not load the contribution graph: ${error.message}`);
    return null;
  }
}

async function fetchStats(username) {
  const [user, allRepos] = await Promise.all([
    github(`/users/${username}`),
    github(`/users/${username}/repos?per_page=100&sort=pushed&type=owner`),
  ]);
  const repos = allRepos.filter((repo) => !repo.fork); // forks are other people's code
  const [{ languages, measuredBy }, contributions] = await Promise.all([measureLanguages(repos), fetchContributions(username)]);

  return {
    username: user.login,
    name: user.name,
    avatarUrl: user.avatar_url,
    profileUrl: user.html_url,
    publicRepos: user.public_repos,
    followers: user.followers,
    following: user.following,
    memberSince: user.created_at,
    totalStars: repos.reduce((total, repo) => total + repo.stargazers_count, 0),
    totalForks: repos.reduce((total, repo) => total + repo.forks_count, 0),
    languages,
    languagesMeasuredBy: measuredBy,
    repos: repos
      .filter((repo) => !repo.archived)
      .slice(0, SHOWN_REPOS)
      .map((repo) => ({
        name: repo.name,
        description: repo.description ?? '',
        url: repo.html_url,
        homepage: repo.homepage || '',
        language: repo.language,
        stars: repo.stargazers_count,
        forks: repo.forks_count,
        pushedAt: repo.pushed_at,
        topics: (repo.topics ?? []).slice(0, 4),
      })),
    contributions,
    fetchedAt: new Date().toISOString(),
  };
}

const cacheKey = (username) => `github:${username.toLowerCase()}`;

// If two visitors arrive while GitHub is being asked, both wait for the same answer.
const inFlight = new Map();

export async function getGithubStats(username) {
  const key = cacheKey(username);
  const cached = await CacheEntry.findOne({ key }).lean();
  if (cached && Date.now() - new Date(cached.fetchedAt).getTime() < FRESH_FOR_MS) return cached.value;

  if (!inFlight.has(key)) {
    const request = fetchStats(username)
      .then(async (value) => {
        await CacheEntry.updateOne({ key }, { value, fetchedAt: new Date() }, { upsert: true });
        return value;
      })
      .finally(() => inFlight.delete(key));
    inFlight.set(key, request);
  }

  try {
    return await inFlight.get(key);
  } catch (error) {
    if (cached) return cached.value; // GitHub is down or busy: the older copy is better than nothing
    throw error;
  }
}

// The saved copy only, without asking GitHub. The AI chat uses this (Part 16).
export async function getSavedGithubStats(username) {
  if (!username) return null;
  const cached = await CacheEntry.findOne({ key: cacheKey(username) }).lean();
  return cached?.value ?? null;
}
