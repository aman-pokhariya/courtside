import { useEffect } from 'react';
import { onScrollFrame } from '../lib/scrollFrame.js';

// Writes how far you've scrolled through an element, from 0 to 1, into the CSS
// variable --p on that element (Part 11). CSS then uses --p to move and recolour
// things. Updating a CSS variable doesn't re-render React, which keeps scrolling smooth.
export function useScrollProgress(ref, enabled = true) {
  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    if (!enabled) {
      element.style.setProperty('--p', '0');
      return undefined;
    }

    let last = '';
    // Measure and write in separate steps, shared with the other scroll effects (lib/scrollFrame.js).
    return onScrollFrame(
      () => {
        const box = element.getBoundingClientRect();
        const scrollable = box.height - window.innerHeight;
        return scrollable > 0 ? Math.min(1, Math.max(0, -box.top / scrollable)) : 0;
      },
      (progress) => {
        const value = progress.toFixed(4);
        if (value === last) return; // off screen, or nothing moved: leave the styles alone
        last = value;
        element.style.setProperty('--p', value);
        element.dataset.late = progress > 0.5 ? 'true' : 'false'; // lets CSS switch off hidden buttons
      },
    );
  }, [ref, enabled]);
}
