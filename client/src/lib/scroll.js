// One place for "scroll the page" (Part 21). When smooth scrolling (Lenis) is
// on, scrolling must go through it, or Lenis and the browser fight over the
// scroll position. When it's off, the browser scrolls by itself.
// Both ways stop sections below the navbar, thanks to scroll-margin-top in index.css.
import { isCalm } from '../features/fx/fxStore.js';

let lenis = null;

export const setLenis = (instance) => {
  lenis = instance;
};

export function scrollToTop() {
  if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
  else window.scrollTo({ top: 0, behavior: 'instant' });
}

export function scrollToElement(element, { smooth = true } = {}) {
  if (!element) return;
  if (lenis) {
    // Lenis measures the page only every 250 ms, and never scrolls past the end
    // it knows about. The page may have just grown (a new page, or data that
    // just arrived), so it measures again first.
    lenis.resize();
    lenis.scrollTo(element, { immediate: !smooth, force: true });
  } else {
    element.scrollIntoView({ behavior: smooth && !isCalm() ? 'smooth' : 'instant', block: 'start' });
  }
}
