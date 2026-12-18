// The blog's own page, /blog (Part 13): every published post, with tag filters.
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { fetchPosts } from '../../api/public.js';
import Reveal from '../../components/Reveal.jsx';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import { usePortfolio } from '../../hooks/usePortfolio.js';
import LoadError from './components/LoadError.jsx';
import PageLoader from './components/PageLoader.jsx';
import PostCard from './components/PostCard.jsx';

export default function Blog() {
  const { data: portfolio } = usePortfolio();
  const posts = useQuery({ queryKey: ['posts'], queryFn: fetchPosts });
  const [tag, setTag] = useState(null);
  usePageTitle(`Blog${portfolio?.profile ? ` | ${portfolio.profile.name}` : ''}`);

  if (posts.isPending) return <PageLoader />;
  if (posts.isError) return <LoadError error={posts.error} onRetry={posts.refetch} title="Couldn't load the blog" />;

  const tags = [...new Set(posts.data.flatMap((post) => post.tags ?? []))].sort();
  const shown = tag ? posts.data.filter((post) => post.tags?.includes(tag)) : posts.data;
  const chipClass = (active) => `chip cursor-pointer px-3.5 py-1.5 text-sm ${active ? 'border-accent/60 bg-accent/15 text-accent' : 'hover:text-ink-100'}`;

  return (
    <div className="container-page pt-28 pb-24">
      <header className="max-w-2xl animate-fade-up">
        <p className="eyebrow">Blog</p>
        <h1 className="mt-3 font-display text-4xl font-bold text-ink-100 sm:text-5xl">Notes from the build</h1>
        <p className="mt-4 text-lg text-ink-300">Things I learned while building projects, written down so I remember them, and maybe so you learn them faster.</p>
      </header>

      {tags.length > 1 && (
        <div className="mt-10 flex flex-wrap gap-2" role="group" aria-label="Filter posts by tag">
          <button type="button" className={chipClass(!tag)} aria-pressed={!tag} onClick={() => setTag(null)}>
            All
          </button>
          {tags.map((name) => (
            <button key={name} type="button" className={chipClass(tag === name)} aria-pressed={tag === name} onClick={() => setTag(tag === name ? null : name)}>
              #{name}
            </button>
          ))}
        </div>
      )}

      {shown.length === 0 ? (
        <p className="mt-12 text-ink-400">No posts yet. Check back soon!</p>
      ) : (
        <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {shown.map((post, index) => (
            <Reveal key={post._id} delay={(index % 3) * 80} className="h-full">
              <PostCard post={post} />
            </Reveal>
          ))}
        </div>
      )}
    </div>
  );
}
