import { FiArrowRight, FiExternalLink, FiGithub, FiStar } from 'react-icons/fi';
import TechIcon from '../../../components/TechIcon.jsx';
import TransitionLink from '../../../components/TransitionLink.jsx';
import { getBallTierMeta } from '../../../lib/constants.js';
import { coverImage } from '../../../lib/images.js';

const MAX_TECH = 5;

// Sunset-coloured backgrounds for projects without a cover image.
// Each title always gets the same one, so a card never changes colour.
// They always fade to a dark navy, in both themes, so the white title stays readable.
const PALETTES = [
  'from-coral/80 via-accent/50 to-[#121c26]',
  'from-sea/70 via-[#1b2733] to-[#0a1016]',
  'from-accent/70 via-coral/40 to-[#0a1016]',
  'from-[#273644] via-sea/40 to-coral/50',
];

export function CoverPlaceholder({ title }) {
  const score = [...title].reduce((sum, letter) => sum + letter.charCodeAt(0), 0);
  return (
    <div className={`relative grid size-full place-items-center overflow-hidden bg-linear-to-br ${PALETTES[score % PALETTES.length]}`}>
      <div className="absolute inset-0 bg-[linear-gradient(rgb(255_255_255/0.07)_1px,transparent_1px),linear-gradient(90deg,rgb(255_255_255/0.07)_1px,transparent_1px)] [background-size:24px_24px]" />
      <div className="absolute -bottom-16 left-1/2 size-44 -translate-x-1/2 rounded-full bg-accent-soft/35 blur-2xl" />
      <span className="relative px-6 text-center font-display text-2xl font-bold text-[#fffaf2] drop-shadow-lg">{title}</span>
    </div>
  );
}

// wide: featured projects get a bigger card (Part 12). On medium screens the
// picture sits beside the text; on large screens the card is two rows tall.
//
// Part 22 and 24 extras: data-tilt and data-spotlight make the card react to the
// mouse, data-cursor gives the custom cursor its "Open" label, and the
// view-transition-names let the picture and title fly into the project page.
export default function ProjectCard({ project, wide = false }) {
  const { slug, title, summary, techStack = [], coverImage: cover, liveUrl, githubUrl, featured } = project;
  const ball = getBallTierMeta(project);
  const extraTech = techStack.length - MAX_TECH;
  const link = `/projects/${slug}`;

  return (
    <article
      data-tilt
      data-spotlight
      data-cursor="Open"
      className={`glass group flex h-full flex-col overflow-hidden transition duration-300 hover:-translate-y-1 hover:border-accent/50 hover:shadow-[0_24px_60px_-24px_rgb(240_165_0/0.45)] ${wide ? 'md:flex-row lg:flex-col' : ''}`}
    >
      <TransitionLink
        to={link}
        className={`block aspect-video shrink-0 overflow-hidden bg-ink-800 ${wide ? 'md:aspect-auto md:w-[55%] lg:min-h-64 lg:w-full lg:flex-1' : ''}`}
        tabIndex={-1}
        aria-hidden="true"
      >
        <div className="size-full transition duration-500 group-hover:scale-105" style={{ viewTransitionName: `cover-${slug}` }}>
          {cover?.url ? <img src={coverImage(cover.url)} alt="" loading="lazy" className="size-full object-cover" /> : <CoverPlaceholder title={title} />}
        </div>
      </TransitionLink>

      {/* In the tall featured card the picture grows to fill the space, not the text. */}
      <div className={`flex flex-1 flex-col p-5 ${wide ? 'md:p-7 lg:flex-none' : ''}`}>
        <div className="flex items-start justify-between gap-3">
          <h3 className={`font-display font-semibold text-ink-100 ${wide ? 'text-xl lg:text-2xl' : 'text-lg'}`}>
            <TransitionLink to={link} className="inline-block transition hover:text-accent" style={{ viewTransitionName: `title-${slug}` }}>
              {title}
            </TransitionLink>
          </h3>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="chip text-[11px]" title={`Court Ball Grade: ${ball.grade}`}>
              <span className="size-2 rounded-full" style={{ background: ball.color }} aria-hidden="true" />${ball.price}
            </span>
            {featured && (
              <span className="chip border-accent/40 text-accent">
                <FiStar /> Featured
              </span>
            )}
          </div>
        </div>

        <p className="mt-2 flex-1 text-sm leading-relaxed text-ink-300">{summary}</p>

        {techStack.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-1.5">
            {techStack.slice(0, MAX_TECH).map((tech) => (
              <li key={tech} className="chip">
                <TechIcon name={tech} className="size-3.5 text-accent" />
                {tech}
              </li>
            ))}
            {extraTech > 0 && <li className="chip">+{extraTech}</li>}
          </ul>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/10 pt-4 text-sm font-medium">
          <TransitionLink to={link} className="inline-flex items-center gap-1.5 text-accent hover:text-accent-soft">
            Details <FiArrowRight />
          </TransitionLink>
          {liveUrl && (
            <a href={liveUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-ink-200 hover:text-accent">
              <FiExternalLink /> Live
            </a>
          )}
          {githubUrl && (
            <a href={githubUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-ink-200 hover:text-accent">
              <FiGithub /> Code
            </a>
          )}
        </div>
      </div>
    </article>
  );
}
