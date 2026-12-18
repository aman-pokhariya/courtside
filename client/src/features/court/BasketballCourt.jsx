import { Canvas } from '@react-three/fiber';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useTheme } from '../../hooks/useTheme.js';
import { getBallTierMeta } from '../../lib/constants.js';
import { launchConfetti } from '../fx/confetti.js';
import { sound } from '../fx/sound.js';
import ArenaNpcs from './ArenaNpcs.jsx';
import { StaffModal } from './ArenaStaff.jsx';
import { useScoreboardTexture } from './arenaTextures.js';
import BasketballRack from './BasketballRack.jsx';
import CourtArena from './CourtArena.jsx';
import { ChallengeMenu, ChallengePanel, ChallengeSpot } from './CourtChallenges.jsx';
import { createChallenge, getChallengeShot, recordChallengeShot } from './courtChallenges.js';
import { COURT_HOTSPOTS, PLAYER_START, SECRET_IDS } from './courtConfig.js';
import CourtHud from './CourtHud.jsx';
import { BallInspectionModal, HotspotModal, RackPickerModal, ScoredProjectModal } from './CourtModals.jsx';
import { ArenaMap, createTourStops, TourPanel, WAYPOINTS, WaypointHud, WaypointMarker } from './CourtNavigation.jsx';
import CourtZones from './CourtZones.jsx';
import PlayerAndShot from './PlayerAndShot.jsx';

// HUD updates should not recapture the arena's procedural light environment.
const StaticCourtArena = memo(CourtArena);

function NavigationReadout({ mapOpen, positionRef, waypoint, onSelect, onClear, onClose }) {
  const [position, setPosition] = useState(() => ({ ...positionRef.current }));
  useEffect(() => {
    if (!mapOpen && !waypoint) return;
    const readPosition = () => {
      const { x, z } = positionRef.current;
      setPosition((previous) => x === previous.x && z === previous.z ? previous : { x, z });
    };
    readPosition();
    const timer = setInterval(readPosition, 120);
    return () => clearInterval(timer);
  }, [mapOpen, positionRef, waypoint]);

  return mapOpen
    ? <ArenaMap open playerPosition={position} waypoint={waypoint} onSelectWaypoint={onSelect} onClearWaypoint={onClear} onClose={onClose} />
    : <WaypointHud waypoint={waypoint} playerPosition={position} onClearWaypoint={onClear} />;
}

export default function BasketballCourt({ portfolio, onSwitchClassic }) {
  const isDay = useTheme() === 'day';
  const projects = portfolio?.projects ?? [];
  const [heldProject, setHeldProject] = useState(null);
  const [proximity, setProximity] = useState({ hotspot: null, nearRack: false, staff: null, atChallengeSpot: false });
  const [dialog, setDialog] = useState(null);
  const [waypoint, setWaypoint] = useState(null);
  const [tourIndex, setTourIndex] = useState(null);
  const [challenge, setChallenge] = useState(null);
  const [looseBall, setLooseBall] = useState(false);
  const [shotPending, setShotPending] = useState(false);
  const [shotsMade, setShotsMade] = useState(0);
  const [discoveredSecrets, setDiscoveredSecrets] = useState([]);
  const [chargeState, setChargeState] = useState({ power: 0, charging: false });
  const [feedback, setFeedback] = useState('');
  const [showHint, setShowHint] = useState(true);
  const scoreboardTexture = useScoreboardTexture(shotsMade, challenge);

  const touchInputRef = useRef({ x: 0, y: 0 });
  const courtRef = useRef(null);
  const mapButtonRef = useRef(null);
  const shootTriggerRef = useRef(null);
  const playerPositionRef = useRef({ x: PLAYER_START[0], z: PLAYER_START[2] });
  const northNetPulseRef = useRef(0);
  const southNetPulseRef = useRef(0);
  const feedbackTimer = useRef(null);
  const filmTimer = useRef(null);
  const roundCount = useRef(0);

  const isModalOpen = dialog !== null;
  const { hotspot: nearbyHotspot, nearRack, staff: nearbyStaff, atChallengeSpot } = proximity;
  const challengeShot = getChallengeShot(challenge);
  const tourStops = createTourStops(projects);
  const tourStop = tourIndex === null ? null : tourStops[tourIndex];

  const showToast = useCallback((message) => {
    setFeedback(message);
    clearTimeout(feedbackTimer.current);
    feedbackTimer.current = setTimeout(() => setFeedback(''), 2800);
  }, []);

  useEffect(() => () => {
    clearTimeout(feedbackTimer.current);
    clearTimeout(filmTimer.current);
  }, []);

  const discoverSecret = useCallback((spot) => {
    if (spot?.secret && SECRET_IDS.includes(spot.id) && !discoveredSecrets.includes(spot.id)) {
      setDiscoveredSecrets((previous) => previous.includes(spot.id) ? previous : [...previous, spot.id]);
      sound.discover?.();
      showToast(`Discovered secret: ${spot.title}`);
    }
  }, [discoveredSecrets, showToast]);

  const handleProximity = useCallback((next) => {
    setProximity(next);
    discoverSecret(next.hotspot);
  }, [discoverSecret]);

  const handleChargeChange = useCallback((power, charging) => setChargeState({ power, charging }), []);
  const closeDialog = useCallback(() => setDialog(null), []);
  const openRack = useCallback(() => {
    setDialog({ type: 'rack' });
    setShowHint(false);
    sound.open();
  }, []);
  const openMap = useCallback(() => {
    setDialog({ type: 'map' });
    setShowHint(false);
  }, []);
  const closeMap = () => {
    closeDialog();
    requestAnimationFrame(() => mapButtonRef.current?.focus({ preventScroll: true }));
  };

  const openInspection = (project) => setDialog({ type: 'inspection', project });
  const openStaff = (staff) => {
    sound.open();
    setShowHint(false);
    setDialog({ type: 'staff', staff });
  };
  const openHotspot = useCallback((spot) => {
    if (!spot) return;
    setShowHint(false);
    sound.open();
    discoverSecret(spot);
    setDialog({ type: 'hotspot', spot });
  }, [discoverSecret]);

  const setDestination = (id, fromTour = false) => {
    const destination = WAYPOINTS.find((entry) => entry.id === id);
    if (destination) setWaypoint({ ...destination, fromTour });
  };
  const openDestination = (id) => {
    if (id === 'rack') openRack();
    else openHotspot(COURT_HOTSPOTS.find((spot) => spot.id === id));
  };

  const openFilm = (project, fromInspection = false) => setDialog({ type: 'film', project, fromInspection });
  const takeBall = (project) => {
    clearTimeout(filmTimer.current);
    if (shotPending && (project._id ?? project.slug) !== (heldProject?._id ?? heldProject?.slug)) {
      closeDialog();
      showToast('Wait for your shot to land before switching balls.');
      return;
    }
    setHeldProject(project);
    closeDialog();
    setShowHint(false);
    sound.dribble?.();
    const ball = getBallTierMeta(project);
    showToast(`Picked up ${project.title} ($${ball.price} · ${ball.label})`);
    requestAnimationFrame(() => courtRef.current?.focus({ preventScroll: true }));
  };

  const handleShotStart = useCallback(() => setShotPending(true), []);
  const handleShotResult = useCallback(({ project, made, challengeRound }) => {
    setShotPending(false);
    if (made) {
      setShotsMade((count) => count + 1);
      sound.swish?.();
    }
    if (challengeRound !== null) {
      setChallenge((current) => recordChallengeShot(current, challengeRound, made));
      showToast(made ? 'Challenge shot made!' : 'Missed. Recall the ball with R once it stops.');
      return;
    }
    if (!made) return;
    launchConfetti();
    showToast(`Swish! Opened ${project.title}`);
    clearTimeout(filmTimer.current);
    filmTimer.current = setTimeout(() => {
      setDialog((current) => current ?? { type: 'film', project, scored: true });
    }, 450);
  }, [showToast]);

  const startTour = () => {
    setShowHint(false);
    setTourIndex(0);
    setDestination(tourStops[0].destinationId, true);
  };
  const endTour = () => {
    setTourIndex(null);
    setWaypoint((current) => current?.fromTour ? null : current);
  };
  const nextTourStop = () => {
    const nextIndex = tourIndex + 1;
    if (nextIndex >= tourStops.length) {
      endTour();
      showToast('Tour complete. Explore the arena anytime.');
    } else {
      setTourIndex(nextIndex);
      setDestination(tourStops[nextIndex].destinationId, true);
    }
  };
  const startChallenge = (kind) => {
    if (shotPending) {
      closeDialog();
      showToast('Wait for your shot to finish before starting a challenge.');
      return;
    }
    clearTimeout(filmTimer.current);
    shootTriggerRef.current?.cancelCharge();
    setChallenge(createChallenge(kind, ++roundCount.current));
    closeDialog();
    setShowHint(false);
    requestAnimationFrame(() => courtRef.current?.focus({ preventScroll: true }));
  };

  useEffect(() => {
    const onKeyDown = (event) => {
      if (isModalOpen || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.target?.closest?.('input, textarea, select, [contenteditable]')) return;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) setShowHint(false);
      if (event.code === 'KeyM') openMap();
      if (event.code === 'KeyE') {
        if (nearbyStaff) openStaff(nearbyStaff);
        else if (nearbyHotspot) openHotspot(nearbyHotspot);
        else if (nearRack) openRack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isModalOpen, nearbyStaff, nearbyHotspot, nearRack, openHotspot, openMap, openRack]);

  return (
    <section ref={courtRef} tabIndex={-1} className="relative h-screen w-full overflow-hidden bg-ink-950" aria-label="Interactive 3D Basketball Court Portfolio">
      <Canvas shadows dpr={[1, 1.75]} camera={{ position: [0, 5.5, 16], fov: 50 }}>
        <StaticCourtArena isDay={isDay} northNetPulseRef={northNetPulseRef} southNetPulseRef={southNetPulseRef} scoreboardTexture={scoreboardTexture} />
        <CourtZones
          activeHotspotId={isModalOpen || nearbyStaff ? null : nearbyHotspot?.id}
          discoveredSecrets={discoveredSecrets}
          onInspectHotspot={openHotspot}
          scoreboardTexture={scoreboardTexture}
        />
        <ArenaNpcs paused={isModalOpen} nearbyStaffId={isModalOpen ? null : nearbyStaff?.id} onTalk={openStaff} />
        <WaypointMarker waypoint={waypoint} />
        <ChallengeSpot spot={challengeShot} ready={atChallengeSpot} />
        <BasketballRack projects={projects} nearRack={nearRack && !isModalOpen} heldProjectId={heldProject?._id ?? heldProject?.slug} onPickProject={openInspection} onOpenRackPicker={openRack} />
        <PlayerAndShot
          heldProject={heldProject}
          isModalOpen={isModalOpen}
          touchInputRef={touchInputRef}
          shootTriggerRef={shootTriggerRef}
          playerPositionRef={playerPositionRef}
          challengeShot={challengeShot}
          northNetPulseRef={northNetPulseRef}
          southNetPulseRef={southNetPulseRef}
          onProximityChange={handleProximity}
          onChargeChange={handleChargeChange}
          onShotFeedback={showToast}
          onShotStart={handleShotStart}
          onShotResult={handleShotResult}
          onShotCancel={() => setShotPending(false)}
          onLooseBallChange={setLooseBall}
        />
      </Canvas>

      <div inert={isModalOpen}>
        <CourtHud
          heldProject={heldProject}
          nearbyHotspot={nearbyHotspot}
          nearbyStaff={nearbyStaff}
          nearRack={nearRack}
          looseBall={looseBall}
          chargePower={chargeState.power}
          isCharging={chargeState.charging}
          shotPending={shotPending}
          challengeActive={Boolean(challengeShot)}
          shotsMade={shotsMade}
          discoveredSecrets={discoveredSecrets}
          feedback={feedback}
          showHint={showHint}
          touchInputRef={touchInputRef}
          onDismissHint={() => setShowHint(false)}
          onToggleHint={() => setShowHint((current) => !current)}
          onInspect={openHotspot}
          onTalk={openStaff}
          onOpenRack={openRack}
          onOpenMap={openMap}
          mapButtonRef={mapButtonRef}
          onStartTour={startTour}
          onOpenChallenges={() => setDialog({ type: 'challenges' })}
          onStartShoot={() => shootTriggerRef.current?.startCharging()}
          onReleaseShoot={() => shootTriggerRef.current?.releaseShot()}
          onCancelShoot={() => shootTriggerRef.current?.cancelCharge()}
          onInstantSwish={() => shootTriggerRef.current?.instantSwish()}
          onRecallBall={() => shootTriggerRef.current?.recallBall()}
          onCycleCamera={() => shootTriggerRef.current?.cycleCamera()}
          onSwitchClassic={onSwitchClassic}
          activityPanel={challenge ? <ChallengePanel challenge={challenge} ready={atChallengeSpot} hasBall={Boolean(heldProject)} onOpenRack={openRack} onRestart={() => startChallenge(challenge.kind)} onEnd={() => { shootTriggerRef.current?.cancelCharge(); setChallenge(null); }} /> : null}
          navigationPanel={(
            <>
              {tourStop && <TourPanel stop={tourStop} index={tourIndex} total={tourStops.length} onOpenStop={(stop) => stop.project ? openFilm(stop.project) : openDestination(stop.hotspotId)} onNext={nextTourStop} onSkip={endTour} />}
              {!isModalOpen && <NavigationReadout positionRef={playerPositionRef} waypoint={waypoint} onClear={() => setWaypoint(null)} />}
            </>
          )}
        />
      </div>

      <RackPickerModal open={dialog?.type === 'rack'} projects={projects} heldProjectId={heldProject?._id ?? heldProject?.slug} onInspect={openInspection} onClose={closeDialog} />
      <BallInspectionModal project={dialog?.type === 'inspection' ? dialog.project : null} onClose={closeDialog} onBack={openRack} onViewProject={(project) => openFilm(project, true)} onTakeShot={takeBall} />
      <ScoredProjectModal project={dialog?.type === 'film' ? dialog.project : null} scored={dialog?.scored} onClose={() => dialog?.fromInspection ? openInspection(dialog.project) : closeDialog()} onPickAnother={openRack} />
      <HotspotModal hotspot={dialog?.type === 'hotspot' ? dialog.spot : null} portfolio={portfolio} discoveredSecrets={discoveredSecrets} shotsMade={shotsMade} onClose={closeDialog} />
      <StaffModal staff={dialog?.type === 'staff' ? dialog.staff : null} onClose={closeDialog} onSetWaypoint={setDestination} onOpenDestination={openDestination} />
      {dialog?.type === 'map' && (
        <NavigationReadout
          mapOpen
          positionRef={playerPositionRef}
          waypoint={waypoint}
          onSelect={(destination) => {
            setWaypoint(destination);
            closeDialog();
            requestAnimationFrame(() => courtRef.current?.focus({ preventScroll: true }));
          }}
          onClear={() => setWaypoint(null)}
          onClose={closeMap}
        />
      )}
      {dialog?.type === 'challenges' && <ChallengeMenu onStart={startChallenge} onClose={closeDialog} />}
    </section>
  );
}
