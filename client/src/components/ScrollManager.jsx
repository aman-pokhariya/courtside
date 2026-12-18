import { useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { pageCommitted } from '../lib/pageTransition.js';
import { scrollToElement, scrollToTop } from '../lib/scroll.js';

// After a jump, a section higher up may still be loading (the GitHub stats)
// and push the target down. For a short while, jump again whenever the page
// changes height, until the visitor starts scrolling themselves.
function holdInPlace(element) {
  const observer = new ResizeObserver(() => scrollToElement(element, { smooth: false }));
  const stop = () => {
    observer.disconnect();
    clearTimeout(timer);
    window.removeEventListener('wheel', stop);
    window.removeEventListener('touchstart', stop);
    window.removeEventListener('keydown', stop);
  };
  const timer = setTimeout(stop, 2500);
  observer.observe(document.body);
  window.addEventListener('wheel', stop, { passive: true });
  window.addEventListener('touchstart', stop, { passive: true });
  window.addEventListener('keydown', stop);
  return stop;
}

// Single-page apps don't scroll by themselves when the route changes.
// This scrolls to the top on a new page, or to #section when the URL has one.
// It goes through lib/scroll.js, so it works with smooth scrolling on or off.
export default function ScrollManager() {
  const { pathname, hash, key } = useLocation();
  const last = useRef({ pathname: null, key: null });

  // useLayoutEffect runs after the new page is in the DOM but before the
  // browser paints it, so the jump is never visible.
  useLayoutEffect(() => {
    // Glide to a section on the same page. Arriving from another page, jump
    // straight there. (The key check keeps React's double run in development
    // from counting as "the same page".)
    const samePage = last.current.pathname === pathname && last.current.key !== key;
    last.current = { pathname, key };

    if (!hash) {
      scrollToTop();
      return undefined;
    }
    const id = decodeURIComponent(hash.slice(1));
    const element = document.getElementById(id);
    if (element && samePage) {
      scrollToElement(element);
      return undefined;
    }
    if (element) {
      scrollToElement(element, { smooth: false });
      return holdInPlace(element);
    }
    // The section may not exist yet while data loads, so try for up to 3 seconds.
    let tries = 0;
    let stopHolding = null;
    const timer = setInterval(() => {
      const found = document.getElementById(id);
      tries += 1;
      if (found || tries > 30) {
        clearInterval(timer);
        scrollToElement(found, { smooth: false });
        if (found) stopHolding = holdInPlace(found);
      }
    }, 100);
    return () => {
      clearInterval(timer);
      stopHolding?.();
    };
  }, [pathname, hash, key]);

  // Tell a running page transition (Part 24) that the new page is ready to be
  // pictured. It runs after the scroll above, so the picture is already in place.
  useLayoutEffect(() => {
    pageCommitted();
  }, [key]);

  return null;
}
