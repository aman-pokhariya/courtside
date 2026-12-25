// The score panel of the games against other legends: one row for each side.
import { WORD } from '../match/horse.js';
import { minutes } from '../modes/modes.js';
import Badge from './Badge.jsx';

// H-O-R-S-E: the letters somebody has so far.
const Letters = ({ count }) => (
  <span className="flex gap-px sm:gap-1" aria-label={`${count} letters`}>
    {[...WORD].map((letter, i) => (
      <span key={letter} className={`grid h-6 w-3 place-items-center rounded-sm font-display text-xs sm:h-8 sm:w-6 sm:rounded sm:text-lg ${i < count ? 'bg-red-600 text-white' : 'bg-white/10 text-white/25'}`}>{letter}</span>
    ))}
  </span>
);

// 3 on 3: the time that is left, and the seconds to shoot (null: the clock is
// dark, the quarter ends sooner). quarter: only with NBA rules
function Clocks({ clock, shotClock, overtime, quarter }) {
  const period = !quarter ? '' : overtime ? 'OT' : `Q${quarter}`;
  const isDark = shotClock === null;
  return (
    <div className="flex items-center justify-between gap-3 border-t border-white/10 px-2.5 py-1 font-display text-base leading-none tabular-nums sm:px-3 sm:py-1.5 sm:text-xl">
      <span className="flex gap-1.5 sm:gap-2">
        {period && <span className="text-ink-300" data-testid="quarter">{period}</span>}
        <span data-testid="clock">{overtime && !quarter ? 'OVERTIME' : minutes(clock)}</span>
      </span>
      <span className={`min-w-8 rounded-md px-1.5 py-0.5 text-center ${isDark ? 'bg-white/5 text-white/30' : shotClock <= 4 ? 'bg-red-600 text-white' : 'bg-white/10 text-gold'}`} data-testid="shot-clock" aria-label={isDark ? 'The shot clock is off' : `${shotClock} seconds to shoot`}>{isDark ? '–' : shotClock}</span>
    </div>
  );
}

// NBA rules: the fouls of a team in this quarter. bonus: the others have too
// many, so every foul on this team gives free throws.
const Fouls = ({ count, bonus }) => (
  <span className="text-[9px] leading-none font-bold tracking-wider text-ink-300 sm:text-[10px]" data-testid="fouls">
    FOULS {count}
    {bonus && <span className="mt-0.5 block text-gold sm:mt-0 sm:ml-1.5 sm:inline">BONUS</span>}
  </span>
);

// sides: [{ character, active, letters or score, lines }]
export default function VersusPanel({ mode, sides, clocks }) {
  return (
    <div className="absolute top-3 left-3 overflow-hidden rounded-2xl hud-panel animate-fade-up sm:top-4 sm:left-4" data-hud="score">
      <p className="hidden px-3 py-1.5 text-[10px] font-bold tracking-[0.18em] text-white/85 sm:block [@media(max-height:480px)]:hidden" style={{ background: `${mode.accent}26` }}>{mode.name.toUpperCase()}</p>
      {sides.map(({ character, active, letters, score, fouls, bonus }, i) => (
        <div key={character.id} className={`flex items-center gap-1.5 py-1 pr-1.5 pl-1 sm:gap-3 sm:py-1.5 sm:pr-3 sm:pl-2.5 ${active ? 'bg-white/15' : ''} ${i ? 'border-t border-white/10' : ''}`} data-testid={`side-${i}`} data-active={active}>
          <span className={`h-6 w-1 shrink-0 rounded-full sm:h-7 ${active ? 'bg-gold' : 'bg-transparent'}`} />
          <Badge character={character} className="size-6 rounded-lg text-sm sm:size-8 sm:text-base" />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:min-w-20">
            <span className="hidden font-display text-base leading-tight tracking-wide sm:block">{mode.teams ? (i ? `TEAM ${character.shortName}` : 'YOUR TEAM') : i ? character.shortName : 'YOU'}</span>
            {fouls !== undefined && <Fouls count={fouls} bonus={bonus} />}
          </span>
          {letters !== undefined ? <Letters count={letters} /> : <span className="min-w-8 text-right font-display text-2xl leading-none tabular-nums sm:text-3xl" data-testid={`score-${i}`}>{score}</span>}
        </div>
      ))}
      {clocks && <Clocks {...clocks} />}
    </div>
  );
}
