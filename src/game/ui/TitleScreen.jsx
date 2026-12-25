// The first screen: title, play button, settings, controls and your records.
import { useEffect, useState } from 'react';
import { sfx } from '../audio/sfx.js';
import { getCharacter } from '../characters/roster.js';
import { MODES } from '../modes/modes.js';
import { engineAhead, legendAhead } from '../loading/ahead.js';
import { gameEvents } from '../state/events.js';
import { store, useGameStore } from '../state/store.js';
import ControlsList from './ControlsList.jsx';
import Record from './Record.jsx';
import SettingsPanel from './SettingsPanel.jsx';

export function MenuBackdrop({ accent = '#ff6b1a' }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_-10%,#26344a_0%,#0a0f17_55%,#05080d_100%)]" />
      {/* court floor in perspective */}
      <div className="absolute -bottom-[30%] left-1/2 h-[80%] w-[160%] -translate-x-1/2 [transform:perspective(900px)_rotateX(62deg)] rounded-[50%] bg-[repeating-linear-gradient(90deg,#b9773d_0px,#c98848_38px,#b06f37_76px)] opacity-60 shadow-[0_-40px_120px_40px_#05080d_inset]">
        <div className="absolute top-1/2 left-1/2 size-[36vh] -translate-x-1/2 -translate-y-1/2 rounded-full border-[6px] border-white/70" />
        <div className="absolute top-0 left-1/2 h-full w-[6px] -translate-x-1/2 bg-white/70" />
      </div>
      {/* arena light beams */}
      {[-30, -10, 10, 30].map((x, i) => (
        <div key={x} className="absolute -top-10 h-[95%] w-[22vw] origin-top bg-gradient-to-b from-white/20 via-white/5 to-transparent blur-xl" style={{ left: `calc(50% + ${x}vw)`, transform: `translateX(-50%) rotate(${x * 0.6}deg)`, animation: `float ${3 + i * 0.6}s ease-in-out infinite` }} />
      ))}
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-ink-950 via-ink-950/60 to-transparent" />
      <div className="absolute top-1/3 left-1/2 size-[60vh] -translate-x-1/2 rounded-full blur-[120px]" style={{ background: `${accent}33` }} />
    </div>
  );
}

export default function TitleScreen() {
  const [panel, setPanel] = useState(null);
  const records = useGameStore((s) => s.records);
  const characterId = useGameStore((s) => s.characterId);
  const favourite = getCharacter(characterId);

  useEffect(() => {
    sfx.startMusic('menu');
    const onKey = (e) => {
      // On a button, Enter presses that button.
      const onButton = document.activeElement?.closest?.('button');
      if (e.code === 'Enter' && !panel && !e.repeat && !onButton) play();
      if (e.code === 'Escape' && panel) setPanel(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // The 3D engine and your last legend, once the title is on screen.
  useEffect(() => {
    const timer = setTimeout(() => {
      store.findQuality();
      engineAhead();
      legendAhead(characterId);
    }, 300);
    return () => clearTimeout(timer);
  }, [characterId]);

  const play = () => {
    sfx.unlock();
    sfx.startMusic('menu');
    gameEvents.emit('ui:select');
    store.setScreen('select');
  };
  const open = (name) => { gameEvents.emit('ui:select'); setPanel(name); };

  return (
    <div className="relative h-full overflow-hidden">
      <MenuBackdrop />
      {/* my-auto centres the content when it fits and lets it scroll when it doesn't */}
      <div className="relative z-10 flex h-full flex-col overflow-y-auto px-6 py-6">
        <div className="my-auto flex flex-col items-center text-center">
          <div className="mb-4 text-7xl animate-float" aria-hidden="true">🏀</div>
          <p className="font-mono text-xs font-bold tracking-[0.5em] text-hoop animate-fade-up">A 3D BASKETBALL GAME</p>
          <h1 className="mt-2 font-display text-[clamp(3.5rem,11vw,9rem)] leading-[0.85] tracking-wide animate-fade-up [text-shadow:0_8px_40px_rgba(255,107,26,.35)]">
            COURTSIDE<br /><span className="bg-gradient-to-b from-gold to-hoop bg-clip-text text-transparent">LEGENDS</span>
          </h1>
          <p className="mt-4 max-w-md text-sm text-ink-300 animate-fade-up">Pick an all-time great. Play 1 on 1, 3 on 3 or <span className="whitespace-nowrap">H-O-R-S-E</span>, or chase records on your own. Seven game modes on eight courts, from a sold-out arena to a beach at sunset and a gully court.</p>

          <div className="mt-8 flex w-full max-w-xs flex-col gap-3 animate-fade-up">
            <button type="button" autoFocus onClick={play} onMouseEnter={() => gameEvents.emit('ui:hover')} className="menu-btn menu-btn-primary py-4 text-lg" data-testid="play">Play</button>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => open('settings')} onMouseEnter={() => gameEvents.emit('ui:hover')} className="menu-btn">Settings</button>
              <button type="button" onClick={() => open('controls')} onMouseEnter={() => gameEvents.emit('ui:hover')} className="menu-btn">Controls</button>
            </div>
            <button type="button" onClick={() => open('records')} onMouseEnter={() => gameEvents.emit('ui:hover')} className="menu-btn">Records</button>
          </div>
          <p className="mt-6 text-xs text-ink-400">Last legend: <span className="font-bold" style={{ color: favourite.accent }}>{favourite.name}</span><span className="pointer-coarse:hidden"> · Press <span className="kbd">Enter</span> to play</span></p>
        </div>
      </div>

      {panel && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onClick={(e) => e.target === e.currentTarget && setPanel(null)}>
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl glass p-6 animate-pop">
            <h2 className="mb-4 font-display text-4xl tracking-wide">{panel.toUpperCase()}</h2>
            {panel === 'settings' && <SettingsPanel />}
            {panel === 'controls' && <ControlsList />}
            {panel === 'records' && (
              <ul className="flex flex-col gap-2">
                {MODES.map((mode) => (
                  <li key={mode.id} className="flex items-center justify-between gap-3 rounded-xl bg-white/5 px-4 py-3">
                    <span className="font-semibold">{mode.icon} {mode.name}</span>
                    <span className="text-right text-sm"><Record mode={mode} record={records[mode.id]} /></span>
                  </li>
                ))}
              </ul>
            )}
            <button type="button" onClick={() => setPanel(null)} className="menu-btn mt-5 w-full">Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
