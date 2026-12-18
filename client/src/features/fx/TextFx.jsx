// Text effects (Part 22). Each one shows the plain text to screen readers and
// does the animation only for eyes, so nothing gets read out twice.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { compactNumber } from '../../lib/format.js';
import { isCalm } from './fxStore.js';

// Starts once, the first time the element is (almost) on screen.
function useOnceVisible(ref, onVisible) {
  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;
    const observer = new IntersectionObserver(
      // Check every entry: one call can bring an old "hidden" and a new "visible" (see Reveal.jsx).
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          onVisible();
          observer.disconnect();
        }
      },
      { rootMargin: '0px 0px -10% 0px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

// Each word sits in a box with overflow: hidden and slides up into view,
// one after another. It runs when a parent <Reveal> becomes visible (see .split-word in index.css).
export function SplitWords({ text }) {
  const words = String(text).split(' ');
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((word, index) => (
          // The space goes between the boxes: a space inside an inline-block at its end would vanish.
          <span key={index}>
            <span className="split-word" style={{ '--i': index }}>
              <span>{word}</span>
            </span>
            {index < words.length - 1 && ' '}
          </span>
        ))}
      </span>
    </>
  );
}

const SCRAMBLE_GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+=/<>';

// ScrambleText and CountUp change their text on every frame. Doing that through
// React state would re-render the component 60 times a second. Instead, React
// renders the real text (so the page always has its true size), and the
// animation changes that same piece of text directly, through its nodeValue.
// New text from React simply replaces it. `latest` always holds the newest prop.

// Starts as random characters, then each letter "locks in" from left to right,
// like a code being cracked in a film.
export function ScrambleText({ text, duration = 900 }) {
  const ref = useRef(null);
  const shownRef = useRef(null);
  const latest = useRef(text);

  useEffect(() => {
    latest.current = text;
  }, [text]);

  useOnceVisible(ref, () => {
    if (isCalm()) return;
    const start = performance.now();
    const step = (now) => {
      const node = shownRef.current?.firstChild;
      if (!node) return; // the page changed while it was running
      const target = latest.current;
      const progress = Math.min(1, (now - start) / duration);
      const locked = Math.floor(progress * target.length);
      node.nodeValue = [...target]
        .map((letter, index) => {
          if (index < locked || letter === ' ') return letter;
          return SCRAMBLE_GLYPHS[Math.floor(Math.random() * SCRAMBLE_GLYPHS.length)];
        })
        .join('');
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

  return (
    <span ref={ref}>
      <span className="sr-only">{text}</span>
      <span ref={shownRef} aria-hidden="true">
        {text}
      </span>
    </span>
  );
}

// Counts up from 0 to the number when it scrolls into view, slowing down at the end.
export function CountUp({ value, duration = 1400 }) {
  const ref = useRef(null);
  const shownRef = useRef(null);
  const latest = useRef(value);
  const waiting = useRef(!isCalm()); // shows 0 until it scrolls into view

  useEffect(() => {
    latest.current = value;
  }, [value]);

  // Before the browser paints, swap the number for 0, ready to count up.
  useLayoutEffect(() => {
    const node = shownRef.current.firstChild;
    if (waiting.current && node) node.nodeValue = compactNumber(0);
  }, [value]);

  useOnceVisible(ref, () => {
    waiting.current = false;
    const start = performance.now();
    const step = (now) => {
      const node = shownRef.current?.firstChild;
      if (!node) return;
      const progress = isCalm() ? 1 : Math.min(1, (now - start) / duration);
      const eased = 1 - 2 ** (-10 * progress); // "ease-out expo": fast first, then gently landing
      node.nodeValue = compactNumber(progress === 1 ? latest.current : Math.round(latest.current * eased));
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });

  return (
    <span ref={ref}>
      <span className="sr-only">{compactNumber(value)}</span>
      <span ref={shownRef} aria-hidden="true">
        {compactNumber(value)}
      </span>
    </span>
  );
}
