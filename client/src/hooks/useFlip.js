import { useLayoutEffect, useRef } from 'react';
import { isCalm } from '../features/fx/fxStore.js';

// The FLIP technique (Part 23): First, Last, Invert, Play. When the filter
// changes, cards jump to new places in the grid. Instead of jumping:
//   First:  just before the change, remember where each card is (capture)
//   Last:   after React updates the page, see where each card is now
//   Invert: move it back to where it was, instantly, with a transform
//   Play:   animate that transform away, so it glides to its new place
//
// const capture = useFlip(gridRef);  then call capture() right before changing the filter.
// Each child needs a data-flip-id that stays the same for the same item.
function measure(container) {
  const origin = container.getBoundingClientRect();
  return new Map(
    [...container.children].map((child) => {
      const box = child.getBoundingClientRect();
      // Relative to the grid, so scrolling in between doesn't matter.
      return [child.dataset.flipId, { left: box.left - origin.left, top: box.top - origin.top }];
    }),
  );
}

export function useFlip(containerRef) {
  const first = useRef(null);

  // Runs after every render, but only does something right after capture().
  useLayoutEffect(() => {
    const container = containerRef.current;
    const before = first.current;
    first.current = null;
    if (!container || !before || isCalm()) return;

    const after = measure(container);
    for (const child of container.children) {
      const was = before.get(child.dataset.flipId);
      const now = after.get(child.dataset.flipId);
      if (was) {
        const dx = was.left - now.left;
        const dy = was.top - now.top;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
          child.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0, 0)' }], {
            duration: 550,
            easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
          });
        }
      } else {
        // A card that just appeared grows in.
        child.animate([{ opacity: 0, transform: 'scale(0.9)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 450, easing: 'ease-out' });
      }
    }
  });

  return () => {
    if (containerRef.current) first.current = measure(containerRef.current);
  };
}
