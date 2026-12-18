// Projects, with technology filters and three views (Parts 12, 19 and 23):
// a grid, a sideways-scrolling gallery, and a 3D orbit.
import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { FiFilm, FiGlobe, FiGrid } from 'react-icons/fi';
import OrbitLoader from '../../../components/OrbitLoader.jsx';
import Reveal from '../../../components/Reveal.jsx';
import TechIcon from '../../../components/TechIcon.jsx';
import { useFlip } from '../../../hooks/useFlip.js';
import ProjectCard from '../components/ProjectCard.jsx';
import ProjectGallery from '../components/ProjectGallery.jsx';
import SectionHeading from '../components/SectionHeading.jsx';

// The 3D view needs three.js, which is big, so it downloads only when someone opens it.
const ProjectOrbit = lazy(() => import('../../../features/orbit/ProjectOrbit.jsx'));

const MAX_FILTERS = 8;

// The technologies used most across your projects, most common first.
function popularTech(projects) {
  const counts = new Map();
  for (const project of projects) {
    for (const tech of project.techStack ?? []) counts.set(tech, (counts.get(tech) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, MAX_FILTERS)
    .map(([tech]) => tech);
}

function ViewSwitch({ view, onChange }) {
  const option = (value, label, Icon) => (
    <button
      type="button"
      onClick={() => onChange(value)}
      aria-pressed={view === value}
      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
        view === value ? 'bg-accent text-ink-950' : 'text-ink-300 hover:text-ink-100'
      }`}
    >
      <Icon aria-hidden="true" /> {label}
    </button>
  );
  return (
    <div className="inline-flex rounded-xl border border-white/10 bg-white/5 p-1" role="group" aria-label="How to show projects">
      {option('grid', 'Grid', FiGrid)}
      {option('gallery', 'Gallery', FiFilm)}
      {option('orbit', 'Orbit 3D', FiGlobe)}
    </div>
  );
}

export default function Projects({ projects }) {
  const [filter, setFilter] = useState(null);
  const [view, setView] = useState('grid');
  const filters = useMemo(() => popularTech(projects), [projects]);
  const shown = filter ? projects.filter((project) => project.techStack?.includes(filter)) : projects;
  const gridRef = useRef(null);
  const captureGrid = useFlip(gridRef);

  // Remember where the cards are, then change the filter, so they can glide (FLIP).
  const chooseFilter = (value) => {
    captureGrid();
    setFilter(value);
  };

  const chipClass = (active) =>
    `chip cursor-pointer px-3.5 py-1.5 text-sm transition ${active ? 'border-accent/60 bg-accent/15 text-accent' : 'hover:border-white/25 hover:text-ink-100'}`;

  return (
    <section id="projects" className="container-page py-20 sm:py-24">
      <SectionHeading
        eyebrow="Projects"
        title="Things I've built"
        description="From full stack apps to small experiments. Open any project for the full story."
      />

      <Reveal className="mb-8 flex flex-wrap items-center justify-between gap-4">
        {filters.length > 1 ? (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter projects by technology">
            <button type="button" className={chipClass(!filter)} aria-pressed={!filter} onClick={() => chooseFilter(null)}>
              All <span className="text-ink-500">{projects.length}</span>
            </button>
            {filters.map((tech) => (
              <button
                key={tech}
                type="button"
                className={chipClass(filter === tech)}
                aria-pressed={filter === tech}
                onClick={() => chooseFilter(filter === tech ? null : tech)}
              >
                <TechIcon name={tech} className="size-3.5" />
                {tech}
              </button>
            ))}
          </div>
        ) : (
          <span />
        )}
        <ViewSwitch view={view} onChange={setView} />
      </Reveal>

      <p className="sr-only" aria-live="polite">
        {filter ? `Showing ${shown.length} projects that use ${filter}` : `Showing all ${shown.length} projects`}
      </p>

      {view === 'orbit' && (
        <Suspense
          fallback={
            <div className="grid h-[520px] place-items-center rounded-2xl border border-white/10 bg-[#04060d]">
              <OrbitLoader label="Launching the 3D view…" />
            </div>
          }
        >
          <ProjectOrbit projects={shown} />
        </Suspense>
      )}

      {view === 'gallery' && <ProjectGallery projects={shown} onShowGrid={() => setView('grid')} />}

      {view === 'grid' && (
        // grid-flow-dense lets smaller cards fill the gaps a wide card leaves.
        <div ref={gridRef} className="grid grid-flow-dense gap-6 md:grid-cols-2 lg:grid-cols-3">
          {shown.map((project, index) => (
            <Reveal
              key={project._id}
              data-flip-id={project._id}
              variant={index % 2 === 0 ? 'up' : 'zoom'}
              delay={(index % 3) * 90}
              className={`h-full ${project.featured ? 'md:col-span-2 lg:row-span-2' : ''}`}
            >
              <ProjectCard project={project} wide={project.featured} />
            </Reveal>
          ))}
        </div>
      )}
    </section>
  );
}
