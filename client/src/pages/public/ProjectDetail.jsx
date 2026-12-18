import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FiArrowLeft, FiExternalLink, FiGithub, FiStar } from 'react-icons/fi';
import { useParams } from 'react-router';
import { fetchProject } from '../../api/public.js';
import Markdown from '../../components/LazyMarkdown.jsx';
import TechIcon from '../../components/TechIcon.jsx';
import TransitionLink from '../../components/TransitionLink.jsx';
import { useCountView } from '../../hooks/useCountOnce.js';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import { coverImage } from '../../lib/images.js';
import LoadError from './components/LoadError.jsx';
import PageLoader from './components/PageLoader.jsx';
import { CoverPlaceholder } from './components/ProjectCard.jsx';
import { NotFoundContent } from './NotFound.jsx';

export default function ProjectDetail() {
  const { slug } = useParams();
  const queryClient = useQueryClient();
  const portfolio = queryClient.getQueryData(['portfolio']);

  const {
    data: project,
    isPending,
    isError,
    error,
    refetch,
    isPlaceholderData,
  } = useQuery({
    queryKey: ['project', slug],
    queryFn: () => fetchProject(slug),
    // If the home page already loaded, show the card's data instantly while the
    // full write-up loads.
    placeholderData: () => portfolio?.projects?.find((item) => item.slug === slug),
  });

  usePageTitle(project ? `${project.title}${portfolio?.profile ? ` | ${portfolio.profile.name}` : ''}` : 'Project');
  // Part 12: one anonymous view, once the real project (not the placeholder) has loaded.
  useCountView('projects', slug, Boolean(project) && !isPlaceholderData);

  if (isPending) return <PageLoader />;
  if (isError) {
    return error?.response?.status === 404 ? (
      <NotFoundContent title="Project not found" message="This project doesn't exist, or it's hidden right now." />
    ) : (
      <LoadError error={error} onRetry={refetch} title="Couldn't load this project" />
    );
  }

  const { title, summary, techStack = [], liveUrl, githubUrl, featured, description } = project;

  return (
    <article className="container-page pt-28 pb-24">
      <TransitionLink to="/#projects" className="inline-flex items-center gap-2 text-sm text-ink-300 transition hover:text-accent">
        <FiArrowLeft /> All projects
      </TransitionLink>

      <header className="mt-8 max-w-3xl animate-fade-up">
        {featured && (
          <span className="chip border-accent/40 text-accent">
            <FiStar /> Featured project
          </span>
        )}
        {/* Same view-transition-name as the card's title, so it flies here from the card (Part 24). */}
        <h1 className="mt-4 font-display text-4xl font-bold text-ink-100 sm:text-5xl">
          <span className="inline-block" style={{ viewTransitionName: `title-${slug}` }}>
            {title}
          </span>
        </h1>
        <p className="mt-4 text-lg text-ink-300">{summary}</p>

        {techStack.length > 0 && (
          <ul className="mt-6 flex flex-wrap gap-2">
            {techStack.map((tech) => (
              <li key={tech} className="chip px-3.5 py-1.5 text-sm">
                <TechIcon name={tech} className="size-4 text-accent" />
                {tech}
              </li>
            ))}
          </ul>
        )}

        {(liveUrl || githubUrl) && (
          <div className="mt-8 flex flex-wrap gap-3">
            {liveUrl && (
              <a href={liveUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
                <FiExternalLink /> Live demo
              </a>
            )}
            {githubUrl && (
              <a href={githubUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
                <FiGithub /> Source code
              </a>
            )}
          </div>
        )}
      </header>

      {/* The card's picture grows into this one. Without a cover, the card's coloured placeholder does. */}
      <div className="mt-12 aspect-video w-full overflow-hidden rounded-2xl border border-white/10" style={{ viewTransitionName: `cover-${slug}` }}>
        {project.coverImage?.url ? (
          <img src={coverImage(project.coverImage.url)} alt={`Screenshot of ${title}`} className="size-full object-cover" />
        ) : (
          <CoverPlaceholder title={title} />
        )}
      </div>

      <div className="mt-12 max-w-3xl">
        {isPlaceholderData ? (
          <div className="space-y-3" aria-label="Loading the full write-up">
            {[90, 75, 85, 60].map((width) => (
              <div key={width} className="h-4 animate-pulse rounded bg-white/10" style={{ width: `${width}%` }} />
            ))}
          </div>
        ) : description ? (
          <Markdown>{description}</Markdown>
        ) : (
          <p className="text-ink-400">A detailed write-up is coming soon.</p>
        )}
      </div>
    </article>
  );
}
