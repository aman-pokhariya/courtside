// Your GitHub activity (Part 15): headline numbers, languages, the
// contribution graph and recently updated repositories. Used by the GitHub
// section on the home page and by AmanOS's GitHub window.
import { useQuery } from '@tanstack/react-query';
import { FiExternalLink, FiGitBranch, FiStar } from 'react-icons/fi';
import { fetchGithub } from '../../api/public.js';
import { timeAgo } from '../../lib/format.js';
import { CountUp } from '../fx/TextFx.jsx';
import ContributionGraph from './ContributionGraph.jsx';
import LanguageBar, { languageColor } from './LanguageBar.jsx';

export function useGithub(enabled = true) {
  return useQuery({ queryKey: ['github'], queryFn: fetchGithub, enabled, staleTime: 10 * 60_000, retry: 1 });
}

// A stat tile: a label, then the number in the same font as the rest of the page.
function Stat({ label, value }) {
  return (
    <div className="glass p-4" data-spotlight>
      <p className="text-sm text-ink-300">{label}</p>
      <p className="mt-1 text-3xl font-semibold text-ink-100">
        <CountUp value={value} />
      </p>
    </div>
  );
}

function RepoCard({ repo, languages }) {
  return (
    <a href={repo.url} target="_blank" rel="noopener noreferrer" className="glass group flex flex-col p-4 transition hover:border-accent/50" data-tilt data-spotlight data-cursor="GitHub">
      <div className="flex items-start justify-between gap-2">
        <p className="font-mono text-sm font-medium break-all text-ink-100 group-hover:text-accent">{repo.name}</p>
        <FiExternalLink className="mt-0.5 shrink-0 text-ink-500 group-hover:text-accent" aria-hidden="true" />
      </div>
      <p className="mt-2 line-clamp-2 flex-1 text-sm text-ink-300">{repo.description || 'No description.'}</p>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-400">
        {repo.language && (
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ background: languageColor(languages, repo.language) }} aria-hidden="true" />
            {repo.language}
          </span>
        )}
        <span className="inline-flex items-center gap-1">
          <FiStar aria-hidden="true" /> {repo.stars}
          <span className="sr-only">stars</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <FiGitBranch aria-hidden="true" /> {repo.forks}
          <span className="sr-only">forks</span>
        </span>
        <span>updated {timeAgo(repo.pushedAt)}</span>
      </div>
    </a>
  );
}

export function GitHubSkeleton() {
  return (
    <div className="space-y-4" aria-label="Loading GitHub stats">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="glass h-24 animate-pulse" />
        ))}
      </div>
      <div className="glass h-40 animate-pulse" />
    </div>
  );
}

export default function GitHubStats({ stats, compact = false }) {
  return (
    <div className="space-y-6">
      <div className={`grid grid-cols-2 gap-4 ${compact ? '' : 'lg:grid-cols-4'}`}>
        <Stat label="Public repositories" value={stats.publicRepos} />
        <Stat label="Stars earned" value={stats.totalStars} />
        <Stat label="Followers" value={stats.followers} />
        {stats.contributions ? <Stat label="Contributions this year" value={stats.contributions.total} /> : <Stat label="Forks of my code" value={stats.totalForks} />}
      </div>

      {stats.contributions && (
        <div className="glass min-w-0 p-5 sm:p-6">
          <ContributionGraph contributions={stats.contributions} />
        </div>
      )}

      <div className={`grid gap-6 ${compact ? '' : 'lg:grid-cols-[1fr_2fr]'}`}>
        {stats.languages.length > 0 && (
          <div className="glass h-fit p-5 sm:p-6">
            <LanguageBar languages={stats.languages} measuredBy={stats.languagesMeasuredBy} />
          </div>
        )}
        {stats.repos.length > 0 && (
          <div>
            <h3 className="mb-3 font-display font-semibold text-ink-100">Recently updated</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              {stats.repos.map((repo) => (
                <RepoCard key={repo.name} repo={repo} languages={stats.languages} />
              ))}
            </div>
          </div>
        )}
      </div>

      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-400">
        <a href={stats.profileUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-accent hover:text-accent-soft">
          View @{stats.username} on GitHub
        </a>
        <span>Updated {timeAgo(stats.fetchedAt)} from GitHub.</span>
      </p>
    </div>
  );
}
