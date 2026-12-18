// Animated page changes with the browser's View Transitions API (Part 24).
//
// document.startViewTransition() takes a picture of the old page, lets us
// change the page, takes a picture of the new one, and animates between them.
// Elements with the same view-transition-name on both pages, like a project's
// cover image, fly from their old place to their new one ("shared element").
//
// React Router changes pages a moment after navigate() is called, so we wait
// until ScrollManager says the new page is on screen (pageCommitted).
import { isCalm } from '../features/fx/fxStore.js';
import { sound } from '../features/fx/sound.js';

let finishWaiting = null;

// Called right after a new page has been drawn.
export function pageCommitted() {
  finishWaiting?.();
  finishWaiting = null;
}

export function navigateWithTransition(navigate, to, options) {
  const root = document.documentElement;
  if (!document.startViewTransition || isCalm()) {
    navigate(to, options);
    return;
  }

  root.dataset.vt = 'page'; // CSS animates page changes differently from theme changes
  sound.whoosh();
  const transition = document.startViewTransition(
    () =>
      new Promise((resolve) => {
        finishWaiting = resolve;
        navigate(to, options);
        setTimeout(resolve, 1200); // never freeze the screen if something goes wrong
      }),
  );
  transition.finished.finally(() => {
    if (root.dataset.vt === 'page') delete root.dataset.vt;
  });
}
