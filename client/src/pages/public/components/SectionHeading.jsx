import Reveal from '../../../components/Reveal.jsx';
import { ScrambleText, SplitWords } from '../../../features/fx/TextFx.jsx';

// Every section's heading (Part 22): the small label "decodes" from random
// characters, and the title's words slide up out of their own boxes one by one.
export default function SectionHeading({ eyebrow, title, description }) {
  return (
    <Reveal variant="fade" className="mb-10 max-w-2xl">
      <p className="eyebrow">
        <ScrambleText text={eyebrow} />
      </p>
      <h2 className="mt-3 font-display text-3xl font-bold text-ink-100 sm:text-4xl">
        <SplitWords text={title} />
      </h2>
      {description && <p className="mt-3 text-ink-300">{description}</p>}
    </Reveal>
  );
}
