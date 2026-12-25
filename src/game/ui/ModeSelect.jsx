// Pick a game mode: one click shows its rules, a second one (or Start) begins.
// The court you're about to play on is already behind it (GameStage.jsx): the
// list is on the left, the rules on the right, and the middle stays free for
// your legend and your opponent.
import { useEffect } from 'react';
import { getCharacter, ROSTER } from '../characters/roster.js';
import { DIFFICULTIES } from '../match/brain.js';
import { teamUniforms, wear } from '../match/teams.js';
import { getRuleset, MODES, RULESETS } from '../modes/modes.js';
import { gameEvents } from '../state/events.js';
import { store, useGameStore } from '../state/store.js';
import Badge from './Badge.jsx';
import Record from './Record.jsx';

// The next legend in the list who isn't you.
function changeRival(by) {
  const { characterId, rivalId } = store.get();
  const others = ROSTER.filter(({ id }) => id !== characterId);
  const at = others.findIndex(({ id }) => id === rivalId);
  store.pickRival(others[(at + by + others.length) % others.length].id);
  gameEvents.emit('ui:hover');
}

const LABEL = 'text-[11px] font-bold tracking-[0.18em] text-ink-400';
const BOX = 'flex min-w-0 flex-1 items-center rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5';
const SMALL_BUTTON = 'grid shrink-0 place-items-center rounded-xl border border-white/15 bg-white/5 font-bold hover:bg-white/15';

// The captain and two others, in the kit of the captain.
const Team = ({ characters, testId }) => (
  <span className="flex min-w-0 flex-1 justify-around gap-1" data-testid={testId}>
    {characters.map((character) => (
      <span key={character.id} className="flex min-w-0 flex-col items-center gap-0.5">
        <Badge character={character} className="size-7 rounded-lg text-sm" />
        <span className="max-w-full truncate text-[10px] font-bold text-ink-300">{character.shortName}</span>
      </span>
    ))}
  </span>
);

// Some choices next to each other.
function Choice({ label, options, chosen, onPick, testId }) {
  return (
    <div className={`grid gap-2 ${options.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`} role="group" aria-label={label}>
      {options.map(({ id, name }) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === chosen}
          data-testid={`${testId}-${id}`}
          onClick={() => { onPick(id); gameEvents.emit('ui:hover'); }}
          className={`rounded-xl border px-2 py-2 text-sm font-bold ${id === chosen ? 'border-gold bg-gold/20 text-gold' : 'border-white/15 bg-white/5 text-ink-300 hover:bg-white/15'}`}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

function VersusOptions({ mode }) {
  const me = getCharacter(useGameStore((s) => s.characterId));
  const rival = getCharacter(useGameStore((s) => s.rivalId));
  const difficulty = useGameStore((s) => s.difficulty);
  const length = useGameStore((s) => s.length);
  const rules = useGameStore((s) => s.rules);
  const { mates, rivals } = useGameStore((s) => s.teams);
  const [ours, theirs] = teamUniforms(me, rival);
  const arrow = `${SMALL_BUTTON} w-11 text-lg`;
  return (
    <div className="flex flex-col gap-2">
      {mode.teams && (
        <>
          <p className={LABEL}>YOUR TEAM</p>
          <div className="flex gap-2">
            <p className={BOX}><Team characters={[me, ...mates.map(getCharacter)].map((character) => wear(character, ours))} testId="mates" /></p>
            <button type="button" onClick={() => { store.mixTeams(); gameEvents.emit('ui:hover'); }} className={`${SMALL_BUTTON} px-3 text-xs`} data-testid="mix-teams">Mix</button>
          </div>
        </>
      )}
      <p className={LABEL}>YOU PLAY AGAINST</p>
      <div className="flex gap-2">
        <button type="button" onClick={() => changeRival(-1)} className={arrow} aria-label="Previous opponent">‹</button>
        <p className={`${BOX} gap-2.5`}>
          {mode.teams ? <Team characters={[rival, ...rivals.map(getCharacter)].map((character) => wear(character, theirs))} testId="rivals" /> : (
            <>
              <Badge character={rival} />
              <span className="truncate font-bold" data-testid="rival">{rival.name}</span>
            </>
          )}
        </p>
        <button type="button" onClick={() => changeRival(1)} className={arrow} aria-label="Next opponent" data-testid="next-rival">›</button>
      </div>
      <Choice label="Difficulty" options={DIFFICULTIES} chosen={difficulty} onPick={store.pickDifficulty} testId="difficulty" />
      {mode.teams && <Choice label="Rules" options={RULESETS} chosen={rules} onPick={store.pickRules} testId="rules" />}
      {mode.teams && <Choice label="Length" options={getRuleset(rules).lengths} chosen={length} onPick={store.pickLength} testId="length" />}
    </div>
  );
}

export default function ModeSelect() {
  const character = getCharacter(useGameStore((s) => s.characterId));
  const records = useGameStore((s) => s.records);
  const modeId = useGameStore((s) => s.modeId);
  const { rules: ruleset } = getRuleset(useGameStore((s) => s.rules));
  const index = Math.max(0, MODES.findIndex((mode) => mode.id === modeId));
  const chosen = MODES[index];
  const rules = chosen.teams ? [...ruleset, ...chosen.rules] : chosen.rules;

  const choose = (i) => {
    store.set({ modeId: MODES[i].id });
    gameEvents.emit('ui:hover');
  };
  const start = () => {
    gameEvents.emit('ui:select');
    store.startGame(chosen.id);
  };
  const back = () => {
    gameEvents.emit('ui:back');
    store.setScreen('venue');
  };

  useEffect(() => {
    const onKey = (e) => {
      const step = { ArrowDown: 1, KeyS: 1, ArrowUp: -1, KeyW: -1 }[e.code];
      if (step) {
        e.preventDefault();
        document.activeElement?.blur?.(); // from now on Enter starts the game
        choose((index + step + MODES.length) % MODES.length);
      }
      const turn = { ArrowRight: 1, KeyD: 1, ArrowLeft: -1, KeyA: -1 }[e.code];
      if (turn && chosen.versus) changeRival(turn);
      // On one of the small buttons, Enter and Space press that button.
      const onButton = document.activeElement?.closest?.('button');
      if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat && !onButton) { e.preventDefault(); start(); }
      if (e.code === 'Escape') back();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="absolute inset-0 flex flex-col overflow-y-auto bg-gradient-to-r from-ink-950/90 via-ink-950/25 to-ink-950/85 max-lg:bg-ink-950/60">
      <header className="flex items-center justify-between gap-3 px-5 pt-5">
        <button type="button" onClick={back} className="menu-btn !bg-ink-950/80 !px-4 !py-2 text-xs">← Venues</button>
        <h1 className="font-display text-3xl tracking-[0.12em] [text-shadow:0_2px_14px_rgb(0_0_0/.8)] sm:text-4xl">SELECT MODE</h1>
        <span className="flex items-center gap-2 rounded-xl bg-ink-950/80 px-3 py-1.5 text-xs font-bold">
          <span className="grid size-7 place-items-center rounded-lg font-display text-sm text-white" style={{ background: character.kit.jersey }}>{character.number}</span>
          <span className="max-sm:hidden">{character.name}</span>
        </span>
      </header>

      <div className="flex flex-1 flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
        <ul className="flex w-full flex-col gap-2 lg:max-w-sm">
          {MODES.map((mode, i) => {
            const active = i === index;
            return (
              <li key={mode.id}>
                <button
                  type="button"
                  data-testid={`mode-${mode.id}`}
                  aria-pressed={active}
                  onClick={() => (active ? start() : choose(i))}
                  className={`flex w-full items-center gap-3.5 rounded-2xl border px-4 py-2 text-left transition ${active ? 'border-white/70 bg-ink-800 lg:translate-x-2' : 'border-white/10 bg-ink-950/80 hover:border-white/40'}`}
                  style={active ? { boxShadow: `inset 5px 0 0 ${mode.accent}` } : undefined}
                >
                  <span className="text-3xl" aria-hidden="true">{mode.icon}</span>
                  <span className="min-w-0">
                    <span className="block font-display text-xl leading-tight tracking-wide">{mode.name.toUpperCase()}</span>
                    <span className="block truncate text-xs text-ink-300">{mode.tagline}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <section className="flex w-full flex-col gap-3 rounded-3xl bg-ink-950/85 p-5 lg:max-w-sm" aria-live="polite">
          <h2 className="font-display text-4xl leading-none tracking-wide" style={{ color: chosen.accent }}>{chosen.name.toUpperCase()}</h2>
          <p className="text-sm leading-relaxed text-ink-100">{chosen.description}</p>
          <ul className="flex list-disc flex-col gap-1 pl-4 text-sm text-ink-300">
            {rules.map((rule) => <li key={rule}>{rule}</li>)}
          </ul>
          {chosen.versus && <VersusOptions mode={chosen} />}
          <p className="text-sm text-ink-300">{records[chosen.id] && !chosen.versus && 'Record: '}<Record mode={chosen} record={records[chosen.id]} /></p>
          {/* Always in sight, also when the rest needs scrolling. */}
          <button type="button" data-testid="start-mode" onClick={start} className="menu-btn menu-btn-primary sticky bottom-4 mt-1 py-3.5">Start</button>
        </section>
      </div>
    </div>
  );
}
