// Turns your portfolio into plain text that the AI chat can read (Part 16).
// It's rebuilt at most once a minute, so a busy chat doesn't query MongoDB for
// every question, and edits you make in the dashboard reach the chat within a minute.
import { Certificate, CERTIFICATE_SORT } from '../models/Certificate.js';
import { Education, EDUCATION_SORT } from '../models/Education.js';
import { Experience, EXPERIENCE_SORT } from '../models/Experience.js';
import { Post, POST_SORT } from '../models/Post.js';
import { Profile } from '../models/Profile.js';
import { Project, PROJECT_SORT } from '../models/Project.js';
import { Skill, SKILL_SORT } from '../models/Skill.js';
import { getSavedGithubStats, resolveGithubUsername } from './github.js';

const REBUILD_AFTER_MS = 60_000;
let saved = null;

const monthYear = (date) =>
  date ? new Date(date).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';

const lines = (...parts) => parts.filter(Boolean).join('\n');

function profileText(profile) {
  const links = Object.entries(profile.socials ?? {})
    .filter(([, url]) => url)
    .map(([site, url]) => `${site}: ${url}`);
  return lines(
    `Name: ${profile.name}`,
    profile.pronouns && `Pronouns: ${profile.pronouns}`,
    profile.headline && `Headline: ${profile.headline}`,
    profile.roles?.length && `Roles: ${profile.roles.join(', ')}`,
    profile.location && `Location: ${profile.location}`,
    `Open to work: ${profile.openToWork ? 'yes, open to internships and projects' : 'not actively looking right now'}`,
    profile.email && `Public email: ${profile.email}`,
    profile.resume?.url && `Resume (PDF): ${profile.resume.url}`,
    links.length && `Links: ${links.join(', ')}`,
    'Contact form: the "Contact" section of the home page (/#contact)',
    profile.bio && `Bio:\n${profile.bio}`,
  );
}

function projectText(project) {
  return lines(
    `## ${project.title}${project.featured ? ' (featured)' : ''}`,
    `Page on this site: /projects/${project.slug}`,
    project.techStack?.length && `Tech: ${project.techStack.join(', ')}`,
    `Summary: ${project.summary}`,
    project.liveUrl && `Live demo: ${project.liveUrl}`,
    project.githubUrl && `Source code: ${project.githubUrl}`,
    project.description && `Write-up:\n${project.description}`,
  );
}

function skillsText(skills) {
  const byCategory = {};
  for (const skill of skills) (byCategory[skill.category] ??= []).push(skill.name);
  return Object.entries(byCategory)
    .map(([category, names]) => `${category}: ${names.join(', ')}`)
    .join('\n');
}

function githubText(stats) {
  return lines(
    `Profile: ${stats.profileUrl} (${stats.publicRepos} public repositories, ${stats.totalStars} stars)`,
    stats.languages?.length && `Languages: ${stats.languages.map((language) => `${language.name} ${language.percent}%`).join(', ')}`,
    stats.repos?.length && `Recently updated: ${stats.repos.map((repo) => repo.name).join(', ')}`,
  );
}

async function build() {
  const [profile, projects, skills, experiences, educations, certificates, posts] = await Promise.all([
    Profile.findOne().lean(),
    Project.find({ published: true }).sort(PROJECT_SORT).lean(),
    Skill.find().sort(SKILL_SORT).lean(),
    Experience.find().sort(EXPERIENCE_SORT).lean(),
    Education.find().sort(EDUCATION_SORT).lean(),
    Certificate.find().sort(CERTIFICATE_SORT).lean(),
    Post.find({ published: true }).sort(POST_SORT).select('-content').lean(),
  ]);
  const github = profile ? await getSavedGithubStats(resolveGithubUsername(profile)) : null;

  const sections = [
    profile && `# About\n${profileText(profile)}`,
    projects.length && `# Projects\n${projects.map(projectText).join('\n\n')}`,
    skills.length && `# Skills\n${skillsText(skills)}`,
    experiences.length &&
      `# Experience\n${experiences
        .map((item) =>
          lines(
            `- ${item.role} at ${item.organization} (${item.type}), ${monthYear(item.startDate)} to ${item.endDate ? monthYear(item.endDate) : 'present'}${item.location ? `, ${item.location}` : ''}`,
            ...item.points.map((point) => `  - ${point}`),
          ),
        )
        .join('\n')}`,
    educations.length &&
      `# Education\n${educations
        .map(
          (item) =>
            `- ${item.degree}, ${item.institution}, ${item.startYear} to ${item.endYear ?? 'present'}${item.score ? `, score ${item.score}` : ''}${item.description ? `. ${item.description}` : ''}`,
        )
        .join('\n')}`,
    certificates.length &&
      `# Certificates\n${certificates
        .map((item) => `- ${item.title} from ${item.issuer}${item.date ? `, ${monthYear(item.date)}` : ''}${item.credentialUrl ? ` (${item.credentialUrl})` : ''}`)
        .join('\n')}`,
    posts.length && `# Blog posts\n${posts.map((post) => `- ${post.title} (/blog/${post.slug}), ${monthYear(post.publishedAt)}: ${post.summary}`).join('\n')}`,
    github && `# GitHub\n${githubText(github)}`,
  ];

  return {
    text: sections.filter(Boolean).join('\n\n'),
    name: profile?.name ?? 'the site owner',
    pronouns: profile?.pronouns ?? '',
    email: profile?.email ?? '',
  };
}

export async function getPortfolioContext() {
  if (!saved || Date.now() - saved.builtAt > REBUILD_AFTER_MS) {
    saved = { ...(await build()), builtAt: Date.now() };
  }
  return saved;
}
