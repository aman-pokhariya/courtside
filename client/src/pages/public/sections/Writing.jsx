// The latest blog posts on the home page (Part 13).
import { FiArrowRight } from 'react-icons/fi';
import { Link } from 'react-router';
import Reveal from '../../../components/Reveal.jsx';
import PostCard from '../components/PostCard.jsx';
import SectionHeading from '../components/SectionHeading.jsx';

export default function Writing({ posts, postCount }) {
  return (
    <section id="writing" className="container-page py-20 sm:py-24">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeading eyebrow="Writing" title="Notes from the build" description="What I'm learning, written down." />
        {postCount > posts.length && (
          <Reveal className="mb-10">
            <Link to="/blog" className="btn btn-ghost">
              All {postCount} posts <FiArrowRight />
            </Link>
          </Reveal>
        )}
      </div>
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {posts.map((post, index) => (
          <Reveal key={post._id} variant={index % 2 === 0 ? 'left' : 'right'} delay={(index % 3) * 90} className="h-full">
            <PostCard post={post} />
          </Reveal>
        ))}
      </div>
    </section>
  );
}
