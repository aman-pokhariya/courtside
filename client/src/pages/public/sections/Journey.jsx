import { createElement } from 'react';
import { FiBookOpen, FiBriefcase, FiMapPin } from 'react-icons/fi';
import Reveal from '../../../components/Reveal.jsx';
import { formatDateRange, formatYearRange } from '../../../lib/format.js';
import SectionHeading from '../components/SectionHeading.jsx';

function Timeline({ title, icon, items, side }) {
  return (
    <Reveal variant={side}>
      <h3 className="mb-6 flex items-center gap-3 font-display text-xl font-semibold text-ink-100">
        <span className="grid size-10 place-items-center rounded-xl bg-accent/10 text-accent">
          {createElement(icon, { 'aria-hidden': true })}
        </span>
        {title}
      </h3>
      <ol className="timeline relative space-y-6 border-l border-white/10 pl-6">
        {items.map((item) => (
          <li key={item.id} className="relative">
            <span aria-hidden="true" className="absolute top-6 -left-[31px] size-3 rounded-full bg-accent ring-4 ring-ink-950" />
            <article className="glass p-5" data-spotlight>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-xs text-accent-soft">{item.meta}</p>
                {item.badge && <span className="chip">{item.badge}</span>}
              </div>
              <h4 className="mt-2 font-display text-lg font-semibold text-ink-100">{item.title}</h4>
              <p className="text-sm text-ink-300">
                {item.subtitle}
                {item.location && (
                  <span className="ml-2 inline-flex items-center gap-1 text-ink-400">
                    <FiMapPin className="size-3" /> {item.location}
                  </span>
                )}
              </p>
              {item.points?.length > 0 && (
                <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-200 marker:text-accent">
                  {item.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              )}
              {item.description && <p className="mt-3 text-sm text-ink-200">{item.description}</p>}
            </article>
          </li>
        ))}
      </ol>
    </Reveal>
  );
}

export default function Journey({ experiences, educations }) {
  const hasBoth = experiences.length > 0 && educations.length > 0;

  return (
    <section id="journey" className="container-page py-20 sm:py-24">
      <SectionHeading eyebrow="Journey" title={hasBoth ? 'Experience and education' : experiences.length > 0 ? 'Experience' : 'Education'} />
      <div className={`grid gap-12 ${hasBoth ? 'lg:grid-cols-2' : 'max-w-3xl'}`}>
        {experiences.length > 0 && (
          <Timeline
            title="Experience"
            icon={FiBriefcase}
            side="left"
            items={experiences.map((item) => ({
              id: item._id,
              title: item.role,
              subtitle: item.organization,
              meta: formatDateRange(item.startDate, item.endDate),
              badge: item.type,
              location: item.location,
              points: item.points,
            }))}
          />
        )}
        {educations.length > 0 && (
          <Timeline
            title="Education"
            icon={FiBookOpen}
            side="right"
            items={educations.map((item) => ({
              id: item._id,
              title: item.degree,
              subtitle: item.institution,
              meta: formatYearRange(item.startYear, item.endYear),
              badge: item.score,
              description: item.description,
            }))}
          />
        )}
      </div>
    </section>
  );
}
