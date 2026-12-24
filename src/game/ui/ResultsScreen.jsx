import { sfx } from '../audio/sfx.js';

export function Stat({ label, value }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 px-3 py-3 text-center">
      <p className="font-display text-3xl">{value}</p>
      <p className="text-[10px] font-bold tracking-[0.2em] text-ink-400">{label}</p>
    </div>
  );
}

export function ResultButtons({ onRestart, onChangeMode, onChangeLegend, onChangeVenue, onQuit }) {
  const click = (fn) => () => { sfx.uiSelect(); fn(); };
  return (
    <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
      <button type="button" autoFocus onClick={click(onRestart)} className="menu-btn menu-btn-primary sm:col-span-2">Play again</button>
      <button type="button" onClick={click(onChangeLegend)} className="menu-btn">Change legend</button>
      <button type="button" onClick={click(onChangeVenue)} className="menu-btn">Change venue</button>
      <button type="button" onClick={click(onChangeMode)} className="menu-btn">Change mode</button>
      <button type="button" onClick={click(onQuit)} className="menu-btn">Title screen</button>
    </div>
  );
}

export default function ResultsScreen({ mode, character, modeState, results, ...actions }) {
  const fg = modeState.attempts ? Math.round((modeState.makes / modeState.attempts) * 100) : 0;
  const isTime = mode.id === 'around-world';
  // Times in seconds, like the record book (formatClock gave "1:23s").
  const score = isTime ? `${Number(results.score).toFixed(1)}s` : results.score;
  const best = results.previousBest ? (isTime ? `${results.previousBest.score}s` : results.previousBest.score) : '—';
  return (
    <div className="pointer-events-auto absolute inset-0 z-40 grid place-items-center overflow-y-auto bg-black/65 p-4 backdrop-blur-md" role="dialog" aria-modal="true" aria-label="Results">
      <div className="w-full max-w-xl rounded-3xl glass p-6 animate-pop sm:p-8">
        <p className="text-xs font-bold tracking-[0.3em] text-ink-400">{mode.icon} {mode.name.toUpperCase()} · FINAL</p>
        <div className="mt-2 flex items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-6xl leading-none tracking-wide sm:text-7xl" data-testid="final-score">{score}</h2>
            <p className="mt-1 text-sm text-ink-300">{isTime ? 'to go around the world' : 'points'} with {character.name}</p>
          </div>
          <div className="grid size-20 shrink-0 place-items-center rounded-2xl font-display text-4xl text-white" style={{ background: `linear-gradient(135deg, ${character.kit.jersey}, ${character.kit.trim})` }}>
            {character.number}
          </div>
        </div>
        {results.newRecord ? (
          <p className="mt-4 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-2 text-center font-display text-xl tracking-widest text-black animate-pop">🏆 NEW RECORD!</p>
        ) : (
          <p className="mt-4 text-center text-sm text-ink-300">Record to beat: <span className="font-bold text-gold">{best}</span></p>
        )}
        {modeState.buzzerBeater && <p className="mt-2 text-center font-display text-lg tracking-widest text-orange-300">BUZZER BEATER!</p>}
        <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-6">
          <Stat label="MAKES" value={modeState.makes} />
          <Stat label="SHOTS" value={modeState.attempts} />
          <Stat label="FG %" value={fg} />
          <Stat label="THREES" value={modeState.threes} />
          <Stat label="PERFECT" value={modeState.perfects} />
          <Stat label="BEST RUN" value={modeState.bestStreak} />
        </div>
        {modeState.longestMake > 0 && <p className="mt-3 text-center text-xs text-ink-400">Longest make: {modeState.longestMake.toFixed(1)} m{modeState.dunks ? ` · Dunks: ${modeState.dunks}` : ''}</p>}
        <ResultButtons {...actions} />
      </div>
    </div>
  );
}
