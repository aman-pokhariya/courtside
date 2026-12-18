// The hero (Part 11). The section is taller than the screen, and its inside is
// "sticky": it stays pinned while you scroll through the extra height. That
// scrolling drives the sunset scene behind it, through the --p variable.
import { useEffect, useRef } from 'react';
import { FiArrowDown, FiArrowRight, FiDownload, FiMapPin, FiMonitor } from 'react-icons/fi';
import { Link } from 'react-router';
import SocialLinks from '../../../components/SocialLinks.jsx';
import { hasFinePointer, useFx } from '../../../features/fx/fxStore.js';
import SunsetScene from '../../../features/hero/SunsetScene.jsx';
import LiveBadge from '../../../features/live/LiveBadge.jsx';
import { useScrollProgress } from '../../../hooks/useScrollProgress.js';
import { useTheme } from '../../../hooks/useTheme.js';
import { useTypewriter } from '../../../hooks/useTypewriter.js';
import { ui } from '../../../lib/uiStore.js';

const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

// A component of its own, so each typed letter re-renders only this text,
// not the whole hero with its sunset.
function TypedRoles({ roles }) {
  const typed = useTypewriter(roles);
  return (
    <span className="caret" aria-hidden="true">
      {typed}
    </span>
  );
}

export default function Hero({ profile, hasProjects }) {
  const { name, headline, roles = [], openToWork, location, resume, socials, email } = profile;
  const theme = useTheme();
  const sectionRef = useRef(null);
  const { calm } = useFx();
  const reduceMotion = calm; // calm mode or "reduce motion": no pinning, no parallax
  useScrollProgress(sectionRef, !reduceMotion);
  const onScreen = useRef(true);

  // Part 23: while the hero is off screen, its clouds, stars and waves stand
  // still (data-paused, see index.css) and the parallax below stops, so the
  // browser isn't busy animating things nobody can see.
  useEffect(() => {
    const section = sectionRef.current;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.at(-1).isIntersecting; // the newest entry (a call can bring several)
      onScreen.current = visible;
      section.toggleAttribute('data-paused', !visible);
    });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  // Part 22: mouse parallax. The pointer's position, from -1 to 1 across the
  // screen, goes into --mx and --my, and the scene's layers lean with it.
  useEffect(() => {
    const section = sectionRef.current;
    if (reduceMotion || !hasFinePointer() || !section) return undefined;
    let frame = 0;
    let x = 0;
    let y = 0;
    const onMove = (event) => {
      if (!onScreen.current) return;
      x = (event.clientX / window.innerWidth) * 2 - 1;
      y = (event.clientY / window.innerHeight) * 2 - 1;
      if (!frame) {
        frame = requestAnimationFrame(() => {
          frame = 0;
          section.style.setProperty('--mx', x.toFixed(3));
          section.style.setProperty('--my', y.toFixed(3));
        });
      }
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
    };
  }, [reduceMotion]);

  return (
    <section id="top" ref={sectionRef} className={`relative ${reduceMotion ? 'h-svh' : 'h-[175svh]'}`}>
      <div className="sticky top-0 h-svh overflow-hidden">
        <SunsetScene />

        {/* A soft wash behind the text so it stays readable over any part of the sky.
            It fades out with the text, so the finished sunset isn't dimmed. */}
        <div aria-hidden="true" className="hero-wash absolute inset-0" style={{ opacity: 'calc(1 - clamp(0, var(--p, 0) * 1.8, 1))' }} />
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-40 bg-linear-to-b from-transparent to-ink-950" />

        <div
          className="hero-copy container-page relative flex h-full flex-col justify-center pt-20 pb-28"
          style={{
            opacity: 'calc(1 - clamp(0, (var(--p, 0) - 0.04) * 2.4, 1))',
            transform: 'translateY(calc(var(--p, 0) * -140px))',
          }}
        >
          <div className="max-w-2xl animate-fade-up">
            {openToWork && (
              <p className="chip mb-6 border-sea/40 bg-sea/10 text-sea">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-sea opacity-75" />
                  <span className="relative inline-flex size-2 rounded-full bg-sea" />
                </span>
                Open to opportunities
              </p>
            )}

            <p className="font-mono text-sm text-accent-soft">Hi there, I&apos;m</p>
            <h1 className="mt-3 font-display text-5xl leading-[1.05] font-bold tracking-tight sm:text-6xl lg:text-7xl">
              <span className="text-gradient shimmer">{name}</span>
            </h1>
            {headline && <p className="mt-5 max-w-xl text-lg text-ink-100 sm:text-xl">{headline}</p>}

            {roles.length > 0 && (
              <p className="mt-6 h-7 font-mono text-base text-ink-100 sm:text-lg" aria-label={roles.join(', ')}>
                <span className="text-accent" aria-hidden="true">
                  &gt;{' '}
                </span>
                <TypedRoles roles={roles} />
              </p>
            )}

            <div className="mt-9 flex flex-wrap gap-3">
              {hasProjects && (
                <a href="#projects" className="btn btn-primary" data-magnetic>
                  View my work <FiArrowRight />
                </a>
              )}
              <a href="#contact" className={hasProjects ? 'btn btn-ghost backdrop-blur' : 'btn btn-primary'} data-magnetic>
                Get in touch
              </a>
              {resume?.url && (
                <a href={resume.url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost backdrop-blur" data-magnetic>
                  <FiDownload /> Resume
                </a>
              )}
            </div>

            <div className="mt-9 flex flex-wrap items-center gap-5">
              <SocialLinks socials={socials} email={email} />
              {location && (
                <span className="inline-flex items-center gap-1.5 text-sm text-ink-200">
                  <FiMapPin className="text-accent" /> {location}
                </span>
              )}
              <LiveBadge className="text-ink-200" />
            </div>

            {/* Shortcuts for keyboard people; phones don't need them */}
            <div className="mt-8 hidden flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-300 md:flex">
              <button type="button" onClick={ui.openPalette} className="inline-flex items-center gap-1.5 hover:text-accent">
                <kbd className="kbd">{IS_MAC ? '⌘' : 'Ctrl'}</kbd>
                <kbd className="kbd">K</kbd> search everything
              </button>
              <button type="button" onClick={ui.openTerminal} className="inline-flex items-center gap-1.5 hover:text-accent">
                <kbd className="kbd">`</kbd> open the terminal
              </button>
              <Link to="/os" className="inline-flex items-center gap-1.5 hover:text-accent">
                <FiMonitor /> try AmanOS
              </Link>
            </div>
          </div>
        </div>

        {/* Appears once the sun has gone down */}
        {!reduceMotion && (
          <p
            aria-hidden="true"
            className="absolute inset-x-0 top-[22%] px-6 text-center font-display text-2xl font-semibold text-[#fff8ee] drop-shadow-[0_2px_8px_rgb(0_0_0/0.6)] sm:text-3xl"
            style={{ opacity: 'clamp(0, (var(--p, 0) - 0.62) * 3.2, 1)', transform: 'translateY(calc((1 - var(--p, 0)) * 40px))' }}
          >
            {theme === 'day' ? 'Golden hour.' : 'The sun has set. The stars are out.'}
            <span className="mt-2 block font-sans text-base font-normal text-[#f1e4d8]">Here&apos;s what I&apos;ve been building.</span>
          </p>
        )}

        {/* A scroll hint at the start */}
        {!reduceMotion && (
          <p
            aria-hidden="true"
            className="absolute inset-x-0 bottom-6 flex flex-col items-center gap-1 text-xs text-ink-200"
            style={{ opacity: 'calc(1 - var(--p, 0) * 6)' }}
          >
            {theme === 'day' ? 'Scroll to watch the sunset' : 'Scroll to watch the sun set'}
            <FiArrowDown className="animate-bounce" />
          </p>
        )}
      </div>
    </section>
  );
}
