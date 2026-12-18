// The GitHub section (Part 15). It asks the API for stats only when you
// scroll near it, so the first view of the page stays fast.
import { useRef } from 'react';
import Reveal from '../../../components/Reveal.jsx';
import GitHubStats, { GitHubSkeleton, useGithub } from '../../../features/github/GitHubStats.jsx';
import { useInView } from '../../../hooks/useInView.js';
import SectionHeading from '../components/SectionHeading.jsx';

export default function GitHub() {
  const ref = useRef(null);
  const inView = useInView(ref);
  const github = useGithub(inView);

  // No GitHub link, or GitHub can't be reached: the section quietly disappears.
  if (github.isSuccess && !github.data) return null;
  if (github.isError) return null;

  return (
    <section id="github" ref={ref} className="container-page py-20 sm:py-24">
      <SectionHeading eyebrow="Open source" title="On GitHub" description="Live numbers from my GitHub account, refreshed a few times a day." />
      {github.data ? (
        <Reveal variant="blur">
          <GitHubStats stats={github.data} />
        </Reveal>
      ) : (
        <GitHubSkeleton />
      )}
    </section>
  );
}
