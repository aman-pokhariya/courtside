// The bar that fills while you hold the shoot button, and the small label
// above it that says how far away you are and what a shot is worth.
//
// It reads the court's meter every animation frame and writes straight to the
// DOM, so holding Space never re-renders React 60 times a second.
import { useEffect, useRef } from 'react';
import { ZONE_LABELS } from '../modes/scoring.js';

const GRADE_TEXT = { perfect: 'PERFECT', good: 'GOOD', early: 'EARLY', late: 'LATE' };
const GRADE_COLOR = { perfect: '#22e57a', good: '#a3e635', early: '#fbbf24', late: '#f87171' };

// Against others: how much does a defender bother a shot from here?
const guardLabel = (pressure) => (pressure === null || pressure === undefined ? '' : pressure < 0.12 ? 'OPEN' : pressure < 0.42 ? 'GUARDED' : 'TIGHT');

const usualPoints = ({ zone, three }) => (zone === 'dunk' ? 'DUNK RANGE' : three ? '3 PTS' : '2 PTS');

export default function ShotMeter({ meter, pointsOf = usualPoints }) {
  const wrapRef = useRef(null);
  const fillRef = useRef(null);
  const needleRef = useRef(null);
  const windowRef = useRef(null);
  const perfectRef = useRef(null);
  const gradeRef = useRef(null);
  const zoneRef = useRef(null);

  useEffect(() => {
    let frame;
    const loop = () => {
      const m = meter;
      const sinceRelease = m.lastAt ? performance.now() - m.lastAt : Infinity;
      const showing = m.charging || sinceRelease < 900;
      if (wrapRef.current) {
        wrapRef.current.style.opacity = showing ? '1' : '0';
        wrapRef.current.style.transform = showing ? 'translateY(0) scale(1)' : 'translateY(10px) scale(.96)';
      }
      const power = m.charging ? m.power : m.lastPower ?? 0;
      if (fillRef.current) fillRef.current.style.width = `${power * 100}%`;
      if (needleRef.current) needleRef.current.style.left = `${power * 100}%`;
      if (m.window && windowRef.current) {
        windowRef.current.style.left = `${m.window.start * 100}%`;
        windowRef.current.style.width = `${(m.window.end - m.window.start) * 100}%`;
        perfectRef.current.style.left = `${m.window.perfectStart * 100}%`;
        perfectRef.current.style.width = `${(m.window.perfectEnd - m.window.perfectStart) * 100}%`;
      }
      if (gradeRef.current) {
        const grade = !m.charging && sinceRelease < 900 ? m.lastGrade : null;
        gradeRef.current.textContent = grade ? GRADE_TEXT[grade] : 'RELEASE IN THE GREEN';
        gradeRef.current.style.color = grade ? GRADE_COLOR[grade] : 'rgb(255 255 255 / .55)';
      }
      if (zoneRef.current) {
        const z = m.charging ? m.zone : m.live;
        zoneRef.current.style.visibility = z ? 'visible' : 'hidden';
        if (z) {
          const guarded = guardLabel(m.pressure);
          zoneRef.current.textContent = [(ZONE_LABELS[z.zone] ?? '').toUpperCase(), guarded ? '' : `${z.distance.toFixed(1)} m`, pointsOf(z), guarded].filter(Boolean).join(' · ');
          zoneRef.current.dataset.guard = guarded;
          zoneRef.current.dataset.zone = z.zone;
        }
      }
      frame = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(frame);
  }, [meter, pointsOf]);

  return (
    <div className="flex flex-col items-center gap-2" data-hud="meter">
      <div ref={zoneRef} className="rounded-full border border-white/15 bg-black/45 px-3 py-1 font-mono text-[11px] font-bold tracking-[0.16em] text-white/85 backdrop-blur data-[zone=dunk]:border-orange-400/70 data-[zone=dunk]:text-orange-300 data-[zone=deep]:text-amber-300 data-[zone=heave]:text-rose-300 data-[guard=OPEN]:text-green-window data-[guard=TIGHT]:text-red-400" />
      <div ref={wrapRef} className="w-[min(86vw,440px)] opacity-0 transition-all duration-200 sm:w-[min(440px,calc(100vw_-_23rem))]">
        <div className="relative h-5 overflow-hidden rounded-full border border-white/25 bg-black/60 shadow-[0_10px_40px_-10px_rgba(0,0,0,.9)]">
          <div ref={windowRef} className="absolute inset-y-0 bg-green-window/55" />
          <div ref={perfectRef} className="absolute inset-y-0 bg-green-window shadow-[0_0_18px_#22e57a]" />
          {/* One flat colour: Chrome and Edge needed 0.3 s to draw a gradient here for the first time, which froze the first shot. */}
          <div ref={fillRef} className="absolute inset-y-0 left-0 bg-white/20" />
          <div ref={needleRef} className="absolute -top-1 h-7 w-1.5 -translate-x-1/2 rounded bg-white shadow-[0_0_12px_white]" />
        </div>
        <p ref={gradeRef} className="mt-1.5 text-center font-display text-base tracking-[0.2em]" />
      </div>
    </div>
  );
}
