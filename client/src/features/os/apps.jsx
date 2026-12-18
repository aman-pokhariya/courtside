// What appears inside each AmanOS window (Part 20). They read the same data
// as the website, so editing your portfolio in the dashboard updates AmanOS too.
import { useQuery } from '@tanstack/react-query';
import { FiCheck, FiExternalLink, FiFolder, FiGithub, FiMail, FiTrash2 } from 'react-icons/fi';
import { Link } from 'react-router';
import { fetchPost, fetchPosts, fetchProject } from '../../api/public.js';
import Markdown from '../../components/LazyMarkdown.jsx';
import OrbitLoader from '../../components/OrbitLoader.jsx';
import SocialLinks from '../../components/SocialLinks.jsx';
import TechIcon from '../../components/TechIcon.jsx';
import { useTheme } from '../../hooks/useTheme.js';
import { DEFAULT_AVATAR, SKILL_CATEGORIES } from '../../lib/constants.js';
import { formatDateRange, formatDay, formatYearRange } from '../../lib/format.js';
import { avatarImage, coverImage, thumbnailImage } from '../../lib/images.js';
import { setTheme } from '../../lib/theme.js';
import ContactForm from '../../pages/public/components/ContactForm.jsx';
import ChatPanel from '../chat/ChatPanel.jsx';
import { FxSettings } from '../fx/FxPanel.jsx';
import GitHubStats, { GitHubSkeleton, useGithub } from '../github/GitHubStats.jsx';
import Terminal from '../terminal/Terminal.jsx';

const pad = 'p-5 sm:p-6';

function Loading() {
  return (
    <div className="grid h-full min-h-48 place-items-center">
      <OrbitLoader size={44} />
    </div>
  );
}

export function AboutApp({ portfolio, open }) {
  const { profile } = portfolio;
  return (
    <div className={pad}>
      <div className="flex items-center gap-4">
        <img src={profile.avatar?.url ? avatarImage(profile.avatar.url) : DEFAULT_AVATAR} alt="" className="size-20 rounded-2xl border-2 border-accent object-cover object-[50%_20%]" />
        <div>
          <h2 className="font-display text-2xl font-bold text-ink-100">{profile.name}</h2>
          <p className="text-sm text-ink-300">{[profile.headline, profile.pronouns].filter(Boolean).join(' · ')}</p>
          {profile.location && <p className="text-sm text-ink-400">{profile.location}</p>}
        </div>
      </div>
      <div className="mt-5">{profile.bio && <Markdown>{profile.bio}</Markdown>}</div>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <SocialLinks socials={profile.socials} email={profile.email} />
        {profile.resume?.url && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => open('resume')}>
            Open resume.pdf
          </button>
        )}
      </div>
    </div>
  );
}

// Like a file browser: each project is a "file". Double-click (or Enter) opens it.
export function ProjectsApp({ portfolio, open }) {
  const openProject = (project) => open('project', { slug: project.slug, title: project.title });
  return (
    <div className={pad}>
      <p className="mb-4 text-xs text-ink-400">{portfolio.projects.length} items · double-click to open</p>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {portfolio.projects.map((project) => (
          <button
            key={project._id}
            type="button"
            onDoubleClick={() => openProject(project)}
            onKeyDown={(event) => event.key === 'Enter' && openProject(project)}
            className="group rounded-xl p-2 text-left transition hover:bg-white/5 focus:bg-accent/10"
          >
            <div className="grid aspect-video place-items-center overflow-hidden rounded-lg border border-white/10 bg-ink-800">
              {project.coverImage?.url ? (
                <img src={thumbnailImage(project.coverImage.url)} alt="" className="size-full object-cover" />
              ) : (
                <FiFolder className="size-10 text-accent" />
              )}
            </div>
            <p className="mt-2 truncate text-sm font-medium text-ink-100">{project.title}</p>
            <p className="truncate text-xs text-ink-400">{project.techStack?.slice(0, 3).join(', ')}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

export function ProjectApp({ slug }) {
  const project = useQuery({ queryKey: ['project', slug], queryFn: () => fetchProject(slug) });
  if (project.isPending) return <Loading />;
  if (project.isError) return <p className={`${pad} text-sm text-ink-300`}>This project could not be loaded.</p>;
  const { title, summary, techStack = [], liveUrl, githubUrl, description, coverImage: cover } = project.data;
  return (
    <article>
      {cover?.url && <img src={coverImage(cover.url)} alt="" className="aspect-video w-full object-cover" />}
      <div className={pad}>
        <h2 className="font-display text-2xl font-bold text-ink-100">{title}</h2>
        <p className="mt-2 text-ink-300">{summary}</p>
        <ul className="mt-4 flex flex-wrap gap-1.5">
          {techStack.map((tech) => (
            <li key={tech} className="chip">
              <TechIcon name={tech} className="size-3.5 text-accent" /> {tech}
            </li>
          ))}
        </ul>
        <div className="mt-5 flex flex-wrap gap-2">
          {liveUrl && (
            <a href={liveUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary btn-sm">
              <FiExternalLink /> Live demo
            </a>
          )}
          {githubUrl && (
            <a href={githubUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm">
              <FiGithub /> Source code
            </a>
          )}
          <Link to={`/projects/${slug}`} className="btn btn-ghost btn-sm">
            Open the full page
          </Link>
        </div>
        {description && <Markdown className="mt-6">{description}</Markdown>}
      </div>
    </article>
  );
}

export function SkillsApp({ portfolio }) {
  const groups = SKILL_CATEGORIES.map((category) => [category, portfolio.skills.filter((skill) => skill.category === category)]).filter(([, items]) => items.length > 0);
  return (
    <div className={`${pad} space-y-5`}>
      {groups.map(([category, items]) => (
        <div key={category}>
          <h3 className="text-xs font-semibold tracking-wider text-ink-400 uppercase">{category}</h3>
          <ul className="mt-2 flex flex-wrap gap-2">
            {items.map((skill) => (
              <li key={skill._id} className="chip px-3 py-1.5 text-sm">
                <TechIcon name={skill.name} className="size-4 text-accent" /> {skill.name}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function JourneyApp({ portfolio }) {
  const entries = [
    ...portfolio.experiences.map((item) => ({ id: item._id, title: item.role, place: item.organization, when: formatDateRange(item.startDate, item.endDate), points: item.points })),
    ...portfolio.educations.map((item) => ({ id: item._id, title: item.degree, place: item.institution, when: formatYearRange(item.startYear, item.endYear), points: item.description ? [item.description] : [] })),
  ];
  if (entries.length === 0) return <p className={`${pad} text-sm text-ink-400`}>Nothing here yet.</p>;
  return (
    <ol className={`${pad} space-y-4`}>
      {entries.map((entry) => (
        <li key={entry.id} className="rounded-xl border border-white/10 bg-white/5 p-4">
          <p className="font-mono text-xs text-accent-soft">{entry.when}</p>
          <p className="mt-1 font-display font-semibold text-ink-100">{entry.title}</p>
          <p className="text-sm text-ink-300">{entry.place}</p>
          {entry.points.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-200 marker:text-accent">
              {entry.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ol>
  );
}

export function ResumeApp({ portfolio, open }) {
  const url = portfolio.profile.resume?.url;
  if (!url) {
    return (
      <div className={`${pad} text-sm text-ink-300`}>
        <p>No resume has been uploaded yet.</p>
        <button type="button" className="btn btn-ghost btn-sm mt-4" onClick={() => open('contact')}>
          Ask for it instead
        </button>
      </div>
    );
  }
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-end border-b border-white/10 px-3 py-2">
        <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-xs text-accent hover:text-accent-soft">
          <FiExternalLink /> Open in a new tab
        </a>
      </div>
      <iframe src={url} title="Resume" className="min-h-0 w-full flex-1 bg-[#ffffff]" />
    </div>
  );
}

export function TerminalApp({ close, navigateInOs }) {
  return <Terminal onClose={close} onNavigate={navigateInOs} />;
}

export function ChatApp({ portfolio }) {
  if (!portfolio.features?.chat) return <p className={`${pad} text-sm text-ink-400`}>The AI chat isn&apos;t switched on for this site yet.</p>;
  return <ChatPanel firstName={portfolio.profile.name.split(' ')[0]} />;
}

export function BlogApp({ open }) {
  const posts = useQuery({ queryKey: ['posts'], queryFn: fetchPosts });
  if (posts.isPending) return <Loading />;
  if (posts.isError) return <p className={`${pad} text-sm text-ink-300`}>The blog could not be loaded.</p>;
  if (posts.data.length === 0) return <p className={`${pad} text-sm text-ink-400`}>No posts yet.</p>;
  return (
    <ul className={`${pad} space-y-2`}>
      {posts.data.map((post) => (
        <li key={post._id}>
          <button type="button" onClick={() => open('post', { slug: post.slug, title: post.title })} className="w-full rounded-xl border border-white/10 p-4 text-left transition hover:border-accent/50 hover:bg-white/5">
            <p className="font-mono text-xs text-ink-400">{formatDay(post.publishedAt)}</p>
            <p className="mt-1 font-display font-semibold text-ink-100">{post.title}</p>
            <p className="mt-1 text-sm text-ink-300">{post.summary}</p>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function PostApp({ slug }) {
  const post = useQuery({ queryKey: ['post', slug], queryFn: () => fetchPost(slug) });
  if (post.isPending) return <Loading />;
  if (post.isError) return <p className={`${pad} text-sm text-ink-300`}>This post could not be loaded.</p>;
  return (
    <article className={pad}>
      <p className="font-mono text-xs text-ink-400">
        {formatDay(post.data.publishedAt)} · {post.data.readingMinutes} min read
      </p>
      <h2 className="mt-2 font-display text-2xl font-bold text-ink-100">{post.data.title}</h2>
      <Markdown className="mt-5">{post.data.content}</Markdown>
    </article>
  );
}

export function GithubApp() {
  const github = useGithub();
  if (github.isError) return <p className={`${pad} text-sm text-ink-300`}>GitHub stats are not available right now.</p>;
  if (github.isSuccess && !github.data) return <p className={`${pad} text-sm text-ink-400`}>No GitHub link on this profile yet.</p>;
  return <div className={pad}>{github.data ? <GitHubStats stats={github.data} compact /> : <GitHubSkeleton />}</div>;
}

export function ContactApp({ portfolio }) {
  const { profile } = portfolio;
  return (
    <div className={pad}>
      {profile.email && (
        <a href={`mailto:${profile.email}`} className="inline-flex items-center gap-2 font-medium break-all text-accent hover:text-accent-soft">
          <FiMail className="shrink-0" /> {profile.email}
        </a>
      )}
      <SocialLinks socials={profile.socials} className="mt-4" />
      <div className="mt-6 border-t border-white/10 pt-6">
        <ContactForm />
      </div>
    </div>
  );
}

export const WALLPAPERS = {
  sunset: 'The sunset illustration',
  dusk: 'Dusk gradient',
  night: 'Night sky',
};

export function SettingsApp({ wallpaper, setWallpaper }) {
  const theme = useTheme();
  const option = (active, label, onClick) => (
    <button
      key={label}
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm transition ${active ? 'border-accent/60 bg-accent/10 text-ink-100' : 'border-white/10 text-ink-300 hover:bg-white/5'}`}
    >
      {label}
      {active && <FiCheck className="text-accent" />}
    </button>
  );
  return (
    <div className={`${pad} space-y-6`}>
      <div>
        <h3 className="mb-2 text-xs font-semibold tracking-wider text-ink-400 uppercase">Theme</h3>
        <div className="grid grid-cols-2 gap-2">
          {option(theme === 'night', 'Night', () => setTheme('night'))}
          {option(theme === 'day', 'Day', () => setTheme('day'))}
        </div>
      </div>
      <div>
        <h3 className="mb-2 text-xs font-semibold tracking-wider text-ink-400 uppercase">Effects</h3>
        <FxSettings pageOptions={false} />
      </div>
      <div>
        <h3 className="mb-2 text-xs font-semibold tracking-wider text-ink-400 uppercase">Wallpaper</h3>
        <div className="space-y-2">{Object.entries(WALLPAPERS).map(([key, label]) => option(wallpaper === key, label, () => setWallpaper(key)))}</div>
      </div>
      <Link to="/" className="btn btn-ghost btn-sm">
        Back to the website
      </Link>
    </div>
  );
}

export function TrashApp() {
  return (
    <div className={`${pad} grid h-full place-items-center text-center`}>
      <div>
        <FiTrash2 className="mx-auto size-10 text-ink-500" />
        <p className="mt-3 font-display font-semibold text-ink-100">The trash is empty</p>
        <p className="mt-1 text-sm text-ink-400">This site doesn&apos;t keep anything about you. Not even trash.</p>
      </div>
    </div>
  );
}
