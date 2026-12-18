// A big sentence whose words light up one by one as you scroll (Part 23):
// "kinetic typography". The words come from your profile and skills, so it's
// always true. The section is taller than the screen and its text is sticky,
// like the hero, and the same --p scroll progress drives it.
import { useRef } from 'react';
import { useFx } from '../../../features/fx/fxStore.js';
import { useScrollProgress } from '../../../hooks/useScrollProgress.js';

function buildSentence(profile, skills) {
  const parts = [];
  if (profile.headline) parts.push(`${profile.headline.replace(/[.!]$/, '')}.`);
  const names = skills.slice(0, 6).map((skill) => skill.name);
  if (names.length > 1) parts.push(`I build with ${names.slice(0, -1).join(', ')} and ${names.at(-1)}.`);
  parts.push(profile.openToWork ? 'And I am open to new opportunities.' : 'Currently learning and building.');
  return parts.join(' ');
}

export default function Statement({ profile, skills }) {
  const ref = useRef(null);
  const { crazy } = useFx();
  useScrollProgress(ref, crazy);
  const skillNames = new Set(skills.slice(0, 6).map((skill) => skill.name.toLowerCase()));
  const words = buildSentence(profile, skills).split(' ');

  return (
    <section ref={ref} aria-label="In one sentence" className={crazy ? 'relative h-[220svh]' : 'relative'}>
      <div className={crazy ? 'sticky top-0 grid h-svh place-items-center' : 'py-24'}>
        <p className="container-page max-w-5xl font-display text-3xl leading-tight font-bold tracking-tight sm:text-5xl lg:text-6xl">
          {words.map((word, index) => {
            const isSkill = skillNames.has(word.replace(/[.,]/g, '').toLowerCase());
            return (
              <span key={index}>
                <span
                  className={`statement-word ${isSkill ? 'text-accent' : 'text-ink-100'}`}
                  // Word number i lights up when the progress passes i / words. CSS does the maths.
                  style={{ '--i': index, '--n': words.length }}
                >
                  {word}
                </span>{' '}
              </span>
            );
          })}
        </p>
      </div>
    </section>
  );
}
