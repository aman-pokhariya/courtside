// The day and night themes (Part 11).
//
// The theme is a data-theme attribute on <html>: <html data-theme="day">.
// index.css changes every colour variable when it says "day". The choice is
// remembered in this browser only (localStorage), never sent to the server.
// A small script in index.html applies it before the page appears, so the
// page never flashes the wrong colours.
import { isCalm } from '../features/fx/fxStore.js';
import { sound } from '../features/fx/sound.js';

const STORAGE_KEY = 'portfolio:theme';
const BROWSER_BAR_COLORS = { night: '#05090d', day: '#faf5ee' };
const listeners = new Set();

export function getTheme() {
  return document.documentElement.dataset.theme === 'day' ? 'day' : 'night';
}

function apply(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BROWSER_BAR_COLORS[theme]);
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    // Storage can be blocked. The theme still changes, it just isn't remembered.
  }
  listeners.forEach((listener) => listener());
}

// Switches the theme. Where the browser supports the View Transitions API, the
// new theme grows as a circle from the point you clicked.
export function setTheme(theme, from) {
  if (theme === getTheme()) return;
  if (theme === 'day') sound.sunrise();
  else sound.sunset();
  if (!document.startViewTransition || isCalm()) {
    apply(theme);
    return;
  }

  const x = from?.x ?? window.innerWidth / 2;
  const y = from?.y ?? 0;
  // The circle must grow until it reaches the farthest corner of the screen.
  const radius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

  // Marks this transition as a theme change, so CSS doesn't animate it like a page change (Part 24).
  const root = document.documentElement;
  root.dataset.vt = 'theme';
  const transition = document.startViewTransition(() => apply(theme));
  transition.finished.finally(() => {
    if (root.dataset.vt === 'theme') delete root.dataset.vt;
  });
  transition.ready
    .then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 600, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' },
      );
    })
    .catch(() => {});
}

export function toggleTheme(from) {
  setTheme(getTheme() === 'day' ? 'night' : 'day', from);
}

export function subscribeTheme(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
