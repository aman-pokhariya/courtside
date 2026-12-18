import { FiArrowRight, FiClock } from 'react-icons/fi';
import TransitionLink from '../../../components/TransitionLink.jsx';
import { formatDay } from '../../../lib/format.js';
import { thumbnailImage } from '../../../lib/images.js';

// One blog post in a list (Part 13).
export default function PostCard({ post }) {
  return (
    <article className="glass group flex h-full flex-col overflow-hidden transition duration-300 hover:-translate-y-1 hover:border-accent/50" data-tilt data-spotlight data-cursor="Read">
      {post.coverImage?.url && (
        <TransitionLink to={`/blog/${post.slug}`} tabIndex={-1} aria-hidden="true" className="block aspect-[16/9] overflow-hidden">
          <img
            src={thumbnailImage(post.coverImage.url)}
            alt=""
            loading="lazy"
            className="size-full object-cover transition duration-500 group-hover:scale-105"
            style={{ viewTransitionName: `post-cover-${post.slug}` }}
          />
        </TransitionLink>
      )}
      <div className="flex flex-1 flex-col p-5">
        <p className="flex items-center gap-3 font-mono text-xs text-ink-400">
          <time dateTime={post.publishedAt}>{formatDay(post.publishedAt)}</time>
          <span className="inline-flex items-center gap-1">
            <FiClock aria-hidden="true" /> {post.readingMinutes} min read
          </span>
        </p>
        <h3 className="mt-2 font-display text-lg font-semibold text-ink-100">
          <TransitionLink to={`/blog/${post.slug}`} className="inline-block transition hover:text-accent" style={{ viewTransitionName: `post-title-${post.slug}` }}>
            {post.title}
          </TransitionLink>
        </h3>
        <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-300">{post.summary}</p>
        {post.tags?.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-1.5">
            {post.tags.map((tag) => (
              <li key={tag} className="chip">
                #{tag}
              </li>
            ))}
          </ul>
        )}
        <TransitionLink to={`/blog/${post.slug}`} className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:text-accent-soft">
          Read post <FiArrowRight />
        </TransitionLink>
      </div>
    </article>
  );
}
