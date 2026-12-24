// The score panel of the games against other legends: one row for each side.
import { WORD } from '../match/horse.js';
import { formatClock } from '../modes/modes.js';
import Badge from './Badge.jsx';

// H-O-R-S-E: the letters somebody has so far.
const Letters = ({ count }) => (
  <span className="flex gap-px sm:gap-1" aria-label={`${count} letters`}>
    {[...WORD].map((letter, i) => (
      <span key={letter} className={`grid h-6 w-3 place-items-center rounded-sm font-display text-xs sm:h-8 sm:w-6 sm:rounded sm:text-lg ${i < count ? 'bg-red-600 text-white' : 'bg-white/10 text-white/25'}`}>{letter}</span>
    ))}
  </span>
);

// 3 on 3: the time that is left, and the seconds to shoot.
function Clocks({ clock, shotClock, overtime }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-white/10 px-2.5 py-1 sm:px-3 sm:py-1.5">
      <span className="font-display text-base leading-none tabular-nums sm:text-xl" data-testid="clock">{overtime ? 'OVERTIME' : formatClock(clock).replace(/\.\d$/, '')}</span>
      <span className={`min-w-8 rounded-md px-1.5 py-0.5 text-center font-display text-base leading-none tabular-nums sm:text-xl ${shotClock <= 4 ? 'bg-red-600 text-white' : 'bg-white/10 text-gold'}`} data-testid="shot-clock" aria-label={`${shotClock} seconds to shoot`}>{shotClock}</span>
    </div>
  );
}

// sides: [{ character, active, letters or score, lines }]
export default function VersusPanel({ mode, sides, clocks }) {
  return (
    <div className="absolute top-3 left-3 overflow-hidden rounded-2xl hud-panel animate-fade-up sm:top-4 sm:left-4" data-hud="score">
      <p className="hidden px-3 py-1.5 text-[10px] font-bold tracking-[0.18em] text-white/85 sm:block [@media(max-height:480px)]:hidden" style={{ background: `${mode.accent}26` }}>{mode.name.toUpperCase()}</p>
      {sides.map(({ character, active, letters, score }, i) => (
        <div key={character.id} className={`flex items-center gap-1.5 py-1 pr-1.5 pl-1 sm:gap-3 sm:py-1.5 sm:pr-3 sm:pl-2.5 ${active ? 'bg-white/15' : ''} ${i ? 'border-t border-white/10' : ''}`} data-testid={`side-${i}`} data-active={active}>
          <span className={`h-6 w-1 shrink-0 rounded-full sm:h-7 ${active ? 'bg-gold' : 'bg-transparent'}`} />
          <Badge character={character} className="size-6 rounded-lg text-sm sm:size-8 sm:text-base" />
          <span className="hidden min-w-20 flex-1 font-display text-base tracking-wide sm:block">{mode.teams ? (i ? `TEAM ${character.shortName}` : 'YOUR TEAM') : i ? character.shortName : 'YOU'}</span>
          {letters !== undefined ? <Letters count={letters} /> : <span className="min-w-8 text-right font-display text-2xl leading-none tabular-nums sm:text-3xl" data-testid={`score-${i}`}>{score}</span>}
        </div>
      ))}
      {clocks && <Clocks {...clocks} />}
    </div>
  );
}
