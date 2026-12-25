// The 3D court with everything on it. It opens behind the mode menu and stays
// until you leave the last game, so a restart or another mode starts at once.
// The rules, the score and the menus of a game are in match/.
import { Canvas, useFrame } from '@react-three/fiber';
import { Component, Fragment, memo, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getCharacter } from './characters/roster.js';
import { useScoreboardTexture } from './court/arenaTextures.js';
import BasketballMesh from './court/BasketballMesh.jsx';
import { PLAY_BALL_RADIUS } from './court/dribbleMotion.js';
import HumanPlayer, { forgetFailedLegends, preloadLegend } from './court/HumanPlayer.jsx';
import SpotMarker from './court/SpotMarker.jsx';
import TeamMarks from './court/TeamMarks.jsx';
import EffectsLayer from './effects/EffectsLayer.jsx';
import { arenaPulse } from './graphics/arenaPulse.js';
import { BallShadow } from './graphics/ContactShadows.jsx';
import Newcomer from './graphics/Newcomer.jsx';
import PostFx from './graphics/PostFx.jsx';
import { getCanvasProps } from './graphics/quality.js';
import ShaderWarmup from './graphics/ShaderWarmup.jsx';
import { getCast } from './match/cast.js';
import Match from './match/Match.jsx';
import { wear } from './match/teams.js';
import { getMode } from './modes/modes.js';
import { Controls } from './play/Controls.js';
import { Court } from './play/Court.js';
import { FollowCamera } from './play/FollowCamera.js';
import { Player } from './play/Player.js';
import { hoopById, rimPoint } from './play/space.js';
import { createSignal, useSignal } from './state/signal.js';
import { store, useGameStore } from './state/store.js';
import StageCurtain from './ui/StageCurtain.jsx';
import VenueScene, { preloadVenue } from './venues/VenueScene.jsx';

const CALL_DELAY = 350; // ms

// What the court, the matches and the display share. Plain objects: they
// change every frame.
function createStage(character, venueId) {
  // All downloads start now. While drawing, they would only start one by one.
  preloadVenue(venueId);
  preloadLegend(character.id);
  const court = new Court();
  const view = new FollowCamera();
  const controls = new Controls(court, view);
  const mouse = createSignal(false);
  controls.onMouse = mouse.set;
  controls.onView = (id) => store.updateSettings({ view: id });
  const me = new Player(character);
  court.setPlayers([me]);
  const players = createSignal(court.players);
  const here = createSignal(new Set());
  let castKey = '';
  return {
    court,
    view,
    me,
    controls,
    mouse,                                // is the mouse caught?
    players,                              // everyone who has to be drawn
    here,                                 // the ids of the others who can be seen already
    // Calls the other legends onto the court: [{ id, team, uniform }]. Returns everybody, you first.
    gather(cast) {
      const keyOf = ({ id, team, uniform }) => `${id} ${team} ${uniform?.stripes} ${uniform?.jersey}`;
      const key = cast.map(keyOf).join();
      if (key !== castKey) {
        castKey = key;
        const known = players.get().slice(1);
        const others = cast.map((one) => {
          const same = known.find((player) => player.castKey === keyOf(one));
          const character = getCharacter(one.id);
          return same ?? Object.assign(new Player(one.uniform ? wear(character, one.uniform) : character, { team: one.team }), { castKey: keyOf(one) });
        });
        others.forEach((player) => preloadLegend(player.character.id));
        court.setPlayers([me, ...others]);
        players.set(court.players);
      }
      return court.players;
    },
    // How many ms before every picture may be spent on somebody who joins. In a
    // game the curtain is closed meanwhile, so nobody sees it stutter.
    budget: () => (court.quiet ? 5 : 40),
    arrive: (player) => here.set(new Set(here.get()).add(player.id)),
    leave(player) {
      const rest = new Set(here.get());
      rest.delete(player.id);
      here.set(rest);
    },
    spot: createSignal(null),             // where a mode wants you to shoot from
    board: createSignal(null),            // the text on the jumbotron
    say: null,                            // a short message on the display of the running match
  };
}

class LoadErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error('[stage] could not load the court:', error);
    this.props.onFail();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

// Behind the menu your legend dribbles at centre court, face to face with
// whoever they are going to play against.
function standInMenu({ court, view, me, spot }) {
  const { players } = court;
  const teams = [0, 1].map((team) => players.filter((player) => player.team === team));
  const apart = teams[1].length ? 0.95 : 0;
  view.orbitDistance = players.length > 2 ? 6.6 : 5.2;
  court.locked = true;
  court.paused = false;
  court.control(me);
  court.reset(me);
  teams.forEach((team, side) => team.forEach((player, i) => {
    const x = (i - (team.length - 1) / 2) * 1.15;
    const z = side ? -apart : apart;
    player.place(x, z, apart ? { x, z: -z } : rimPoint(hoopById('north')));
  }));
  spot.set(null);
}

// Moves the game on, before every frame.
function CourtLoop({ court, controls, view }) {
  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.05);
    controls.update(dt);
    court.update(dt);
    view.update(dt, camera, court.focus, court.focus === court.me);
    court.sight = view.sight;
    arenaPulse.focus.copy(court.ball.position);
    arenaPulse.watched.copy(view.look);
  }, -2);
  return null;
}

// The venue doesn't re-render when the score changes, only its jumbotron does.
const StaticVenue = memo(VenueScene);
function VenueOnStage({ stage, venueId, level }) {
  const texture = useScoreboardTexture(useSignal(stage.board));
  return <StaticVenue venueId={venueId} level={level} nets={stage.court.nets} scoreboardTexture={texture} />;
}

// Your legend appears together with the court. The others may come later, one by
// one. Cloth physics takes 4 ms per player and frame: with more than two players
// (or a slow computer) only you have it, the others wear simpler clothes.
function Players({ stage, level, composerRef }) {
  const [me, ...others] = useSignal(stage.players);
  const here = useSignal(stage.here);
  const next = others.find((player) => !here.has(player.id));
  const shown = others.filter((player) => player === next || here.has(player.id));
  const simple = others.length > 1 || level === 'low';
  return (
    <>
      <HumanPlayer key={me.id} player={me} level={level} />
      {shown.map((player) => (
        <Fragment key={player.id}>
          <Suspense fallback={null}>
            <Newcomer composerRef={composerRef} onHere={() => stage.arrive(player)} onGone={() => stage.leave(player)}>
              <HumanPlayer player={player} level={level} simple={simple} budget={stage.budget} />
            </Newcomer>
          </Suspense>
        </Fragment>
      ))}
    </>
  );
}

function BallOnCourt({ ball }) {
  const ref = useRef(null);
  useFrame(() => {
    ref.current.position.copy(ball.position);
    ref.current.rotation.x = ball.turn;
  }, -1);
  return <group ref={ref}><BasketballMesh radius={PLAY_BALL_RADIUS} /></group>;
}

const SpotOnCourt = ({ stage }) => <SpotMarker spot={useSignal(stage.spot)} meter={stage.court.meter} />;

// Watches the frame rate for the first seconds of play. If the computer is
// struggling on High/Ultra, suggest a lower setting once. One-off freezes
// (shaders compiling) don't count: they used to make a fast computer look slow.
function FpsWatch({ stage, level }) {
  const stats = useRef({ warmup: 1.5, time: 0, frames: 0, done: false });
  useFrame((_, delta) => {
    const s = stats.current;
    if (s.done || stage.court.quiet || delta > 0.25) return;
    if (s.warmup > 0) {
      s.warmup -= delta;
      return;
    }
    s.time += delta;
    s.frames += 1;
    if (s.time < 7) return;
    s.done = true;
    const fps = s.frames / s.time;
    if (fps < 32 && (level === 'high' || level === 'ultra')) stage.say?.(`Running at ${Math.round(fps)} fps. For smoother play: Esc → Settings → Graphics: Medium.`);
  });
  return null;
}

// Only re-renders for another venue or quality level. That matters: every
// re-render of <Canvas> starts the drawing again, also in the middle of a warm-up.
// Checking every graphics program for mistakes takes time and is only useful
// while changing them.
const onCreated = ({ gl }) => { gl.debug.checkShaderErrors = import.meta.env.DEV; };

const Scene = memo(function Scene({ stage, venueId, level, attempt, canvasRef, onReady, onFail }) {
  const { court, controls, view } = stage;
  const composerRef = useRef(null);
  return (
    <Canvas {...getCanvasProps(level)} camera={{ position: [0, 5.5, 16], fov: 50, near: 0.1, far: 220 }} onCreated={onCreated} ref={canvasRef}>
      <CourtLoop court={court} controls={controls} view={view} />
      <LoadErrorBoundary key={attempt} onFail={onFail}>
        {/* Everything appears together, once it's all there and its shaders are compiled. */}
        <Suspense fallback={null}>
          <VenueOnStage stage={stage} venueId={venueId} level={level} />
          <Players stage={stage} level={level} composerRef={composerRef} />
          <BallOnCourt ball={court.ball} />
          <BallShadow level={level} />
          <SpotOnCourt stage={stage} />
          <TeamMarks court={court} />
          <EffectsLayer level={level} />
          <PostFx level={level} composerRef={composerRef} />
          <ShaderWarmup key={level} onDone={onReady} composerRef={composerRef} />
        </Suspense>
      </LoadErrorBoundary>
      <FpsWatch stage={stage} level={level} />
    </Canvas>
  );
});

export default function GameStage() {
  const screen = useGameStore((s) => s.screen);
  const session = useGameStore((s) => s.session);
  const venueId = useGameStore((s) => s.venueId);
  const characterId = useGameStore((s) => s.characterId);
  const modeId = useGameStore((s) => s.modeId);
  const rivalId = useGameStore((s) => s.rivalId);
  const teams = useGameStore((s) => s.teams);
  const { quality: level, cameraShake, view: viewId, mouseSpeed, autoHand } = useGameStore((s) => s.settings);
  const inMenu = screen !== 'game';

  const [stage] = useState(() => createStage(getCharacter(characterId), venueId));
  if (import.meta.env.DEV) window.__stage = stage; // for scripts/e2e
  const everyone = useSignal(stage.players);
  const here = useSignal(stage.here);
  const [loaded, setLoaded] = useState(false); // the court and you can be drawn
  const ready = loaded && (inMenu || everyone.every((player) => player === stage.me || here.has(player.id)));
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const canvasRef = useRef(null);
  const onReady = useCallback(() => setLoaded(true), []);
  const onFail = useCallback(() => setFailed(true), []);

  useEffect(() => stage.controls.listen(canvasRef.current), [stage]);
  useLayoutEffect(() => {
    Object.assign(stage.view, { shakes: cameraShake, mouseSpeed });
    stage.view.setView(viewId);
    stage.court.autoHand = autoHand;
  }, [stage, cameraShake, mouseSpeed, viewId, autoHand]);
  useEffect(() => { if (failed) stage.controls.freeMouse(); }, [stage, failed]);
  useLayoutEffect(() => {
    stage.view.orbiting = stage.court.quiet = inMenu;
    if (inMenu) standInMenu(stage);
  }, [inMenu, stage]);
  // Whoever you pick in the menu walks on after a moment, so scrolling through
  // the list doesn't call everybody.
  useEffect(() => {
    if (!inMenu) return undefined;
    const timer = setTimeout(() => {
      stage.gather(getCast(getMode(modeId), { characterId: stage.me.character.id, rivalId, teams }));
      standInMenu(stage);
    }, CALL_DELAY);
    return () => clearTimeout(timer);
  }, [inMenu, stage, modeId, rivalId, teams]);

  const retry = () => {
    forgetFailedLegends();
    setFailed(false);
    setAttempt((n) => n + 1);
  };

  return (
    <div className="absolute inset-0 touch-none">
      <Scene stage={stage} venueId={venueId} level={level} attempt={attempt} canvasRef={canvasRef} onReady={onReady} onFail={onFail} />
      {!inMenu && <Match key={session} stage={stage} ready={ready} />}
      <StageCurtain venueId={venueId} open={ready} failed={failed} inMenu={inMenu} onRetry={retry} onChangeVenue={() => store.setScreen('venue')} />
    </div>
  );
}
