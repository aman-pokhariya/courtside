// A column of dots on the right edge, one per section of the home page
// (Part 23). The current section's dot is long and bright; hover a dot for its
// name, click it to go there. Large screens only.
import { useActiveSection } from '../../hooks/useActiveSection.js';
import { scrollToElement } from '../../lib/scroll.js';

export default function SectionDots({ sections }) {
  const active = useActiveSection(sections.map((section) => section.id));

  return (
    <nav aria-label="Page sections" className="fixed top-1/2 right-4 z-40 hidden -translate-y-1/2 xl:block">
      <ul className="flex flex-col items-end gap-3">
        {sections.map((section) => {
          const isActive = active === section.id;
          return (
            <li key={section.id}>
              <a
                href={`#${section.id}`}
                onClick={(event) => {
                  event.preventDefault();
                  scrollToElement(document.getElementById(section.id));
                }}
                aria-current={isActive ? 'true' : undefined}
                className="group flex items-center gap-3"
              >
                <span className="pointer-events-none rounded-md bg-ink-800/90 px-2 py-0.5 text-xs text-ink-100 opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  {section.label}
                </span>
                <span className={`block h-1.5 rounded-full transition-all duration-300 ${isActive ? 'w-6 bg-accent' : 'w-1.5 bg-ink-400/60 group-hover:bg-ink-200'}`} />
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
