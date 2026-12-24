// The game itself: the 3D arena, your legend, the mode rules, the HUD,
// the pause menu and the results screen.
import { Canvas, useFrame } from '@react-three/fiber';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sfx } from './audio/sfx.js';
import { getCharacter } from './characters/roster.js';
import { useScoreboardTexture } from './court/arenaTextures.js';
import { HOOPS, PLAYER_START } from './court/courtConfig.js';
import PlayerAndShot from './court/PlayerAndShot.jsx';
import SpotMarker from './court/SpotMarker.jsx';
import EffectsLayer from './effects/EffectsLayer.jsx';
import ScreenFx from './effects/ScreenFx.jsx';
import PlayerGrounding from './graphics/PlayerGrounding.jsx';
import PostFx from './graphics/PostFx.jsx';
import * as quality from './graphics/quality.js';
import ShaderWarmup from './graphics/ShaderWarmup.jsx';
import { applyShot, createModeState, getActiveSpot, getFinalScore, getMode, getModeScoreboard, isClutch, startMode, THREE_POINT_RACKS, tickMode, WORLD_SPOTS } from './modes/modes.js';
import { getGreenWindow, ZONE_LABELS } from './modes/scoring.js';
import { gameEvents } from './state/events.js';
import { live } from './state/live.js';
import { store, useGameStore } from './state/store.js';
import GameHud from './ui/GameHud.jsx';
import PauseMenu from './ui/PauseMenu.jsx';
import ResultsScreen from './ui/ResultsScreen.jsx';
import { getVenue } from './venues/registry.js';
import VenueScene from './venues/VenueScene.jsx';

// The venue doesn't need to re-render when the score changes (only the jumbotron texture does).
const StaticVenue = memo(VenueScene);

function canvasPropsFor(level) {
  const config = quality.getQualityConfig(level);
  const fromGraphics = quality.getCanvasProps?.(level);
  return fromGraphics ?? { dpr: config.dpr, shadows: config.shadows, gl: { antialias: !config.postfx, powerPreference: 'high-performance' } };
}

const COUNTDOWN_FROM = 3;
// If the venue or the legend never reports that it is ready, start the game
// anyway after this. It covers loading plus the shader compile (which gives up
// after 30 s).
const MAX_WAIT_MS = 50000;
// The game clock counts real time. A longer gap between its ticks means the
// browser froze (loading, a background tab), and that time does not count.
const MAX_CLOCK_STEP = 0.25;

// Watches the frame rate for the first seconds of play. If the computer is
// struggling on High/Ultra, suggest a lower setting once. It starts after the
// venue has loaded and skips one-off freezes (shaders compiling), which used
// to make a fast computer look slow.
function FpsWatch({ level, ready, onSlow }) {
  const stats = useRef({ warmup: 1.5, time: 0, frames: 0, done: false });
  useFrame((_, delta) => {
    const s = stats.current;
    if (s.done || !ready || delta > 0.25) return;
    if (s.warmup > 0) {
      s.warmup -= delta;
      return;
    }
    s.time += delta;
    s.frames += 1;
    if (s.time > 7) {
      s.done = true;
      const fps = s.frames / s.time;
      if (fps < 32 && (level === 'high' || level === 'ultra')) onSlow(Math.round(fps));
    }
  });
  return null;
}

export default function GameScreen() {
  const characterId = useGameStore((s) => s.characterId);
  const modeId = useGameStore((s) => s.modeId);
  const venueId = useGameStore((s) => s.venueId);
  const settings = useGameStore((s) => s.settings);
  const records = useGameStore((s) => s.records);
  const character = getCharacter(characterId);
  const mode = getMode(modeId);
  const level = settings.quality;

  const [modeState, setModeState] = useState(() => createModeState(modeId));
  const modeRef = useRef(modeState);
  modeRef.current = modeState;
  const [countdown, setCountdown] = useState(mode.id === 'shootaround' ? null : COUNTDOWN_FROM);
  const [paused, setPaused] = useState(false);
  // The countdown waits until the venue and the legend have both loaded, so the
  // clock never runs while the browser is still downloading or building them.
  const [venueReady, setVenueReady] = useState(false);
  const [legendReady, setLegendReady] = useState(false);
  const [waitedEnough, setWaitedEnough] = useState(false);
  const ready = (venueReady && legendReady) || waitedEnough;
  const onVenueReady = useCallback(() => setVenueReady(true), []);
  const onLegendReady = useCallback(() => setLegendReady(true), []);
  useEffect(() => {
    const timer = setTimeout(() => setWaitedEnough(true), MAX_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);
  const [results, setResults] = useState(null);
  const [feedback, setFeedback] = useState({ text: '', id: 0 });
  const [ballState, setBallState] = useState('held');

  const meterRef = useRef({ charging: false, power: 0, window: null, zone: null, live: null, insideSpot: true });
  const teleportRef = useRef(null);
  const touchInputRef = useRef({ x: 0, y: 0 });
  const shootTriggerRef = useRef(null);
  const northNetPulseRef = useRef(0);
  const southNetPulseRef = useRef(0);
  const shotsInAir = useRef(0);
  const feedbackTimer = useRef(null);
  const containerRef = useRef(null);
  const finishedRef = useRef(false);

  // Only changes when the rack, ball or spot changes (not on every clock tick).
  const activeSpot = useMemo(
    () => getActiveSpot(modeState),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [modeState.modeId, modeState.rack, modeState.ball, modeState.spot, modeState.over],
  );
  const boardData = useMemo(() => getModeScoreboard(modeState, character), [modeState, character]);
  const scoreboardTexture = useScoreboardTexture(boardData);

  const say = useCallback((text) => {
    setFeedback((current) => ({ text, id: current.id + 1 }));
    clearTimeout(feedbackTimer.current);
    feedbackTimer.current = setTimeout(() => setFeedback((current) => ({ ...current, text: '' })), 2400);
  }, []);

  // ---- Start: place the player, sounds, countdown ----
  useEffect(() => {
    live.ball.onFire = false;
    live.hoops = HOOPS.map((hoop) => ({ id: hoop.id, position: { x: hoop.rim[0], y: hoop.rim[1], z: hoop.rim[2] } }));
    if (mode.id === 'three-point') teleportRef.current = { x: THREE_POINT_RACKS[0].x, z: THREE_POINT_RACKS[0].z };
    else if (mode.id === 'around-world') teleportRef.current = { x: WORLD_SPOTS[0].x, z: WORLD_SPOTS[0].z + 0.4 };
    else teleportRef.current = { x: PLAYER_START[0], z: PLAYER_START[2] };
    sfx.startCrowd();
    sfx.startMusic('game');
    sfx.setHype(0.35);
    containerRef.current?.focus({ preventScroll: true });
    if (mode.id === 'shootaround') {
      gameEvents.emit('game:start', { modeId: mode.id, characterId: character.id });
      say(`${character.name} is on the court. Hold Space to shoot!`);
    }
    return () => {
      clearTimeout(feedbackTimer.current);
      sfx.stopCrowd();
      sfx.startMusic('menu');
      live.ball.onFire = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 3-2-1-GO
  const announcedCountdown = useRef(null);
  useEffect(() => {
    if (countdown === null || paused || !ready) return undefined;
    if (announcedCountdown.current !== countdown) {
      announcedCountdown.current = countdown;
      gameEvents.emit('game:countdown', { value: countdown });
    }
    const timer = setTimeout(() => {
      if (countdown === 0) {
        setCountdown(null);
        setModeState((s) => startMode(s));
        gameEvents.emit('game:start', { modeId: mode.id, characterId: character.id });
      } else {
        setCountdown(countdown - 1);
      }
    }, countdown === 0 ? 650 : 800);
    return () => clearTimeout(timer);
  }, [countdown, paused, ready, mode.id, character.id]);

  // ---- Game clock ----
  // Events are sent from here, not from inside a state updater, because React
  // runs updaters twice in development (StrictMode) and sounds would double.
  useEffect(() => {
    if (paused || !modeState.started || modeState.over) return undefined;
    let last = performance.now();
    let lastWhole = Math.ceil(modeRef.current.timeLeft ?? 0);
    const timer = setInterval(() => {
      const now = performance.now();
      const dt = Math.min(MAX_CLOCK_STEP, (now - last) / 1000);
      last = now;
      const s = modeRef.current;
      let next = tickMode(s, dt);
      if (next.timeLeft !== null) {
        const whole = Math.ceil(next.timeLeft);
        if (whole !== lastWhole) {
          lastWhole = whole;
          if (whole <= 10 && whole > 0) gameEvents.emit('game:tick', { secondsLeft: whole });
        }
        if (next.over && !s.over) {
          gameEvents.emit('game:buzzer', {});
          // A shot already in the air still counts (buzzer beater).
          if (shotsInAir.current > 0) next = { ...next, over: false, buzzerPending: true, timeLeft: 0, started: false };
        }
      }
      modeRef.current = next;
      setModeState(next);
    }, 100);
    return () => clearInterval(timer);
  }, [paused, modeState.started, modeState.over]);

  // ---- Game over -> results ----
  // Saved once. The results card appears 1.6 s later so the last shot can land.
  const [pendingResults, setPendingResults] = useState(null);
  useEffect(() => {
    if (!modeState.over || finishedRef.current) return;
    finishedRef.current = true;
    const score = getFinalScore(modeState);
    const best = store.get().records[mode.id];
    const newRecord = store.submitScore(mode.id, score, character.id, mode.lowerIsBetter);
    gameEvents.emit('game:over', { modeId: mode.id, score, best: best?.score ?? null, newRecord });
    setPendingResults({ score, newRecord, previousBest: best ?? null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modeState.over]);
  useEffect(() => {
    if (!pendingResults) return undefined;
    const timer = setTimeout(() => setResults(pendingResults), 1600);
    return () => clearTimeout(timer);
  }, [pendingResults]);

  // Safety net: if a buzzer-beater shot never lands, end the game anyway.
  useEffect(() => {
    if (!modeState.buzzerPending) return undefined;
    const timer = setTimeout(() => setModeState((s) => (s.buzzerPending ? { ...s, over: true, buzzerPending: false } : s)), 3500);
    return () => clearTimeout(timer);
  }, [modeState.buzzerPending]);

  // ---- Pause with Esc / P ----
  useEffect(() => {
    const onKey = (event) => {
      if ((event.code === 'Escape' || event.code === 'KeyP') && !results) {
        event.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [results]);

  useEffect(() => {
    if (!paused) containerRef.current?.focus({ preventScroll: true });
  }, [paused]);

  // Pause by itself when the tab is hidden or the window loses focus. The
  // clock counts real time, so a timed game used to run on unseen (switch
  // tabs during a Blitz and come back to a finished game).
  useEffect(() => {
    if (results) return undefined;
    const pause = () => setPaused(true);
    const onVisibility = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', pause);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', pause);
    };
  }, [results]);

  // ---- Shots ----
  const resolveWindow = useCallback((zone) => {
    const s = modeRef.current;
    return getGreenWindow(character, zone, { clutch: isClutch(s), onFire: s.onFire });
  }, [character]);

  const handleShotTaken = useCallback(() => {
    shotsInAir.current += 1;
  }, []);

  const handleShotResolved = useCallback((shot) => {
    shotsInAir.current = Math.max(0, shotsInAir.current - 1);
    const before = modeRef.current;
    const counting = before.buzzerPending ? { ...before, over: false } : before;
    const outcome = applyShot(counting, shot, character);
    let next = outcome.state;
    if (before.buzzerPending) next = { ...next, over: true, buzzerPending: false, buzzerBeater: shot.made };
    modeRef.current = next;
    setModeState(next);

    const hoop = HOOPS.find((h) => h.id === shot.hoopId) ?? HOOPS[0];
    const deep = shot.zone === 'deep' || shot.zone === 'heave';
    live.ball.onFire = next.onFire;
    gameEvents.emit('shot:result', {
      made: shot.made,
      points: outcome.points,
      swish: Boolean(shot.swish ?? shot.outcome === 'swish'),
      perfect: shot.grade === 'perfect',
      deep,
      zone: shot.zone,
      distance: shot.distance,
      streak: next.streak,
      onFire: next.onFire,
      position: { x: hoop.rim[0], y: hoop.rim[1], z: hoop.rim[2] },
      characterId: character.id,
      buzzerBeater: before.buzzerPending && shot.made,
    });
    if (outcome.fireStarted) gameEvents.emit('fire:start', { characterId: character.id });
    if (outcome.fireEnded) gameEvents.emit('fire:end', {});
    gameEvents.emit('crowd:hype', { level: Math.min(1, 0.3 + next.streak * 0.15 + (shot.made ? 0.2 : 0)) });
    sfx.setHype(Math.min(1, 0.3 + next.streak * 0.12));

    // Words on screen
    const label = ZONE_LABELS[shot.zone] ?? 'Shot';
    if (shot.made) {
      const pts = outcome.points ? `+${outcome.points}` : '';
      if (before.buzzerPending) say(`BUZZER BEATER! ${pts}`);
      else if (shot.zone === 'dunk') say(shot.shatter ? `GLASS SHATTERED! ${pts}` : `SLAM! ${pts}`);
      else if (deep) say(`From way downtown! ${pts} (${shot.distance.toFixed(1)} m)`);
      else say(`${shot.grade === 'perfect' ? 'Perfect release! ' : ''}${label} ${pts}`);
    } else {
      const why = { early: 'Released too early', late: 'Released too late', good: 'Unlucky bounce' }[shot.grade] ?? 'Missed';
      say(`${why}. ${mode.autoReturn ? 'Ball coming back.' : 'Grab the rebound or press R.'}`);
    }

    // Three-point contest: move to the next rack.
    if (mode.id === 'three-point' && outcome.rackDone && !next.over) {
      const rack = THREE_POINT_RACKS[next.rack];
      setTimeout(() => { teleportRef.current = { x: rack.x, z: rack.z }; }, 650);
      say(`Rack ${next.rack + 1}: ${rack.label}`);
    }
    if (mode.id === 'around-world' && outcome.rackDone && !next.over) say(`Spot ${next.spot + 1} of ${WORLD_SPOTS.length}: move to the glowing ring`);
  }, [character, mode, say]);

  const restart = () => store.startGame(mode.id);
  const canvasProps = canvasPropsFor(level);
  const controlsLocked = countdown !== null || Boolean(results) || modeState.over || Boolean(modeState.buzzerPending) || modeState.timeLeft === 0;

  return (
    <div ref={containerRef} tabIndex={-1} className="absolute inset-0 outline-none" aria-label={`${mode.name} with ${character.name}`}>
      <Canvas {...canvasProps} camera={{ position: [0, 5.5, 16], fov: 50, near: 0.1, far: 220 }}>
        <StaticVenue venueId={venueId} level={level} northNetPulseRef={northNetPulseRef} southNetPulseRef={southNetPulseRef} scoreboardTexture={scoreboardTexture} onReady={onVenueReady} />
        {activeSpot && <SpotMarker spot={activeSpot} meterRef={meterRef} color={mode.accent} />}
        <PlayerAndShot
          character={character}
          paused={paused}
          controlsLocked={controlsLocked}
          movementLocked={mode.id === 'three-point'}
          autoReturn={mode.autoReturn}
          activeSpot={activeSpot}
          cameraShake={settings.cameraShake}
          resolveWindow={resolveWindow}
          meterRef={meterRef}
          teleportRef={teleportRef}
          touchInputRef={touchInputRef}
          shootTriggerRef={shootTriggerRef}
          northNetPulseRef={northNetPulseRef}
          southNetPulseRef={southNetPulseRef}
          onShotTaken={handleShotTaken}
          onShotResolved={handleShotResolved}
          onFeedback={say}
          onBallStateChange={setBallState}
          onReady={onLegendReady}
        />
        <PlayerGrounding level={level} />
        <EffectsLayer level={level} />
        <PostFx level={level} />
        <FpsWatch level={level} ready={ready} onSlow={(fps) => say(`Running at ${fps} fps. For smoother play: Esc → Settings → Graphics: Medium.`)} />
        {/* Last child: compiles the first scene's shaders before the first frame. */}
        <ShaderWarmup postfx={quality.getQualityConfig(level).postfx} />
      </Canvas>

      <ScreenFx />

      {!ready && (
        <div className="pointer-events-none absolute left-1/2 top-28 z-20 -translate-x-1/2 rounded-full bg-black/60 px-4 py-2 text-xs font-bold tracking-[0.25em] text-ink-100 backdrop-blur-sm" data-testid="venue-loading">
          LOADING {getVenue(venueId).name.toUpperCase()}…
        </div>
      )}

      <GameHud
        character={character}
        mode={mode}
        modeState={modeState}
        meterRef={meterRef}
        feedback={feedback}
        ballState={ballState}
        activeSpot={activeSpot}
        record={records[mode.id]}
        countdown={countdown}
        touchInputRef={touchInputRef}
        showControls={settings.showControls}
        onPause={() => setPaused(true)}
        onShootStart={() => shootTriggerRef.current?.startCharging()}
        onShootRelease={() => shootTriggerRef.current?.releaseShot()}
        onRecall={() => shootTriggerRef.current?.recallBall()}
        onCamera={() => shootTriggerRef.current?.cycleCamera()}
        onFinish={mode.id === 'shootaround' ? () => setModeState((s) => ({ ...s, over: true })) : null}
      />

      {paused && !results && (
        <PauseMenu
          mode={mode}
          character={character}
          onResume={() => setPaused(false)}
          onRestart={restart}
          onChangeLegend={() => store.setScreen('select')}
          onChangeVenue={() => store.setScreen('venue')}
          onChangeMode={() => store.setScreen('modes')}
          onQuit={() => store.setScreen('title')}
        />
      )}

      {results && (
        <ResultsScreen
          mode={mode}
          character={character}
          modeState={modeState}
          results={results}
          onPlayAgain={restart}
          onChangeMode={() => store.setScreen('modes')}
          onChangeLegend={() => store.setScreen('select')}
          onChangeVenue={() => store.setScreen('venue')}
          onMenu={() => store.setScreen('title')}
        />
      )}
    </div>
  );
}
