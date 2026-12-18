import { useEffect } from 'react';
import { recordView, recordVisit } from '../api/public.js';

// Runs a counter at most once per browser tab, so refreshing a page doesn't
// count again. sessionStorage is forgotten when the tab closes, and it never
// leaves the browser (Part 12).
function once(key, action) {
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
  } catch {
    // Storage blocked: count anyway, just possibly twice.
  }
  action();
}

// Counts one visit to the site.
export function useCountVisit() {
  useEffect(() => once('portfolio:counted-visit', recordVisit), []);
}

// Counts one view of a project or post page. kind is "projects" or "posts".
export function useCountView(kind, slug, ready) {
  useEffect(() => {
    if (ready && slug) once(`portfolio:counted:${kind}:${slug}`, () => recordView(kind, slug));
  }, [kind, slug, ready]);
}
