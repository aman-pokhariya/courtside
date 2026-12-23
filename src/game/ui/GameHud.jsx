// Everything drawn on top of the 3D view during a game: the scorebug, the
// shot meter, the legend card, mode trackers, messages and touch controls.
import { useEffect, useRef, useState } from 'react';
import { BALLS_PER_RACK, formatClock, THREE_POINT_RACKS, WORLD_SPOTS } from '../modes/modes.js';
import { ZONE_LABELS } from '../modes/scoring.js';

// True on phones and tablets, where a finger is the main pointer. Those get the
// on-screen joystick and SHOOT button at every screen size. The controls used
// to depend on width alone, so a phone held sideways (wider than 768 px) got
// keyboard help and no way to move or shoot.
const COARSE_QUERY = '(pointer: coarse)';
function useCoarsePointer() {
  const [coarse, setCoarse] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(COARSE_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(COARSE_QUERY);
    if (!mq) return undefined;
    const onChange = () => setCoarse(mq.matches);
    onChange();
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);
  return coarse;
}

const GRADE_TEXT = { perfect: 'PERFECT', good: 'GOOD', early: 'EARLY', late: 'LATE' };
const GRADE_COLOR = { perfect: '#22e57a', good: '#a3e635', early: '#fbbf24', late: '#f87171' };

// The shot meter reads meterRef every animation frame and writes straight to
// the DOM, so holding Space never re-renders React 60 times a second.
function ShotMeter({ meterRef }) {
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
      const m = meterRef.current;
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
        if (z) {
          const label = ZONE_LABELS[z.zone] ?? '';
          const points = z.zone === 'dunk' ? 'DUNK RANGE' : z.three ? '3 PTS' : '2 PTS';
          zoneRef.current.textContent = `${label.toUpperCase()} · ${z.distance.toFixed(1)} m · ${points}`;
          zoneRef.current.dataset.zone = z.zone;
        }
      }
      frame = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(frame);
  }, [meterRef]);

  return (
    <div className="flex flex-col items-center gap-2" data-hud="meter">
      <div ref={zoneRef} className="rounded-full border border-white/15 bg-black/45 px-3 py-1 font-mono text-[11px] font-bold tracking-[0.16em] text-white/85 backdrop-blur data-[zone=dunk]:border-orange-400/70 data-[zone=dunk]:text-orange-300 data-[zone=deep]:text-amber-300 data-[zone=heave]:text-rose-300" />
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

function VirtualJoystick({ touchInputRef }) {
  const padRef = useRef(null);
  const knobRef = useRef(null);
  const update = (clientX, clientY) => {
    const rect = padRef.current.getBoundingClientRect();
    const max = rect.width / 2 - 14;
    let dx = clientX - (rect.left + rect.width / 2);
    let dy = clientY - (rect.top + rect.height / 2);
    const dist = Math.hypot(dx, dy);
    if (dist > max) {
      dx = (dx / dist) * max;
      dy = (dy / dist) * max;
    }
    touchInputRef.current.x = dx / max;
    touchInputRef.current.y = dy / max;
    knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  const reset = () => {
    touchInputRef.current.x = 0;
    touchInputRef.current.y = 0;
    if (knobRef.current) knobRef.current.style.transform = 'translate(0, 0)';
  };
  return (
    <div
      ref={padRef}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); update(e.clientX, e.clientY); }}
      onPointerMove={(e) => { if (e.buttons > 0 || e.pointerType === 'touch') update(e.clientX, e.clientY); }}
      onPointerUp={reset}
      onPointerCancel={reset}
      className="pointer-events-auto grid size-28 touch-none place-items-center rounded-full border border-white/25 bg-black/40 backdrop-blur-md"
      data-hud="joystick"
      aria-label="Move joystick"
    >
      <div ref={knobRef} className="size-12 rounded-full bg-hoop/90 shadow-lg" />
    </div>
  );
}

function RackTracker({ modeState }) {
  return (
    <div className="flex gap-1 md:gap-2">
      {THREE_POINT_RACKS.map((rack, r) => (
        <div key={rack.label} className={`flex gap-0.5 rounded-lg px-1 py-1 md:gap-1 md:px-1.5 ${r === modeState.rack ? 'bg-white/15 ring-1 ring-gold/70' : 'bg-black/30'}`} title={rack.label}>
          {Array.from({ length: BALLS_PER_RACK }, (_, b) => {
            const done = r < modeState.rack || (r === modeState.rack && b < modeState.ball);
            const money = b === BALLS_PER_RACK - 1;
            return (
              <span
                key={b}
                className={`block size-2 rounded-full md:size-2.5 ${done ? 'bg-white/20' : money ? 'bg-gradient-to-br from-red-500 via-white to-blue-600' : 'bg-hoop'} ${r === modeState.rack && b === modeState.ball ? 'ring-2 ring-white' : ''}`}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

function SpotTracker({ modeState }) {
  return (
    <div className="flex gap-1.5">
      {WORLD_SPOTS.map((spot, i) => (
        <span key={spot.label} className={`grid size-6 place-items-center rounded-full text-[10px] font-black ${i < modeState.spot ? 'bg-green-window text-black' : i === modeState.spot ? 'bg-violet-400 text-black ring-2 ring-white' : 'bg-white/10 text-white/60'}`}>
          {i + 1}
        </span>
      ))}
    </div>
  );
}

export default function GameHud({
  character, mode, modeState, meterRef, feedback, ballState, activeSpot, record, countdown,
  touchInputRef, showControls, onPause, onShootStart, onShootRelease, onRecall, onCamera, onFinish,
}) {
  const fg = modeState.attempts ? Math.round((modeState.makes / modeState.attempts) * 100) : 0;
  const clutch = modeState.timeLeft !== null && modeState.timeLeft <= 10 && modeState.started && !modeState.over;
  const mainValue = mode.id === 'around-world' ? formatClock(modeState.elapsed) : modeState.score;
  const mainLabel = mode.id === 'around-world' ? 'TIME' : 'SCORE';
  const coarse = useCoarsePointer();

  return (
    <div className="pointer-events-none absolute inset-0 select-none">
      {/* Legend card */}
      <div className="absolute top-4 left-4 hidden items-center gap-3 rounded-2xl glass p-2 animate-fade-up sm:flex lg:pr-4" data-hud="legend">
        <div className="grid size-12 place-items-center rounded-xl font-display text-2xl text-white shadow-inner" style={{ background: `linear-gradient(135deg, ${character.kit.jersey}, ${character.kit.trim})` }}>
          {character.number}
        </div>
        <div className="hidden leading-tight lg:block">
          <p className="font-display text-lg tracking-wide">{character.name.toUpperCase()}</p>
          <p className="text-[11px] font-semibold tracking-wider text-ink-300 uppercase">{character.signature.name}</p>
        </div>
      </div>

      {/* Scorebug */}
      <div className="absolute top-16 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 sm:top-4">
        <div className="flex items-stretch overflow-hidden rounded-2xl glass" data-hud="scorebug">
          <div className="hidden flex-col justify-center px-4 py-2 md:flex" style={{ background: `${mode.accent}26` }}>
            <span className="text-[10px] font-bold tracking-[0.2em] text-ink-300">{mode.icon} MODE</span>
            <span className="font-display text-base tracking-wide">{mode.name.toUpperCase()}</span>
          </div>
          <div className="flex flex-col items-center justify-center px-5 py-1">
            <span className="text-[10px] font-bold tracking-[0.2em] text-ink-300">{mainLabel}</span>
            <span className="font-display text-4xl leading-none tabular-nums" data-testid="score">{mainValue}</span>
          </div>
          {modeState.timeLeft !== null && (
            <div className={`flex flex-col items-center justify-center px-5 py-1 ${clutch ? 'bg-red-600/40' : ''}`}>
              <span className="text-[10px] font-bold tracking-[0.2em] text-ink-300">CLOCK</span>
              <span className={`font-mono text-3xl font-bold tabular-nums ${clutch ? 'animate-pulse text-red-300' : ''}`}>{formatClock(modeState.timeLeft)}</span>
            </div>
          )}
          <div className="flex flex-col items-center justify-center bg-white/5 px-4 py-1">
            <span className="text-[10px] font-bold tracking-[0.2em] text-ink-300">STREAK</span>
            <span className={`font-display text-2xl leading-none ${modeState.onFire ? 'text-orange-400 drop-shadow-[0_0_10px_#ff6b1a]' : ''}`}>
              {modeState.onFire ? '🔥' : ''}{modeState.streak}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3 text-[11px] font-semibold tracking-wider text-white/75">
          <span>FG {modeState.makes}/{modeState.attempts} ({fg}%)</span>
          {record && <span className="text-gold">BEST {mode.id === 'around-world' ? `${record.score}s` : record.score}</span>}
          {clutch && character.signature.id === 'mamba-mentality' && <span className="rounded bg-violet-600/70 px-2 py-0.5 text-white">MAMBA MENTALITY</span>}
        </div>
        {mode.id === 'three-point' && <RackTracker modeState={modeState} />}
        {mode.id === 'around-world' && <SpotTracker modeState={modeState} />}
      </div>

      {/* Top-right buttons */}
      <div className="pointer-events-auto absolute top-4 right-4 flex gap-2" data-hud="buttons">
        {onFinish && (
          <button type="button" tabIndex={-1} onClick={onFinish} className="menu-btn !px-3 !py-2 text-xs">Finish</button>
        )}
        <button type="button" tabIndex={-1} onClick={onCamera} className="menu-btn !px-3 !py-2 text-xs" title="Change camera (V)">🎥</button>
        <button type="button" tabIndex={-1} onClick={onPause} className="menu-btn !px-3 !py-2 text-xs" title="Pause (Esc)" data-testid="pause">❚❚</button>
      </div>

      {/* Messages + meter */}
      <div className="absolute bottom-36 left-1/2 flex w-full -translate-x-1/2 flex-col items-center gap-3 px-4 sm:bottom-6 sm:max-w-[calc(100%_-_23rem)] sm:px-0">
        {feedback.text && (
          <p key={feedback.id} className="rounded-xl bg-black/55 px-4 py-2 text-center text-sm font-semibold backdrop-blur animate-fade-up">{feedback.text}</p>
        )}
        {ballState === 'loose' && !mode.autoReturn && (
          <p className="rounded-full bg-amber-500/90 px-4 py-1 text-xs font-black tracking-widest text-black">LOOSE BALL · RUN TO IT OR PRESS R</p>
        )}
        {activeSpot && countdown === null && (
          <p className="text-xs font-bold tracking-widest text-white/80">
            {mode.id === 'three-point' ? `RACK ${activeSpot.index + 1}/5 · ${activeSpot.label.toUpperCase()}${activeSpot.moneyBall ? ' · 💰 MONEY BALL' : ''}` : `SPOT ${activeSpot.index + 1}/${activeSpot.total} · SHOOT FROM THE RING`}
          </p>
        )}
        <ShotMeter meterRef={meterRef} />
      </div>

      {/* Keyboard help */}
      {showControls && !coarse && (
        <div className="absolute bottom-6 left-4 hidden flex-col gap-1.5 rounded-2xl glass p-3 text-[11px] text-ink-300 lg:flex" data-hud="help">
          <span><span className="kbd">W</span><span className="kbd">A</span><span className="kbd">S</span><span className="kbd">D</span> move · <span className="kbd">Shift</span> sprint</span>
          <span><span className="kbd">Space</span> hold &amp; release in the green</span>
          <span>Near the rim: <span className="kbd">Space</span> = dunk</span>
          <span><span className="kbd">Q</span><span className="kbd">E</span> / drag: camera · <span className="kbd">V</span> view</span>
          <span><span className="kbd">R</span> recall ball · <span className="kbd">Esc</span> pause</span>
        </div>
      )}

      {/* Touch controls */}
      <div className={`absolute right-4 bottom-6 left-4 flex items-end justify-between ${coarse ? '' : 'md:hidden'}`} data-hud="touch">
        <VirtualJoystick touchInputRef={touchInputRef} />
        <div className="pointer-events-auto flex items-end gap-3" data-hud="touch-right">
          <button type="button" tabIndex={-1} onClick={onRecall} className="grid size-14 place-items-center rounded-full border border-white/30 bg-black/50 text-xs font-black backdrop-blur">R</button>
          <button
            type="button"
            tabIndex={-1}
            // Capture the finger, so lifting it after sliding off the button
            // still releases the shot (the meter used to keep running).
            onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); onShootStart(); }}
            onPointerUp={(e) => { e.preventDefault(); onShootRelease(); }}
            onPointerCancel={onShootRelease}
            className="grid size-24 touch-none place-items-center rounded-full border-4 border-orange-200 bg-hoop font-display text-lg text-black shadow-[0_0_40px_-6px_#ff6b1a] active:scale-95"
          >
            SHOOT
          </button>
        </div>
      </div>
    </div>
  );
}
