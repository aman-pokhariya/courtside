// Full-screen overlay effects, drawn with HTML on top of the 3D canvas:
// big "SWISH!" / "FROM DOWNTOWN!" callouts, coloured screen-edge flashes, the
// 3-2-1-GO countdown and "NEW RECORD!". The texts appear below the hoop, so
// you can still watch the ball go in.
// It listens to game events, so it needs no props. It never blocks clicks
// (pointer-events: none).
import { useEffect, useRef, useState } from 'react';
import { gameEvents } from '../state/events.js';
import { launchConfetti, launchConfettiCannons } from './confetti.js';

const TONES = {
  gold: '#ffb703',
  green: '#22e57a',
  fire: '#ff6b1a',
  white: '#ffffff',
  ice: '#9be4ff',
  red: '#ff5a4d',
};
const CALL_TONES = {
  set: 'gold', copy: 'ice', copied: 'green', letter: 'red', 'their-letter': 'gold',
  steal: 'green', block: 'green', 'their-steal': 'red', 'their-block': 'red', 'their-point': 'red', clock: 'gold',
  whistle: 'green', 'their-whistle': 'red',
};

const LAYUP_TITLES = { finger: 'FINGER ROLL!', reverse: 'REVERSE!', euro: 'EURO STEP!', floater: 'FLOATER!', power: 'LAID IT IN!' };

const pick = (options) => options[Math.floor(Math.random() * options.length)];

function describeMake(shot) {
  const isLong = shot.three ?? (shot.points ?? 2) >= 3;
  if (shot.zone === 'dunk') return { title: pick(['SLAM DUNK!', 'THROWN DOWN!', 'JAM!']), tone: 'fire' };
  if (shot.zone === 'free') return { title: shot.swish ? 'SWISH!' : 'GOOD!', tone: shot.perfect ? 'green' : 'white' };
  if (shot.style) return { title: LAYUP_TITLES[shot.style], tone: shot.perfect ? 'green' : 'white' };
  if (shot.deep) return { title: 'FROM DOWNTOWN!', tone: 'gold' };
  if (shot.perfect && shot.swish) return { title: 'PERFECT SWISH!', tone: 'green' };
  if (shot.swish) return { title: isLong ? 'SPLASH!' : 'SWISH!', tone: 'white' };
  if (isLong) return { title: 'BANG!', tone: 'gold' };
  if (shot.perfect) return { title: 'PERFECT!', tone: 'green' };
  return { title: pick(['BUCKET!', 'COUNT IT!', 'GOOD!']), tone: 'white' };
}

const BIG = 'clamp(3.2rem, 9vw, 8rem)'; // the size of the biggest callouts
const STYLES = `
@keyframes sfx-callout {
  0% { opacity: 0; transform: translate(-50%, 0) scale(.55) rotate(-4deg); }
  14% { opacity: 1; transform: translate(-50%, 0) scale(1.12) rotate(1deg); }
  24% { transform: translate(-50%, 0) scale(1) rotate(0deg); }
  78% { opacity: 1; transform: translate(-50%, -14px) scale(1); }
  100% { opacity: 0; transform: translate(-50%, -40px) scale(.96); }
}
@keyframes sfx-flash { from { opacity: 1; } to { opacity: 0; } }
@keyframes sfx-count {
  0% { opacity: 0; transform: translate(-50%, -50%) scale(2.2); }
  25% { opacity: 1; transform: translate(-50%, -50%) scale(1); }
  80% { opacity: 1; transform: translate(-50%, -50%) scale(.94); }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(.7); }
}
@keyframes sfx-edge-pulse { 0%, 100% { opacity: .55; } 50% { opacity: 1; } }
@keyframes sfx-shake {
  0%, 100% { transform: translate(0, 0); }
  20% { transform: translate(-10px, 4px) rotate(-2deg); }
  40% { transform: translate(9px, -3px) rotate(2deg); }
  60% { transform: translate(-6px, 2px) rotate(-1deg); }
  80% { transform: translate(4px, -1px); }
}
@keyframes sfx-record {
  0% { opacity: 0; transform: translate(-50%, -50%) scale(.4); }
  12% { opacity: 1; transform: translate(-50%, -50%) scale(1.15); }
  22% { transform: translate(-50%, -50%) scale(1); }
  85% { opacity: 1; }
  100% { opacity: 0; transform: translate(-50%, -50%) scale(1.05); }
}
.sfx-title {
  font-family: Anton, Impact, "Arial Black", sans-serif;
  line-height: .95;
  letter-spacing: .02em;
  white-space: nowrap;
  -webkit-text-stroke: 2px rgba(5, 8, 13, .85);
  paint-order: stroke fill;
}
`;

let nextId = 1;

export default function ScreenFx() {
  const [callouts, setCallouts] = useState([]);
  const [flash, setFlash] = useState(null);       // { key, color, full }
  const [countdown, setCountdown] = useState(null); // { key, value }
  const [onFire, setOnFire] = useState(false);
  const [record, setRecord] = useState(null);     // { key, score }
  const timers = useRef(new Set());

  useEffect(() => {
    const later = (fn, ms) => {
      const id = setTimeout(() => {
        timers.current.delete(id);
        fn();
      }, ms);
      timers.current.add(id);
    };

    // Up to three at once, each on a line of its own.
    const addCallout = (callout) => {
      const id = nextId++;
      setCallouts((list) => {
        const others = list.slice(-2);
        const line = [0, 1, 2].find((free) => others.every((other) => other.line !== free));
        return [...others, { id, line, ...callout }];
      });
      later(() => setCallouts((list) => list.filter((item) => item.id !== id)), callout.duration ?? 1500);
    };

    const flashEdges = (color, full = false) => {
      setFlash({ key: nextId++, color, full });
    };

    const offs = [
      gameEvents.on('shot:result', (shot) => {
        if (!shot.made) return;
        if (shot.callout !== false) {
          const { title, tone } = describeMake(shot);
          const parts = [`+${shot.points ?? 2}`];
          if ((shot.streak ?? 0) >= 2) parts.push(`${shot.streak} IN A ROW`);
          addCallout({ title, sub: parts.join('  ·  '), color: TONES[shot.onFire ? 'fire' : tone], big: Boolean(shot.deep || shot.zone === 'dunk') });
        }
        if (shot.deep) {
          flashEdges(TONES.gold);
          launchConfetti({ count: 90, y: window.innerHeight * 0.95 });
        } else if (shot.perfect) {
          flashEdges(TONES.green);
        }
      }),
      gameEvents.on('shot:release', (release) => {
        if (release.grade === 'perfect' && release.mine) flashEdges(TONES.green);
      }),
      gameEvents.on('match:call', ({ kind, title, sub }) => addCallout({ title, sub: sub.toUpperCase(), color: TONES[CALL_TONES[kind] ?? 'white'], duration: 1700 })),
      gameEvents.on('dunk', (dunk) => {
        if (dunk.shatter) {
          flashEdges('#ffffff', true);
          addCallout({ title: 'GLASS SHATTERED!', sub: 'THE RIM NEVER STOOD A CHANCE', color: TONES.ice, big: true, shake: true, duration: 2200 });
        } else {
          flashEdges(TONES.fire);
        }
      }),
      gameEvents.on('fire:start', ({ modeId }) => {
        setOnFire(true);
        flashEdges(TONES.fire);
        addCallout({ title: 'ON FIRE!', sub: modeId === 'blitz' ? 'DOUBLE POINTS' : 'BIGGER GREEN WINDOW', color: TONES.fire, big: true, duration: 1800 });
      }),
      gameEvents.on('fire:end', () => setOnFire(false)),
      gameEvents.on('game:countdown', ({ value }) => {
        const key = nextId++;
        setCountdown({ key, value });
        later(() => setCountdown((current) => (current?.key === key ? null : current)), value > 0 ? 950 : 800);
      }),
      gameEvents.on('game:buzzer', () => {
        setOnFire(false);
        flashEdges('#ff3b3b');
      }),
      gameEvents.on('game:over', (result) => {
        setOnFire(false);
        if (result.won) launchConfettiCannons();
        if (!result.newRecord) return;
        const key = nextId++;
        setRecord({ key, score: result.score });
        launchConfettiCannons();
        later(() => setRecord((current) => (current?.key === key ? null : current)), 3200);
      }),
    ];

    const pending = timers.current;
    return () => {
      offs.forEach((off) => off());
      pending.forEach(clearTimeout);
      pending.clear();
    };
  }, []);

  return (
    <div aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden', zIndex: 30 }}>
      <style>{STYLES}</style>

      {/* Glowing screen edges while on fire */}
      {onFire && (
        <div style={{
          position: 'absolute', inset: 0,
          boxShadow: 'inset 0 0 140px 30px rgba(255, 90, 20, .55), inset 0 0 40px 8px rgba(255, 190, 60, .45)',
          animation: 'sfx-edge-pulse 1.1s ease-in-out infinite',
        }} />
      )}

      {/* One-shot flash (edges, or the whole screen for a shattered backboard) */}
      {flash && (
        <div
          key={flash.key}
          onAnimationEnd={() => setFlash((current) => (current?.key === flash.key ? null : current))}
          style={{
            position: 'absolute', inset: 0,
            background: flash.full
              ? 'radial-gradient(circle at 50% 40%, rgba(255,255,255,.95), rgba(220,240,255,.55) 55%, rgba(255,255,255,.2))'
              : `radial-gradient(ellipse at center, transparent 55%, ${flash.color}66 85%, ${flash.color}cc 100%)`,
            animation: `sfx-flash ${flash.full ? 0.6 : 0.45}s ease-out forwards`,
          }}
        />
      )}

      {/* Callouts */}
      {callouts.map((callout) => (
        <div
          key={callout.id}
          style={{
            position: 'absolute', left: '50%', top: `calc(30% + ${callout.line} * (${BIG} + 2.4rem))`, textAlign: 'center',
            animation: `sfx-callout ${(callout.duration ?? 1500) / 1000}s cubic-bezier(.2,.8,.2,1) forwards`,
          }}
        >
          <div style={{ animation: callout.shake ? 'sfx-shake .45s ease-in-out 3' : undefined }}>
          <div className="sfx-title" style={{
            fontSize: callout.big ? BIG : 'clamp(2.6rem, 7vw, 6rem)',
            color: callout.color,
            textShadow: `0 0 28px ${callout.color}aa, 0 6px 0 rgba(0,0,0,.35)`,
          }}>
            {callout.title}
          </div>
          {callout.sub && (
            <div style={{
              marginTop: '.4rem', fontWeight: 900, letterSpacing: 'clamp(.08em, .4vw, .28em)', fontSize: 'clamp(.8rem, 1.6vw, 1.15rem)',
              color: '#fff', textShadow: '0 2px 10px rgba(0,0,0,.8)',
            }}>
              {callout.sub}
            </div>
          )}
          </div>
        </div>
      ))}

      {/* 3-2-1-GO */}
      {countdown && (
        <div
          key={countdown.key}
          className="sfx-title"
          style={{
            position: 'absolute', left: '50%', top: '45%',
            fontSize: countdown.value > 0 ? 'clamp(6rem, 20vw, 14rem)' : 'clamp(5rem, 16vw, 11rem)',
            color: countdown.value > 0 ? '#ffffff' : '#22e57a',
            textShadow: countdown.value > 0 ? '0 0 40px rgba(255,183,3,.8)' : '0 0 40px rgba(34,229,122,.9)',
            animation: `sfx-count ${countdown.value > 0 ? 0.95 : 0.8}s cubic-bezier(.2,.8,.2,1) forwards`,
          }}
        >
          {countdown.value > 0 ? countdown.value : 'GO!'}
        </div>
      )}

      {/* NEW RECORD */}
      {record && (
        <div
          key={record.key}
          style={{ position: 'absolute', left: '50%', top: '38%', textAlign: 'center', animation: 'sfx-record 3.2s ease-out forwards' }}
        >
          <div className="sfx-title" style={{ fontSize: 'clamp(3.5rem, 10vw, 9rem)', color: '#ffb703', textShadow: '0 0 40px rgba(255,183,3,.85)' }}>
            NEW RECORD!
          </div>
          {record.score !== undefined && (
            <div style={{ marginTop: '.5rem', fontWeight: 900, letterSpacing: '.3em', fontSize: '1.2rem', color: '#fff' }}>
              {record.score} POINTS
            </div>
          )}
        </div>
      )}
    </div>
  );
}
