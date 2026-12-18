// The "Gallery" view of Projects (Part 23): a pinned horizontal scroll.
// While you scroll down, the section stays put and the projects slide
// sideways past you, a favourite effect on award-winning sites.
//
// How: the section is made exactly tall enough (screen height + the track's
// extra width). Its inside is sticky, and the scroll progress --p moves the
// track left by up to that extra width. Phones and calm mode get a normal
// sideways swipe list instead.
import { useLayoutEffect, useRef, useState } from 'react';
import { FiArrowRight, FiGrid } from 'react-icons/fi';
import TechIcon from '../../../components/TechIcon.jsx';
import TransitionLink from '../../../components/TransitionLink.jsx';
import { useFx } from '../../../features/fx/fxStore.js';
import { useScrollProgress } from '../../../hooks/useScrollProgress.js';
import { coverImage } from '../../../lib/images.js';
import { CoverPlaceholder } from './ProjectCard.jsx';

function Slide({ project, index, total }) {
  const { slug, title, summary, techStack = [], coverImage: cover } = project;
  return (
    <article data-cursor="Open" className="glass group w-[min(84vw,760px)] shrink-0 snap-center overflow-hidden" data-spotlight>
      <TransitionLink to={`/projects/${slug}`} className="block aspect-[16/9] overflow-hidden" tabIndex={-1} aria-hidden="true">
        <div className="size-full transition duration-700 group-hover:scale-105" style={{ viewTransitionName: `cover-${slug}` }}>
          {cover?.url ? <img src={coverImage(cover.url)} alt="" loading="lazy" className="size-full object-cover" /> : <CoverPlaceholder title={title} />}
        </div>
      </TransitionLink>
      <div className="flex items-start gap-6 p-6 sm:p-8">
        <span className="font-mono text-sm text-accent">
          {String(index + 1).padStart(2, '0')}/{String(total).padStart(2, '0')}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-2xl font-bold text-ink-100 sm:text-3xl">
            <TransitionLink to={`/projects/${slug}`} className="hover:text-accent">
              {title}
            </TransitionLink>
          </h3>
          <p className="mt-2 line-clamp-2 text-ink-300">{summary}</p>
          <ul className="mt-4 flex flex-wrap gap-1.5">
            {techStack.slice(0, 5).map((tech) => (
              <li key={tech} className="chip">
                <TechIcon name={tech} className="size-3.5 text-accent" />
                {tech}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </article>
  );
}

export default function ProjectGallery({ projects, onShowGrid }) {
  const { crazy } = useFx();
  const [wide, setWide] = useState(() => window.innerWidth >= 1024);
  const pinned = crazy && wide;
  const sectionRef = useRef(null);
  const trackRef = useRef(null);
  const [travel, setTravel] = useState(0);
  useScrollProgress(sectionRef, pinned);

  // How far the track must slide: its full width minus the screen's width.
  useLayoutEffect(() => {
    const measure = () => {
      setWide(window.innerWidth >= 1024);
      if (trackRef.current) setTravel(Math.max(0, trackRef.current.scrollWidth - window.innerWidth));
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [projects, pinned]);

  const slides = projects.map((project, index) => <Slide key={project._id} project={project} index={index} total={projects.length} />);

  if (!pinned) {
    return (
      <div className="-mx-4 flex snap-x snap-mandatory gap-5 overflow-x-auto px-4 pb-4 sm:-mx-6 sm:px-6" data-lenis-prevent>
        {slides}
      </div>
    );
  }

  return (
    // Full width: break out of the page's centred container.
    <div ref={sectionRef} className="relative left-1/2 w-screen -translate-x-1/2" style={{ height: `calc(100svh + ${travel}px)` }}>
      <div className="sticky top-0 flex h-svh items-center overflow-hidden">
        <div ref={trackRef} className="flex items-center gap-8 px-[8vw] will-change-transform" style={{ transform: `translate3d(calc(var(--p, 0) * ${-travel}px), 0, 0)` }}>
          <div className="w-[min(70vw,420px)] shrink-0">
            <p className="eyebrow">Selected work</p>
            <p className="mt-4 font-display text-5xl leading-none font-bold text-ink-100">
              Keep
              <br />
              scrolling
              <span className="text-accent">→</span>
            </p>
            <p className="mt-4 text-ink-300">The page slides sideways through my projects.</p>
          </div>
          {slides}
          <div className="w-[min(70vw,360px)] shrink-0 text-center">
            <p className="font-display text-3xl font-bold text-ink-100">That&apos;s {projects.length === 1 ? 'the project' : `all ${projects.length}`}.</p>
            <button type="button" onClick={onShowGrid} className="btn btn-ghost mt-6" data-magnetic>
              <FiGrid /> See them in a grid <FiArrowRight />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
