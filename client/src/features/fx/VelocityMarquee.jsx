// Two giant lines of text sliding in opposite directions (Part 23). They drift
// slowly on their own, race when you scroll fast, and turn around when you
// scroll back up: "scroll velocity" (how fast the page is moving).
//
// Each line holds its text twice. When it has slid one full copy, it jumps back
// by exactly that width, which looks seamless: an endless loop.
import { useEffect, useRef } from 'react';
import { onScrollFrame } from '../../lib/scrollFrame.js';
import { useFx } from './fxStore.js';

function Row({ words, outlined, rowRef }) {
  const content = words.map((word, index) => (
    <span key={index} className="flex items-center gap-8">
      <span className={outlined && index % 2 === 0 ? 'marquee-outline' : ''}>{word}</span>
      <span className="text-accent">✦</span>
    </span>
  ));
  return (
    <div ref={rowRef} className="flex w-max gap-8 pr-8 will-change-transform">
      <div className="flex shrink-0 gap-8">{content}</div>
      <div className="flex shrink-0 gap-8" aria-hidden="true">
        {content}
      </div>
    </div>
  );
}

export default function VelocityMarquee({ top, bottom }) {
  const { crazy } = useFx();
  const boxRef = useRef(null);
  const topRef = useRef(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    if (!crazy) return undefined;
    const rows = [
      { element: topRef.current, x: 0, sign: -1, half: 0 },
      { element: bottomRef.current, x: 0, sign: 1, half: 0 },
    ];
    // The animation itself never measures anything, because a measurement right
    // after a write makes the browser lay the page out again (lib/scrollFrame.js).
    // The widths are measured only when they change, and the scroll position
    // arrives with the other scroll effects.
    const resizeObserver = new ResizeObserver(() => {
      for (const row of rows) row.half = row.element.scrollWidth / 2;
    });
    rows.forEach((row) => resizeObserver.observe(row.element));
    let scrollY = window.scrollY;
    const stopScroll = onScrollFrame(
      () => window.scrollY,
      (y) => {
        scrollY = y;
      },
    );

    let frame = 0;
    let lastY = scrollY;
    let lastTime = performance.now();
    let velocity = 0;
    let direction = 1;
    let visible = false;

    const loop = (now) => {
      const dt = Math.min(64, now - lastTime) / 1000; // seconds since the last frame
      lastTime = now;
      const scrolled = scrollY - lastY;
      lastY = scrollY;
      if (scrolled !== 0) direction = scrolled > 0 ? 1 : -1;
      // Smooth the speed, so a single jerky scroll doesn't make it twitch.
      velocity += (Math.abs(scrolled) / Math.max(dt, 0.001) - velocity) * 0.1;
      const speed = (40 + Math.min(velocity, 3000) * 0.35) * direction; // pixels per second
      for (const row of rows) {
        if (!row.half) continue; // not measured yet
        row.x = (row.x + speed * row.sign * dt) % row.half;
        if (row.x > 0) row.x -= row.half;
        row.element.style.transform = `translate3d(${row.x}px, 0, 0)`;
      }
      frame = visible ? requestAnimationFrame(loop) : 0;
    };

    // Only animate while the band is on screen.
    const observer = new IntersectionObserver((entries) => {
      visible = entries.at(-1).isIntersecting; // the newest entry (a call can bring several)
      if (visible && !frame) {
        lastTime = performance.now();
        lastY = window.scrollY;
        frame = requestAnimationFrame(loop);
      }
    });
    observer.observe(boxRef.current);
    return () => {
      observer.disconnect();
      resizeObserver.disconnect();
      stopScroll();
      cancelAnimationFrame(frame);
    };
  }, [crazy]);

  return (
    <section ref={boxRef} aria-label="What I do" className="relative overflow-hidden border-y border-white/10 py-8 select-none sm:py-12">
      <div className="space-y-4 font-display text-5xl font-bold tracking-tight whitespace-nowrap text-ink-100 uppercase sm:text-7xl lg:text-8xl">
        <Row words={top} outlined rowRef={topRef} />
        <Row words={bottom} rowRef={bottomRef} />
      </div>
    </section>
  );
}
