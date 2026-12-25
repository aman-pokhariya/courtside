// A game against other legends. The rules and the computer players are in plain
// JavaScript classes (horse.js, duel.js, threes.js, nba.js); this puts them on
// the court and on the screen.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { HOOPS } from '../court/courtConfig.js';
import ScreenFx from '../effects/ScreenFx.jsx';
import { DEFAULT_RULES } from '../play/Court.js';
import { hoopById, rimPoint } from '../play/space.js';
import { gameEvents } from '../state/events.js';
import { live, RESTING_CLOCK } from '../state/live.js';
import { store, useGameStore } from '../state/store.js';
import EdgeMarks from '../ui/EdgeMarks.jsx';
import GameHud, { DuelHelp } from '../ui/GameHud.jsx';
import PauseMenu from '../ui/PauseMenu.jsx';
import { isCoarsePointer } from '../ui/TouchControls.jsx';
import VersusPanel from '../ui/VersusPanel.jsx';
import VersusResults from '../ui/VersusResults.jsx';
import { getCast } from './cast.js';
import { DuelGame } from './duel.js';
import { useCountdown, useGameSound, useMessages, useMouse, usePause } from './hooks.js';
import { HorseGame } from './horse.js';
import { NbaGame } from './nba.js';
import { ThreesGame } from './threes.js';

const GAMES = { horse: HorseGame, 'one-on-one': DuelGame };
const BY_RULES = { nba: NbaGame, street: ThreesGame }; // 3 on 3
const RESULTS_DELAY = 2200; // ms

// Why your shot didn't go in, or '' if it's plain to see.
function whyMissed({ blocked, pressure, grade }) {
  if (blocked) return '';
  if (pressure > 0.42) return 'Tough shot: the defender was too close';
  return { early: 'Released too early', late: 'Released too late' }[grade] ?? 'Unlucky bounce';
}

// The first few times that somebody grabs at your ball: what can you do about it?
let grabHints = 3;
function grabHint(court) {
  if (grabHints <= 0 || court.autoHand) return '';
  grabHints -= 1;
  const how = court.sight ? 'Right click' : isCoarsePointer() ? 'HAND' : 'X';
  return `They grab at the ball! ${how}: change hands`;
}

export default function VersusMatch({ mode, stage, ready }) {
  const { court, view, me, controls } = stage;
  const { character } = me;
  const settings = useGameStore((s) => s.settings);
  const record = useGameStore((s) => s.records[mode.id]);
  const [game, setGame] = useState(null);
  const [state, setState] = useState(null);
  const [message, say] = useMessages();
  const [showResults, setShowResults] = useState(false);
  const [paused, setPaused] = usePause(showResults, controls);
  useMouse(controls, paused || showResults);
  useGameSound();
  const countdown = useCountdown({ paused, ready, onGo: () => gameEvents.emit('game:start', { modeId: mode.id, characterId: character.id }) });

  // ---- the game takes over the court ------------------------------------------
  useLayoutEffect(() => {
    const { difficulty, length, rules: rulesId, demo } = store.get();
    const players = stage.gather(getCast(mode, store.get()));
    view.wide = mode.teams ? 1.42 : 1.18;
    const Game = mode.teams ? BY_RULES[rulesId] : GAMES[mode.id];
    const newGame = new Game({
      court,
      players,
      difficulty,
      length,
      demo,
      onChange: setState,
      call: (call) => (call.text ? say(call.text) : gameEvents.emit('match:call', call)),
      // Yours to turn when you're shooting on your own. Behind a computer player,
      // and in a live game, it keeps the hoop (and the ball) in view.
      watch: (player, isLive = false) => {
        court.focus = player;
        view.behind(player.position, rimPoint(HOOPS[0]));
        view.aim = player === me && !isLive ? null : rimPoint(HOOPS[0]);
        view.also = isLive ? court.ball.position : null;
      },
    });
    const rules = newGame.rules();
    court.quiet = false;
    court.rules = {
      ...rules,
      say,
      onReach: (thief, holder) => {
        const hint = holder === court.me && !demo && grabHint(court);
        if (hint) say(hint);
      },
      onShotResolved: (shot) => {
        const points = rules.onShotResolved(shot);
        const yours = shot.player.team === me.team;
        if (yours && !shot.made && whyMissed(shot)) say(whyMissed(shot));
        gameEvents.emit('shot:result', {
          made: shot.made,
          points,
          three: shot.three,
          yours,
          callout: Boolean(yours && points),
          swish: Boolean(shot.swish ?? shot.outcome === 'swish'),
          perfect: shot.grade === 'perfect',
          deep: shot.zone === 'deep' || shot.zone === 'heave',
          zone: shot.zone,
          style: shot.style,
          distance: shot.distance,
          position: rimPoint(hoopById(shot.hoopId)),
          characterId: shot.player.character.id,
        });
      },
    };
    court.reset(me);
    newGame.start();
    setGame(newGame);
    setState(newGame.state);
    if (import.meta.env.DEV) window.__game = newGame; // for scripts/e2e
    stage.say = say;
    return () => {
      court.rules = { ...DEFAULT_RULES };
      court.control(me);
      court.aimed = null;
      view.aim = view.also = null;
      controls.enabled = false;
      stage.say = null;
      stage.spot.set(null);
      live.clock = RESTING_CLOCK;
    };
  }, [stage, court, controls, view, me, mode, say]);

  // The ring on the floor, the jumbotron and the clock above the hoops.
  useLayoutEffect(() => {
    if (!game) return;
    const { spot } = court.rules;
    stage.spot.set(spot && { ...spot, color: mode.accent });
    stage.board.set(game.board());
    live.clock = game.clock();
  }, [stage, court, game, state, mode]);

  // The last seconds of your shot clock (or of the quarter, when that ends sooner).
  const secondsToShoot = state?.shotClock !== undefined && game?.isYourTurn && !state.over ? state.shotClock ?? state.clock : null;
  useEffect(() => {
    if (secondsToShoot && secondsToShoot <= 3) gameEvents.emit('game:tick', { secondsLeft: secondsToShoot });
  }, [secondsToShoot]);

  const over = Boolean(state?.over);
  const isLive = Boolean(game?.isLive);
  const defending = isLive && !game.isYourTurn;
  const locked = !ready || countdown !== null || over;
  const yourTeam = useMemo(() => (game && mode.teams ? game.membersOf(0) : []), [game, mode]);
  const container = useRef(null);
  useLayoutEffect(() => {
    court.paused = paused;
    court.locked = locked;
    controls.enabled = !locked && !paused;
    if (paused || locked) controls.release();
    if (!paused) container.current?.focus({ preventScroll: true });
  }, [court, controls, paused, locked]);

  // ---- game over -> results -----------------------------------------------------
  const saved = useRef(false);
  useEffect(() => {
    if (!over) return undefined;
    const won = state.winner === 0;
    if (!saved.current) {
      saved.current = true;
      store.addResult(mode.id, won, character.id);
      gameEvents.emit('game:over', { modeId: mode.id, won });
    }
    const timer = setTimeout(() => setShowResults(true), RESULTS_DELAY);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over]);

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
      {ready && game && mode.teams && !over && <EdgeMarks court={court} view={view} team={yourTeam} />}
      {ready && game && <GameHud
        panel={<VersusPanel mode={mode} sides={game.sides()} clocks={mode.teams && state} />}
        hint={countdown === null || over ? game.task : ''}
        hintActive={!over && game.isYourTurn}
        meter={court.meter}
        pointsOf={(zone) => game.pointsOf(zone)}
        feedback={message}
        controls={controls}
        mouse={stage.mouse}
        showControls={settings.showControls}
        help={isLive ? <DuelHelp defending={defending} teams={mode.teams} mouse={stage.mouse} /> : undefined}
        touch={{ defending, recall: !isLive, teams: mode.teams }}
        onPause={() => setPaused(true)}
      />}
      {paused && !showResults && <PauseMenu {...menu} onResume={() => setPaused(false)} />}
      {showResults && <VersusResults {...menu} won={state.winner === 0} sides={game.sides()} record={record} />}
    </div>
  );
}
