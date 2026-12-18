// One blog post, /blog/:slug (Part 13).
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FiArrowLeft, FiClock } from 'react-icons/fi';
import { useParams } from 'react-router';
import { fetchPost } from '../../api/public.js';
import Markdown from '../../components/LazyMarkdown.jsx';
import TransitionLink from '../../components/TransitionLink.jsx';
import { useCountView } from '../../hooks/useCountOnce.js';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import { formatDay } from '../../lib/format.js';
import { coverImage } from '../../lib/images.js';
import LoadError from './components/LoadError.jsx';
import PageLoader from './components/PageLoader.jsx';
import { NotFoundContent } from './NotFound.jsx';

export default function PostDetail() {
  const { slug } = useParams();
  const queryClient = useQueryClient();
  const portfolio = queryClient.getQueryData(['portfolio']);
  const listed = () => queryClient.getQueryData(['posts'])?.find((post) => post.slug === slug) ?? portfolio?.posts?.find((post) => post.slug === slug);

  const { data: post, isPending, isError, error, refetch, isPlaceholderData } = useQuery({
    queryKey: ['post', slug],
    queryFn: () => fetchPost(slug),
    placeholderData: listed, // show the title straight away if a list already loaded it
  });

  usePageTitle(post ? `${post.title}${portfolio?.profile ? ` | ${portfolio.profile.name}` : ''}` : 'Blog');
  useCountView('posts', slug, Boolean(post) && !isPlaceholderData);

  if (isPending) return <PageLoader />;
  if (isError) {
    return error?.response?.status === 404 ? (
      <NotFoundContent title="Post not found" message="This post doesn't exist, or it isn't published yet." />
    ) : (
      <LoadError error={error} onRetry={refetch} title="Couldn't load this post" />
    );
  }

  return (
    <article className="container-page pt-28 pb-24">
      <div className="mx-auto max-w-3xl">
        <TransitionLink to="/blog" className="inline-flex items-center gap-2 text-sm text-ink-300 transition hover:text-accent">
          <FiArrowLeft /> All posts
        </TransitionLink>

        <header className="mt-8 animate-fade-up">
          <p className="flex flex-wrap items-center gap-3 font-mono text-xs text-ink-400">
            <time dateTime={post.publishedAt}>{formatDay(post.publishedAt)}</time>
            <span className="inline-flex items-center gap-1">
              <FiClock aria-hidden="true" /> {post.readingMinutes} min read
            </span>
          </p>
          <h1 className="mt-3 font-display text-4xl font-bold text-ink-100 sm:text-5xl">
            <span className="inline-block" style={{ viewTransitionName: `post-title-${slug}` }}>
              {post.title}
            </span>
          </h1>
          <p className="mt-4 text-lg text-ink-300">{post.summary}</p>
          {post.tags?.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-2">
              {post.tags.map((tag) => (
                <li key={tag} className="chip">
                  #{tag}
                </li>
              ))}
            </ul>
          )}
        </header>

        {post.coverImage?.url && (
          <img
            src={coverImage(post.coverImage.url)}
            alt=""
            className="mt-10 aspect-video w-full rounded-2xl border border-white/10 object-cover"
            style={{ viewTransitionName: `post-cover-${slug}` }}
          />
        )}

        <div className="mt-10">
          {isPlaceholderData ? (
            <div className="space-y-3" aria-label="Loading the post">
              {[92, 80, 88, 64, 75].map((width) => (
                <div key={width} className="h-4 animate-pulse rounded bg-white/10" style={{ width: `${width}%` }} />
              ))}
            </div>
          ) : (
            <Markdown className="text-[17px]">{post.content}</Markdown>
          )}
        </div>
      </div>
    </article>
  );
}
