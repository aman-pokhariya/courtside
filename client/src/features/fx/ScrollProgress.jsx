// The thin sunset bar at the top that fills as you scroll down (Part 23).
//
// Modern browsers can drive an animation by scroll position in pure CSS
// (animation-timeline: scroll(), see index.css), with no JavaScript at all.
// For browsers that can't yet, this small script does the same job.
import { useEffect } from 'react';
import { onScrollFrame } from '../../lib/scrollFrame.js';

const cssCanDoIt = typeof CSS !== 'undefined' && CSS.supports?.('animation-timeline: scroll()');

export default function ScrollProgress() {
  useEffect(() => {
    if (cssCanDoIt) return undefined;
    const root = document.documentElement;
    return onScrollFrame(
      () => {
        const scrollable = root.scrollHeight - window.innerHeight;
        return scrollable > 0 ? window.scrollY / scrollable : 0;
      },
      (progress) => root.style.setProperty('--scroll', progress.toFixed(4)),
    );
  }, []);

  return <div aria-hidden="true" className="scroll-progress fixed inset-x-0 top-0 z-[61] h-[3px] origin-left bg-linear-to-r from-accent-soft via-accent to-coral" />;
}
