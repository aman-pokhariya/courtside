// Pick where to play: eight venues, from an NBA arena to a beach at sunset
// and a gully court. Arrow keys / mouse to browse, Enter or a second click
// to continue. Each card shows a real screenshot of the venue when one
// exists (public/venues/<id>/thumb.jpg), otherwise a colour sketch.
import { useEffect, useState } from 'react';
import { getCharacter } from '../characters/roster.js';
import { venueAhead } from '../loading/ahead.js';
import { publicUrl } from '../publicUrl.js';
import { gameEvents } from '../state/events.js';
import { store, useGameStore } from '../state/store.js';
import { VENUES } from '../venues/registry.js';
import { MenuBackdrop } from './TitleScreen.jsx';

function VenueThumb({ venue }) {
  const [failed, setFailed] = useState(false);
  const [c1, c2, c3] = venue.colors;
  return (
    <span
      className="relative block aspect-video w-full overflow-hidden rounded-2xl"
      style={{ background: `radial-gradient(120% 90% at 70% 15%, ${c3}55, transparent 60%), linear-gradient(160deg, ${c2}, ${c1})` }}
    >
      {!failed && (
        <img
          src={publicUrl(`venues/${venue.id}/thumb.jpg`)}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      )}
      <span className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent" />
      <span className="absolute bottom-2 left-3 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-bold tracking-widest text-white/90">
        {venue.time.toUpperCase()}
      </span>
    </span>
  );
}

export default function VenueSelect() {
  const character = getCharacter(useGameStore((s) => s.characterId));
  const venueId = useGameStore((s) => s.venueId);
  const [index, setIndex] = useState(() => Math.max(0, VENUES.findIndex((v) => v.id === venueId)));
  const active = VENUES[index];
  // Wait a moment, so a mouse that just passes by doesn't download every venue.
  useEffect(() => {
    const timer = setTimeout(() => venueAhead(active.id), 350);
    return () => clearTimeout(timer);
  }, [active.id]);

  const choose = (i = index) => {
    gameEvents.emit('ui:select');
    store.pickVenue(VENUES[i].id);
    store.setScreen('modes');
  };
  const random = () => {
    const i = Math.floor(Math.random() * VENUES.length);
    setIndex(i);
    choose(i);
  };
  const back = () => {
    gameEvents.emit('ui:back');
    store.setScreen('select');
  };

  useEffect(() => {
    const cols = window.innerWidth >= 1024 ? 4 : 2;
    const onKey = (e) => {
      const move = { ArrowRight: 1, KeyD: 1, ArrowLeft: -1, KeyA: -1, ArrowDown: cols, KeyS: cols, ArrowUp: -cols, KeyW: -cols }[e.code];
      if (move) {
        e.preventDefault();
        document.activeElement?.blur?.(); // from now on Enter picks the venue
        setIndex((i) => (i + move + VENUES.length) % VENUES.length);
        gameEvents.emit('ui:hover');
      }
      // On a button, Enter and Space press that button.
      const onButton = document.activeElement?.closest?.('button');
      if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat && !onButton) { e.preventDefault(); choose(); }
      if (e.code === 'KeyR') random();
      if (e.code === 'Escape') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="relative flex h-full flex-col overflow-y-auto">
      <MenuBackdrop accent={active.accent} />
      <header className="relative z-10 flex items-center justify-between gap-3 px-5 pt-5">
        <button type="button" onClick={back} className="menu-btn !px-4 !py-2 text-xs">← Legends</button>
        <h1 className="font-display text-3xl tracking-[0.12em] sm:text-4xl">CHOOSE VENUE</h1>
        <span className="flex items-center gap-2 rounded-xl glass px-3 py-1.5 text-xs font-bold">
          <span className="grid size-7 place-items-center rounded-lg font-display text-sm text-white" style={{ background: character.kit.jersey }}>{character.number}</span>
          <span className="max-sm:hidden">{character.name}</span>
        </span>
      </header>

      <div className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 content-center gap-3 p-5 grid-cols-2 lg:grid-cols-4">
        {VENUES.map((venue, i) => {
          const selected = i === index;
          return (
            <button
              key={venue.id}
              type="button"
              data-testid={`venue-${venue.id}`}
              onClick={() => (selected ? choose(i) : setIndex(i))}
              onMouseEnter={() => { if (!selected) { setIndex(i); gameEvents.emit('ui:hover'); } }}
              className={`flex flex-col gap-2 rounded-3xl border p-2.5 text-left transition duration-300 ${selected ? '-translate-y-1.5 border-white/70 bg-white/10 shadow-[0_24px_70px_-28px_var(--glow)]' : 'border-white/10 bg-black/30 hover:border-white/30'}`}
              style={{ '--glow': venue.accent }}
            >
              <VenueThumb venue={venue} />
              <span className="px-1 font-display text-xl leading-none tracking-wide">{venue.name.toUpperCase()}</span>
              <span className="px-1 text-[11px] font-bold tracking-wider" style={{ color: venue.accent }}>{venue.kind.toUpperCase()}</span>
              <span className="px-1 pb-1 text-xs leading-snug text-ink-300">{venue.tagline}</span>
            </button>
          );
        })}
      </div>

      <footer className="relative z-10 flex flex-wrap items-center justify-center gap-3 px-5 pb-6">
        <button type="button" onClick={random} className="menu-btn !px-5 !py-2.5 text-sm">🎲 Random venue</button>
        <button type="button" data-testid="pick-venue" onClick={() => choose()} className="menu-btn menu-btn-primary !px-6 !py-2.5 text-sm">
          Play at {active.name} ▶
        </button>
      </footer>
    </div>
  );
}
