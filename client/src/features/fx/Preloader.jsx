// The intro (Part 24): once per browser tab, on the home page, before the hero.
//
//   0.0 s  the sunset logo draws itself and the name rises letter by letter
//   0.0 s  a counter runs from 0 to 100 (it waits for the portfolio to load)
//   ~1.6 s the curtain lifts and reveals the sunset
//
// Click, press a key, or "Skip" to jump straight in. Calm mode never shows it.
import { useEffect, useRef, useState } from 'react';
import { usePortfolio } from '../../hooks/usePortfolio.js';
import { useFx } from './fxStore.js';
import { sound } from './sound.js';

const SEEN_KEY = 'portfolio:intro-seen';
const MIN_MS = 1500;
const MAX_MS = 2800;

function alreadySeen() {
  try {
    return sessionStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return true;
  }
}

export default function Preloader() {
  const { crazy } = useFx();
  const { data, isSuccess } = usePortfolio();
  // Decided once, on the first render: only the first visit to "/" in a tab gets the intro.
  const [show] = useState(() => crazy && window.location.pathname === '/' && !alreadySeen());
  const [count, setCount] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [gone, setGone] = useState(!show);
  const started = useRef(performance.now());
  const finished = useRef(false); // a ref, because the timer below holds an old copy of finish()
  const name = data?.profile?.name;

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    try {
      sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      // ignore
    }
    setLeaving(true);
    sound.whoosh();
    setTimeout(() => setGone(true), 900);
  };

  // The counter eases toward 90 on its own, and only reaches 100 when the data is ready.
  useEffect(() => {
    if (!show || leaving) return undefined;
    let frame = 0;
    const tick = () => {
      const elapsed = performance.now() - started.current;
      const ready = isSuccess && elapsed > MIN_MS;
      setCount((current) => {
        const goal = ready ? 100 : 90;
        return Math.min(goal, current + Math.max(0.6, (goal - current) * 0.06));
      });
      if ((ready || elapsed > MAX_MS) && !leaving) {
        setCount(100);
        setTimeout(finish, 250);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, isSuccess, leaving]);

  // Any key skips it.
  useEffect(() => {
    if (gone) return undefined;
    window.addEventListener('keydown', finish);
    return () => window.removeEventListener('keydown', finish);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gone, leaving]);

  if (gone) return null;

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions
    <div className={`preloader ${leaving ? 'is-leaving' : ''}`} onClick={finish} role="status" aria-label="Loading the portfolio">
      <div className="flex flex-col items-center">
        <svg viewBox="0 0 64 64" className="preloader-logo size-24" aria-hidden="true">
          <defs>
            <linearGradient id="preloader-sun-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#ffd27a" />
              <stop offset="0.55" stopColor="#f0a500" />
              <stop offset="1" stopColor="#ff7a59" />
            </linearGradient>
          </defs>
          <circle cx="32" cy="35" r="17" fill="url(#preloader-sun-fill)" className="preloader-sun" />
          <rect x="6" y="39" width="52" height="20" fill="#05090d" />
          <line x1="14.75" y1="43.75" x2="49.25" y2="43.75" pathLength="1" className="preloader-line" />
          <line x1="21.75" y1="50.75" x2="42.25" y2="50.75" pathLength="1" className="preloader-line preloader-line-2" />
        </svg>
        {/* The name rises in as soon as it has loaded (an empty line until then, so nothing jumps). */}
        <p className="mt-6 h-[1.3em] overflow-hidden font-display text-3xl leading-[1.3] font-bold tracking-tight text-[#e9eff5] sm:text-5xl">
          {[...(name ?? '')].map((letter, index) => (
            <span key={index} className="preloader-letter" style={{ '--i': index }}>
              {letter === ' ' ? ' ' : letter}
            </span>
          ))}
        </p>
      </div>
      <p className="absolute bottom-6 left-6 font-mono text-5xl font-medium text-[#f0a500] tabular-nums sm:text-7xl">{Math.floor(count)}</p>
      <button type="button" className="absolute right-6 bottom-8 font-mono text-xs tracking-widest text-[#8393a3] uppercase hover:text-[#e9eff5]" onClick={finish}>
        Skip intro
      </button>
    </div>
  );
}
