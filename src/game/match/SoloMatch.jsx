// The four games you play on your own: Shootaround, Blitz, the Three-Point
// Contest and Around the World. Their rules are plain functions in
// modes/modes.js; this puts them on the court and on the screen.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { sfx } from '../audio/sfx.js';
import { HOOPS, PLAYER_START } from '../court/courtConfig.js';
import ScreenFx from '../effects/ScreenFx.jsx';
import { applyShot, createModeState, getActiveSpot, getFinalScore, getModeClock, getModeScoreboard, isClutch, startMode, THREE_POINT_RACKS, tickMode, WORLD_SPOTS } from '../modes/modes.js';
import { getGreenWindow, ZONE_LABELS } from '../modes/scoring.js';
import { DEFAULT_RULES } from '../play/Court.js';
import { LAYUPS } from '../play/moves/layup.js';
import { hoopById, hoopInView, nearestHoop, rimPoint } from '../play/space.js';
import { gameEvents } from '../state/events.js';
import { live, RESTING_CLOCK } from '../state/live.js';
import { store, useGameStore } from '../state/store.js';
import GameHud from '../ui/GameHud.jsx';
import PauseMenu from '../ui/PauseMenu.jsx';
import ResultsScreen from '../ui/ResultsScreen.jsx';
import ScorePanel from '../ui/ScorePanel.jsx';
import { isCoarsePointer } from '../ui/TouchControls.jsx';
import { useClock, useCountdown, useGameSound, useMessages, useMouse, usePause } from './hooks.js';

const RESULTS_DELAY = 1600;      // ms: the last shot can land first
const BUZZER_BEATER_WAIT = 3500; // ms: end the game even if the last ball never lands

function firstPlace(modeId) {
  if (modeId === 'three-point') return THREE_POINT_RACKS[0];
  if (modeId === 'around-world') return { x: WORLD_SPOTS[0].x, z: WORLD_SPOTS[0].z + 0.4 };
  return { x: PLAYER_START[0], z: PLAYER_START[2] };
}

// The line above the shot meter: where you have to shoot from.
function spotHint(mode, spot) {
  if (!spot) return '';
  if (mode.id === 'three-point') return `Rack ${spot.index + 1}/5 · ${spot.label}${spot.moneyBall ? ' · 💰 Money ball' : ''}`;
  return `Spot ${spot.index + 1}/${spot.total} · Shoot from the ring`;
}

export default function SoloMatch({ mode, stage, ready }) {
  const { court, view, me, controls } = stage;
  const { character } = me;
  const settings = useGameStore((s) => s.settings);
  const record = useGameStore((s) => s.records[mode.id]);
  const freePlay = mode.id === 'shootaround';

  const [state, setState] = useState(() => createModeState(mode.id));
  const latest = useRef(state);   // what the court sees between two renders
  const update = useCallback((next) => {
    latest.current = next;
    setState(next);
  }, []);
  const [message, say] = useMessages();
  const [ballState, setBallState] = useState('held');
  const [results, setResults] = useState(null);
  const [paused, setPaused] = usePause(Boolean(results), controls);
  useMouse(controls, paused || Boolean(results));
  const inAir = useRef(0);        // shots that haven't been decided yet
  const container = useRef(null);
  useGameSound();

  const start = () => {
    if (!freePlay) update(startMode(latest.current));
    gameEvents.emit('game:start', { modeId: mode.id, characterId: character.id });
  };
  const countdown = useCountdown({ skip: freePlay, paused, ready, onGo: start });

  // Only changes when the rack, ball or spot changes (not on every clock tick).
  const spot = useMemo(
    () => getActiveSpot(state),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state.rack, state.ball, state.spot, state.over],
  );

  const goTo = useCallback(({ x, z }) => {
    const rim = rimPoint(HOOPS[0]);
    me.place(x, z, rim);
    view.behind(me.position, rim);
    if (!court.ball.holder && !court.ball.shot) court.give(me);
  }, [court, me, view]);

  // ---- a shot is decided --------------------------------------------------------
  const onShotResolved = (shot) => {
    inAir.current = Math.max(0, inAir.current - 1);
    const before = latest.current;
    const counting = before.buzzerPending ? { ...before, over: false } : before;
    const outcome = applyShot(counting, shot, character);
    let next = outcome.state;
    if (before.buzzerPending) next = { ...next, over: true, buzzerPending: false, buzzerBeater: shot.made };
    update(next);

    const deep = shot.zone === 'deep' || shot.zone === 'heave';
    live.ball.onFire = next.onFire;
    gameEvents.emit('shot:result', {
      made: shot.made,
      points: outcome.points,
      swish: Boolean(shot.swish ?? shot.outcome === 'swish'),
      perfect: shot.grade === 'perfect',
      deep,
      zone: shot.zone,
      style: shot.style,
      distance: shot.distance,
      streak: next.streak,
      onFire: next.onFire,
      position: rimPoint(hoopById(shot.hoopId)),
      characterId: character.id,
      buzzerBeater: before.buzzerPending && shot.made,
    });
    if (outcome.fireStarted) gameEvents.emit('fire:start', { characterId: character.id, modeId: mode.id });
    if (outcome.fireEnded) gameEvents.emit('fire:end', {});
    gameEvents.emit('crowd:hype', { level: Math.min(1, 0.3 + next.streak * 0.15 + (shot.made ? 0.2 : 0)) });
    sfx.setHype(Math.min(1, 0.3 + next.streak * 0.12));

    if (shot.made) {
      const points = outcome.points ? `+${outcome.points}` : '';
      if (before.buzzerPending) say(`BUZZER BEATER! ${points}`);
      else if (shot.zone === 'dunk') say(shot.shatter ? `GLASS SHATTERED! ${points}` : `SLAM! ${points}`);
      else if (deep) say(`From way downtown! ${points} (${shot.distance.toFixed(1)} m)`);
      else say(`${shot.grade === 'perfect' ? 'Perfect release! ' : ''}${LAYUPS[shot.style]?.label ?? ZONE_LABELS[shot.zone] ?? 'Shot'} ${points}`);
    } else {
      const why = { early: 'Released too early', late: 'Released too late', good: 'Unlucky bounce' }[shot.grade] ?? 'Missed';
      say(`${why}. ${mode.autoReturn ? 'Ball coming back.' : `Grab the rebound or ${isCoarsePointer() ? 'tap BALL' : 'press R'}.`}`);
    }

    if (!outcome.rackDone || next.over) return;
    if (mode.id === 'three-point') {
      const rack = THREE_POINT_RACKS[next.rack];
      setTimeout(() => { if (latest.current.rack === next.rack) goTo(rack); }, 650);
      say(`Rack ${next.rack + 1}: ${rack.label}`);
    } else say(`Spot ${next.spot + 1} of ${WORLD_SPOTS.length}: move to the glowing ring`);
  };

  // ---- the court plays by these rules ---------------------------------------------
  const resolved = useRef(onShotResolved);
  resolved.current = onShotResolved;
  useLayoutEffect(() => {
    stage.gather([]);
    court.quiet = false;
    court.rules = {
      ...DEFAULT_RULES,
      movementLocked: mode.id === 'three-point',
      hoopFor: ({ position }) => {
        if (court.rules.spot) return HOOPS[0];
        return view.isFree ? hoopInView(position, view.yaw) : nearestHoop(position);
      },
      greenWindow: (player, zone, ease) => getGreenWindow(player.character, zone, { ease, clutch: isClutch(latest.current), onFire: latest.current.onFire }),
      ballGoesTo: (made) => (mode.autoReturn || made ? me : null),
      onShotTaken: () => { inAir.current += 1; },
      onShotResolved: (shot) => resolved.current(shot),
      onBallState: setBallState,
      say,
    };
    court.reset(me);
    live.ball.onFire = false;
    goTo(firstPlace(mode.id));
    stage.say = say;
    return () => {
      court.rules = { ...DEFAULT_RULES };
      controls.enabled = false;
      live.ball.onFire = false;
      live.clock = RESTING_CLOCK;
      stage.say = null;
      stage.spot.set(null);
    };
  }, [stage, court, view, controls, me, mode, goTo, say]);
  const opened = useRef(false);
  useEffect(() => {
    if (!freePlay || !ready || opened.current) return;
    opened.current = true;
    start();
    say(`${character.name} is on the court. Hold and let go to shoot!`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useLayoutEffect(() => {
    court.rules.spot = spot;
    stage.spot.set(spot && { ...spot, color: mode.accent });
  }, [stage, court, spot, mode]);
  useEffect(() => {
    stage.board.set(getModeScoreboard(state, character));
    live.clock = getModeClock(state);
  }, [stage, state, character]);

  const locked = !ready || countdown !== null || Boolean(results) || state.over || Boolean(state.buzzerPending) || state.timeLeft === 0;
  useLayoutEffect(() => {
    court.paused = paused;
    court.locked = locked;
    controls.enabled = !locked && !paused;
    if (paused || locked) controls.release();
    if (!paused) container.current?.focus({ preventScroll: true });
  }, [court, controls, paused, locked]);

  // ---- the clock --------------------------------------------------------------------
  // Events are sent from here, not from inside a state updater, because React
  // runs updaters twice in development (StrictMode) and sounds would double.
  useClock(!paused && state.started && !state.over, (dt) => {
    const before = latest.current;
    let next = tickMode(before, dt);
    if (next.timeLeft !== null) {
      const whole = Math.ceil(next.timeLeft);
      if (whole !== Math.ceil(before.timeLeft) && whole <= 10 && whole > 0) gameEvents.emit('game:tick', { secondsLeft: whole });
      if (next.over && !before.over) {
        gameEvents.emit('game:buzzer', {});
        // A shot already in the air still counts (buzzer beater).
        if (inAir.current > 0) next = { ...next, over: false, buzzerPending: true, timeLeft: 0, started: false };
      }
    }
    update(next);
  });
  useEffect(() => {
    if (!state.buzzerPending) return undefined;
    const timer = setTimeout(() => {
      if (latest.current.buzzerPending) update({ ...latest.current, over: true, buzzerPending: false });
    }, BUZZER_BEATER_WAIT);
    return () => clearTimeout(timer);
  }, [state.buzzerPending, update]);

  // ---- game over -> results -----------------------------------------------------------
  const finished = useRef(null);
  useEffect(() => {
    if (!state.over) return undefined;
    if (!finished.current) {
      const score = getFinalScore(state);
      const previousBest = store.get().records[mode.id] ?? null;
      const newRecord = store.submitScore(mode.id, score, character.id, mode.lowerIsBetter);
      gameEvents.emit('game:over', { modeId: mode.id, score, best: previousBest?.score ?? null, newRecord });
      finished.current = { score, newRecord, previousBest };
    }
    const timer = setTimeout(() => setResults(finished.current), RESULTS_DELAY);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.over]);

  const onFinish = freePlay ? () => update({ ...latest.current, over: true }) : null;
  const menu = {
    mode,
    character,
    onRestart: () => store.startGame(mode.id),
    onChangeMode: () => store.setScreen('modes'),
    onChangeLegend: () => store.setScreen('select'),
    onChangeVenue: () => store.setScreen('venue'),
    onQuit: () => store.setScreen('title'),
  };

  return (
    <div ref={container} tabIndex={-1} className="pointer-events-none absolute inset-0 outline-none" aria-label={`${mode.name} with ${character.name}`}>
      <ScreenFx />
      {ready && <GameHud
        panel={<ScorePanel character={character} mode={mode} modeState={state} record={record} />}
        hint={countdown === null ? spotHint(mode, spot) : ''}
        looseBall={ballState === 'loose' && !mode.autoReturn}
        meter={court.meter}
        feedback={message}
        controls={controls}
        mouse={stage.mouse}
        showControls={settings.showControls}
        onPause={() => setPaused(true)}
        onFinish={onFinish}
      />}
      {paused && !results && <PauseMenu {...menu} onResume={() => setPaused(false)} onFinish={onFinish && (() => { setPaused(false); onFinish(); })} />}
      {results && <ResultsScreen {...menu} modeState={state} results={results} />}
    </div>
  );
}
