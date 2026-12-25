// Pick your legend: roster on the left, a 3D turntable in the middle,
// ratings and signature ability on the right.
import { lazy, Suspense, useEffect, useState } from 'react';
import { getOverall, ROSTER } from '../characters/roster.js';
import { loadPreview, venueAhead } from '../loading/ahead.js';
import { gameEvents } from '../state/events.js';
import { store, useGameStore } from '../state/store.js';
import { MenuBackdrop } from './TitleScreen.jsx';

const CharacterPreview = lazy(loadPreview);

const STAT_LABELS = [
  ['three', '3-POINT'], ['mid', 'MID-RANGE'], ['inside', 'INSIDE'], ['dunk', 'DUNK'],
  ['release', 'RELEASE'], ['speed', 'SPEED'], ['handles', 'HANDLES'],
];

function StatBar({ label, value, accent }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-24 shrink-0 text-[11px] font-bold tracking-[0.14em] text-ink-300">{label}</span>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${value}%`, background: `linear-gradient(90deg, ${accent}99, ${accent})` }} />
      </div>
      <span className="w-8 text-right font-mono text-sm font-bold">{value}</span>
    </div>
  );
}

export default function CharacterSelect() {
  const savedId = useGameStore((s) => s.characterId);
  const [index, setIndex] = useState(() => Math.max(0, ROSTER.findIndex((p) => p.id === savedId)));
  const [closeUp, setCloseUp] = useState(false);
  const player = ROSTER[index];
  // Most people play where they played last time.
  useEffect(() => { venueAhead(store.get().venueId); }, []);

  const choose = (i) => {
    setIndex(i);
    gameEvents.emit('ui:hover');
  };
  const toggleCloseUp = () => {
    setCloseUp((on) => !on);
    gameEvents.emit('ui:hover');
  };
  const confirm = () => {
    gameEvents.emit('ui:select');
    store.pickCharacter(player.id);
    store.setScreen('venue');
  };
  const back = () => {
    gameEvents.emit('ui:back');
    store.setScreen('title');
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.code === 'ArrowRight' || e.code === 'KeyD') choose((index + 1) % ROSTER.length);
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') choose((index - 1 + ROSTER.length) % ROSTER.length);
      if (e.code === 'ArrowDown' || e.code === 'KeyS') choose((index + 2) % ROSTER.length);
      if (e.code === 'ArrowUp' || e.code === 'KeyW') choose((index - 2 + ROSTER.length) % ROSTER.length);
      // Ignore auto-repeat: holding Enter used to race through every menu.
      if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) { e.preventDefault(); confirm(); }
      if (e.code === 'KeyF' && !e.repeat) toggleCloseUp();
      if (e.code === 'Escape') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      <MenuBackdrop accent={player.accent} />
      <header className="relative z-10 flex items-center justify-between px-5 pt-5">
        {/* Here Enter and Space go back. Everywhere else they pick the legend. */}
        <button type="button" onClick={back} onKeyDown={(e) => { if (e.code === 'Enter' || e.code === 'Space') e.stopPropagation(); }} className="menu-btn whitespace-nowrap !px-4 !py-2 text-xs">← Back</button>
        <h1 className="whitespace-nowrap font-display text-xl tracking-[0.12em] min-[380px]:text-2xl sm:text-4xl">CHOOSE YOUR LEGEND</h1>
        <span className="hidden text-xs text-ink-400 lg:block"><span className="kbd">←</span> <span className="kbd">→</span> browse · <span className="kbd">Enter</span> pick</span>
      </header>

      {/* Small screens scroll as a whole; held sideways, the cards and the preview sit side by side. */}
      <div className="relative z-10 grid min-h-0 flex-1 gap-4 p-4 max-lg:overflow-y-auto max-lg:landscape:grid-cols-2 lg:grid-cols-[minmax(250px,320px)_1fr_minmax(280px,360px)] lg:p-5">
        {/* Roster */}
        <div className="grid grid-cols-4 content-start gap-2 lg:grid-cols-2 lg:overflow-y-auto">
          {ROSTER.map((p, i) => (
            <button
              key={p.id}
              type="button"
              onClick={() => choose(i)}
              onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setIndex(i); }}
              onDoubleClick={confirm}
              data-testid={`legend-${p.id}`}
              className={`group relative overflow-hidden rounded-2xl border p-2.5 text-left transition ${i === index ? 'scale-[1.03] border-white/70 shadow-[0_0_30px_-6px_var(--glow)]' : 'border-white/10 opacity-80 hover:opacity-100'}`}
              style={{ background: `linear-gradient(150deg, ${p.kit.jersey}, ${p.kit.jersey}cc 55%, ${p.kit.trim}aa)`, '--glow': p.accent }}
              aria-pressed={i === index}
            >
              {/* A dark fade behind the white text, stronger on white kits (Iverson). */}
              <span className={`absolute inset-0 bg-gradient-to-t from-black/75 ${p.kit.jersey === '#ffffff' ? 'via-black/50 to-black/55' : 'via-black/30 to-black/10'}`} />
              <span className="absolute -top-2 -right-1 font-display text-6xl leading-none opacity-30" style={{ color: p.kit.number, WebkitTextStroke: '1px rgba(0,0,0,.35)' }}>{p.number}</span>
              <span className="relative block text-[10px] font-black tracking-widest text-white/90 [text-shadow:0_1px_4px_rgba(0,0,0,.8)]">{p.position} · OVR {getOverall(p.stats)}</span>
              <span className="relative mt-3 block font-display text-lg leading-tight text-white [text-shadow:0_2px_8px_rgba(0,0,0,.6)] sm:text-xl">{p.shortName}</span>
              <span className="relative block truncate text-[10px] font-semibold text-white/85 [text-shadow:0_1px_4px_rgba(0,0,0,.8)]">{p.nickname}</span>
            </button>
          ))}
        </div>

        {/* 3D preview */}
        <div className="relative min-h-[260px] overflow-hidden rounded-3xl max-lg:landscape:min-h-[210px] border border-white/10 bg-black/20">
          <Suspense fallback={<div className="grid h-full place-items-center text-ink-400">Loading legend…</div>}>
            <CharacterPreview character={player} view={closeUp ? 'face' : 'full'} className="absolute inset-0" />
          </Suspense>
          <button type="button" onClick={(e) => { toggleCloseUp(); if (e.detail) e.currentTarget.blur(); }} onKeyDown={(e) => { if (e.code === 'Space' || e.code === 'Enter') e.stopPropagation(); }} aria-pressed={closeUp} data-testid="close-up" className="menu-btn absolute right-4 top-4 z-10 !px-4 !py-2 text-xs">
            {closeUp ? 'Full body' : 'Face close-up'} <span className="kbd ml-1 max-lg:!hidden">F</span>
          </button>
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-4 lg:p-5">
            <p className="font-mono text-xs font-bold tracking-[0.12em] lg:tracking-[0.3em]" style={{ color: player.accent }}>#{player.number} · {player.position} · {player.heightLabel} · {player.era}</p>
            <h2 className="font-display text-3xl leading-none tracking-wide lg:text-6xl">{player.name.toUpperCase()}</h2>
            <p className="text-sm font-semibold text-ink-300">“{player.nickname}”</p>
          </div>
        </div>

        {/* Ratings */}
        <div className="flex flex-col gap-4 rounded-3xl glass p-5 max-lg:landscape:col-span-2 lg:overflow-y-auto">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold tracking-[0.25em] text-ink-400">RATINGS</span>
            <span className="rounded-lg px-3 py-1 font-display text-2xl text-black" style={{ background: player.accent }}>{getOverall(player.stats)}</span>
          </div>
          <div className="flex flex-col gap-2.5">
            {STAT_LABELS.map(([key, label]) => <StatBar key={key} label={label} value={player.stats[key]} accent={player.accent} />)}
          </div>
          <div className="rounded-2xl border p-4" style={{ borderColor: `${player.accent}66`, background: `${player.accent}14` }}>
            <p className="text-[10px] font-black tracking-[0.25em]" style={{ color: player.accent }}>SIGNATURE · {player.signature.name.toUpperCase()}</p>
            <p className="mt-1 text-sm text-ink-100">{player.signature.description}</p>
          </div>
          <p className="text-sm leading-relaxed text-ink-300">{player.bio}</p>
          <button type="button" onClick={confirm} className="menu-btn menu-btn-primary mt-auto py-4 text-base max-lg:!hidden" data-testid="pick-legend">Play as {player.shortName}</button>
        </div>
      </div>

      {/* Small screens: always in reach */}
      <div className="relative z-10 px-4 pb-4 lg:hidden">
        <button type="button" onClick={confirm} className="menu-btn menu-btn-primary w-full !py-3 text-base" data-testid="pick-legend-small">Play as {player.shortName}</button>
      </div>
    </div>
  );
}
