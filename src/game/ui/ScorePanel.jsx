// The score panel: one small box in the top-left corner, like on TV.
// The hoop is nearly always near the top centre of the picture, so that part
// of the screen has to stay free (scripts/e2e/smoke.mjs checks it).
import { BALLS_PER_RACK, formatClock, THREE_POINT_RACKS, WORLD_SPOTS } from '../modes/modes.js';

// Phones held upright: label left, number right. Everything else: number under its label.
function Cell({ label, children, className = '' }) {
  return (
    <div className={`flex items-center justify-between gap-2 px-3 py-0.5 sm:flex-col sm:justify-center sm:gap-0 sm:px-4 sm:py-1.5 ${className}`}>
      <span className="text-[9px] font-bold tracking-[0.18em] text-ink-300 sm:text-[10px]">{label}</span>
      {children}
    </div>
  );
}

// Five bars = the racks, five balls = what is left on this one.
function RackTracker({ modeState }) {
  return (
    <div className="flex flex-col gap-1.5" data-testid="racks">
      <div className="flex gap-1">
        {THREE_POINT_RACKS.map((rack, r) => (
          <span key={rack.label} title={rack.label} className={`h-1 flex-1 rounded-full ${r < modeState.rack ? 'bg-white/70' : r === modeState.rack ? 'bg-gold' : 'bg-white/20'}`} />
        ))}
      </div>
      <div className="flex justify-between sm:justify-start sm:gap-2">
        {Array.from({ length: BALLS_PER_RACK }, (_, b) => {
          const money = b === BALLS_PER_RACK - 1;
          return (
            <span
              key={b}
              className={`block size-3 rounded-full ${b < modeState.ball ? 'bg-white/20' : money ? 'bg-gradient-to-br from-red-500 via-white to-blue-600' : 'bg-hoop'} ${b === modeState.ball ? 'ring-2 ring-white' : ''}`}
            />
          );
        })}
      </div>
    </div>
  );
}

function SpotTracker({ modeState }) {
  return (
    <div className="flex gap-1">
      {WORLD_SPOTS.map((spot, i) => (
        <span key={spot.label} className={`grid size-2.5 place-items-center rounded-full text-[10px] font-black sm:size-5 ${i < modeState.spot ? 'bg-green-window text-black' : i === modeState.spot ? 'bg-violet-400 text-black' : 'bg-white/15 text-white/70'}`}>
          <span className="hidden sm:inline">{i + 1}</span>
        </span>
      ))}
    </div>
  );
}

export default function ScorePanel({ character, mode, modeState, record }) {
  const race = mode.id === 'around-world';
  const fg = modeState.attempts ? Math.round((modeState.makes / modeState.attempts) * 100) : 0;
  const clutch = modeState.timeLeft !== null && modeState.timeLeft <= 10 && modeState.started && !modeState.over;
  return (
    <div className="absolute top-3 left-3 w-[7.5rem] overflow-hidden rounded-2xl hud-panel animate-fade-up sm:top-4 sm:left-4 sm:w-auto" data-hud="score">
      {/* Who and what. Left out on phones, where every centimetre counts. */}
      <div className="hidden items-center gap-2.5 px-3 py-2 sm:flex [@media(max-height:480px)]:hidden" style={{ background: `${mode.accent}26` }}>
        <span className="grid size-9 shrink-0 place-items-center rounded-lg font-display text-lg text-white" style={{ background: `linear-gradient(135deg, ${character.kit.jersey}, ${character.kit.trim})`, textShadow: '0 1px 3px rgb(0 0 0 / .7)' }}>
          {character.number}
        </span>
        <span className="leading-tight">
          <span className="block font-display text-base tracking-wide">{character.name.toUpperCase()}</span>
          <span className="block text-[10px] font-bold tracking-[0.14em] text-ink-300">{mode.name.toUpperCase()}</span>
        </span>
      </div>

      <div className="flex flex-col py-1 sm:flex-row sm:py-0">
        <Cell label={race ? 'TIME' : 'SCORE'} className="sm:flex-1">
          <span className="font-display text-2xl leading-none tabular-nums sm:text-4xl" data-testid="score">{race ? formatClock(modeState.elapsed) : modeState.score}</span>
        </Cell>
        {modeState.timeLeft !== null && (
          <Cell label="CLOCK" className={`sm:flex-1 ${clutch ? 'bg-red-600/40' : ''}`}>
            <span className={`font-mono text-lg leading-none font-bold tabular-nums sm:text-3xl ${clutch ? 'animate-pulse text-red-300' : ''}`}>{formatClock(modeState.timeLeft)}</span>
          </Cell>
        )}
        <Cell label="STREAK">
          <span className={`font-display text-lg leading-none sm:text-2xl ${modeState.onFire ? 'text-orange-400' : ''}`}>{modeState.onFire ? '🔥' : ''}{modeState.streak}</span>
        </Cell>
      </div>

      <div className="flex flex-col gap-1.5 bg-black/25 px-3 py-1.5 text-[10px] font-semibold tracking-wider text-white/80 sm:text-[11px]">
        {mode.id === 'three-point' && <RackTracker modeState={modeState} />}
        {race && <SpotTracker modeState={modeState} />}
        <div className="flex flex-wrap justify-between gap-x-4">
          <span>FG {modeState.makes}/{modeState.attempts} ({fg}%)</span>
          {record && <span className="text-gold">BEST {race ? `${record.score}s` : record.score}</span>}
        </div>
      </div>

      {modeState.onFire && (
        <p className="bg-gradient-to-r from-[#ff3d00] via-[#ff8a00] to-[#ffcc00] px-3 py-1 text-center text-[10px] font-black tracking-[0.16em] text-[#1b0600]">
          ON FIRE<span className="hidden sm:inline"> · {mode.id === 'blitz' ? 'DOUBLE POINTS' : 'BIGGER GREEN'}</span>
        </p>
      )}
      {clutch && character.signature.id === 'mamba-mentality' && (
        <p className="bg-violet-700 px-3 py-1 text-center text-[10px] font-black tracking-[0.1em]">MAMBA MENTALITY</p>
      )}
    </div>
  );
}
