// Pick a game mode. Shows each mode's rules and your record.
import { useEffect, useState } from 'react';
import { getCharacter } from '../characters/roster.js';
import { MODES } from '../modes/modes.js';
import { gameEvents } from '../state/events.js';
import { store, useGameStore } from '../state/store.js';
import { MenuBackdrop } from './TitleScreen.jsx';

export default function ModeSelect() {
  const character = getCharacter(useGameStore((s) => s.characterId));
  const records = useGameStore((s) => s.records);
  const lastMode = useGameStore((s) => s.modeId);
  const [index, setIndex] = useState(() => Math.max(0, MODES.findIndex((m) => m.id === lastMode)));

  const start = (i = index) => {
    gameEvents.emit('ui:select');
    store.startGame(MODES[i].id);
  };
  const back = () => {
    gameEvents.emit('ui:back');
    store.setScreen('venue');
  };

  useEffect(() => {
    const onKey = (e) => {
      if (['ArrowRight', 'ArrowDown', 'KeyD', 'KeyS'].includes(e.code)) { setIndex((i) => (i + 1) % MODES.length); gameEvents.emit('ui:hover'); }
      if (['ArrowLeft', 'ArrowUp', 'KeyA', 'KeyW'].includes(e.code)) { setIndex((i) => (i - 1 + MODES.length) % MODES.length); gameEvents.emit('ui:hover'); }
      if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) { e.preventDefault(); start(); }
      if (e.code === 'Escape') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="relative flex h-full flex-col overflow-y-auto">
      <MenuBackdrop accent={MODES[index].accent} />
      <header className="relative z-10 flex items-center justify-between px-5 pt-5">
        <button type="button" onClick={back} className="menu-btn !px-4 !py-2 text-xs">← Venues</button>
        <h1 className="font-display text-3xl tracking-[0.12em] sm:text-4xl">SELECT MODE</h1>
        <span className="flex items-center gap-2 rounded-xl glass px-3 py-1.5 text-xs font-bold">
          <span className="grid size-7 place-items-center rounded-lg font-display text-sm text-white" style={{ background: character.kit.jersey }}>{character.number}</span>
          {character.name}
        </span>
      </header>

      <div className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 content-center gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        {MODES.map((mode, i) => {
          const record = records[mode.id];
          const active = i === index;
          return (
            <button
              key={mode.id}
              type="button"
              onClick={() => (active ? start(i) : setIndex(i))}
              onMouseEnter={() => { if (!active) { setIndex(i); gameEvents.emit('ui:hover'); } }}
              data-testid={`mode-${mode.id}`}
              className={`flex min-h-[320px] flex-col rounded-3xl border p-5 text-left transition duration-300 ${active ? '-translate-y-2 border-white/60 bg-white/10 shadow-[0_30px_80px_-30px_var(--glow)]' : 'border-white/10 bg-black/30'}`}
              style={{ '--glow': mode.accent }}
            >
              <span className="text-5xl">{mode.icon}</span>
              <span className="mt-4 font-display text-3xl leading-none tracking-wide">{mode.name.toUpperCase()}</span>
              <span className="mt-2 text-sm font-semibold" style={{ color: mode.accent }}>{mode.tagline}</span>
              <span className="mt-3 text-xs leading-relaxed text-ink-300">{mode.description}</span>
              <ul className="mt-3 flex flex-col gap-1 text-xs text-ink-300">
                {mode.rules.map((rule) => <li key={rule}>• {rule}</li>)}
              </ul>
              <span className="mt-auto pt-4 text-xs font-bold tracking-wider text-ink-400">
                RECORD: {record ? <b className="text-gold">{record.score}{mode.unit === 's' ? 's' : ''} ({getCharacter(record.characterId).shortName})</b> : '—'}
              </span>
              {active && <span className="menu-btn menu-btn-primary mt-3 !py-2.5 text-sm">Start ▶</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
