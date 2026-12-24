// The player controller: movement, dribbling, the shot meter, jump shots,
// dunks, rebounds, the follow camera and screen shake.
//
// How a shot works:
//   1. Space down  -> the meter starts filling (the green window depends on the
//      legend's ratings and where you stand: see modes/scoring.js).
//   2. Space up    -> the release is graded (perfect / good / early / late) and
//      the outcome is decided right away (swish, make, rim-in, rim-out, short, long).
//   3. The ball then flies along an arc that SHOWS that outcome, and the game
//      screen is told the result when the ball reaches the rim (or the floor).
// Close to the rim, players who can dunk (dunk rating 55+) dunk instead.
//
// Per-frame values (ball position, player position...) are written to
// state/live.js for the effects code, so nothing here causes React re-renders.
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { sfx } from '../audio/sfx.js';
import { getHeightScale, getSpeedFactor } from '../characters/roster.js';
import { getMeterSpeed, getShotZone, gradeRelease, resolveShot } from '../modes/scoring.js';
import { gameEvents } from '../state/events.js';
import { live } from '../state/live.js';
import BasketballMesh from './BasketballMesh.jsx';
import { clampCameraPitch, getOrbitPose } from './courtCamera.js';
import { COURT_BOUNDS, COURT_PLAY_AREA, HOOPS, PLAYER_START } from './courtConfig.js';
import { advanceDribblePhase, createDribbleSample, PLAY_BALL_RADIUS, sampleDribble } from './dribbleMotion.js';
import HumanPlayer from './HumanPlayer.jsx';
import { pushOut } from './obstacles.js';
import { createShotPose, sampleShotGather, sampleShotRelease, SHOT_GATHER_SECONDS, SHOT_LAND_SECONDS, SHOT_POSE_END, SHOT_RELEASE_SECONDS } from './shotMotion.js';

const WALK_SPEED = 2.45;
const RUN_SPEED = 5.2;     // default pace
const SPRINT_SPEED = 8.4;  // hold Shift
const ACCEL = 11.5;
const DECEL = 14.0;
const GRAVITY = 15.5;
// Where a loose ball bounces back. Kept 0.7 m outside the area the player
// can walk in, so a ball resting at the edge (even in a corner) is always
// within reach (it used to stop up to 1.6 m beyond it, out of reach).
const ARENA_LIMIT = { x: COURT_BOUNDS.maxX + 0.7, z: COURT_BOUNDS.maxZ + 0.7 };
const PLAYER_RADIUS = 0.3;
const CELEBRATION_SECONDS = 1.9;

const CAMERA_PRESETS = [
  { name: 'Follow Cam', pitch: 0.36, dist: 7.2 },
  { name: 'Broadcast Cam', pitch: 0.52, dist: 13.5, yawOffset: -1.35 },
  { name: 'Close Cam', pitch: 0.2, dist: 4.6 },
  { name: 'Sky Cam', pitch: 1.05, dist: 16.5 },
];

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const smooth = (t) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};

function nearestHoop(x, z) {
  const d0 = Math.hypot(x - HOOPS[0].rim[0], z - HOOPS[0].rim[2]);
  const d1 = Math.hypot(x - HOOPS[1].rim[0], z - HOOPS[1].rim[2]);
  return d0 <= d1 ? HOOPS[0] : HOOPS[1];
}

function floorHeight(x, z) {
  if (Math.abs(x) <= COURT_PLAY_AREA.halfW && Math.abs(z) <= COURT_PLAY_AREA.halfL) return 0;
  return Math.abs(x) <= 16.25 && Math.abs(z) <= 26.25 ? -0.015 : -0.03;
}

function wrapAngle(angle) {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Player-local point (metres on a 1.88 m body, +Z forward) -> world point,
// for a body scaled by `scale` and lifted by `lift`.
function localToWorld(target, local, position, yaw, scale, lift = 0) {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const { x, y, z } = local;
  return target.set(
    position.x + (x * cos + z * sin) * scale,
    position.y + y * scale + lift,
    position.z + (-x * sin + z * cos) * scale,
  );
}

// World point -> player-local (inverse of localToWorld).
function worldToLocal(target, world, position, yaw, scale, lift = 0) {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  const wx = world.x - position.x;
  const wz = world.z - position.z;
  return target.set((wx * cos - wz * sin) / scale, (world.y - position.y - lift) / scale, (wx * sin + wz * cos) / scale);
}

export default function PlayerAndShot({
  character,
  paused = false,
  controlsLocked = false,
  movementLocked = false,
  autoReturn = false,
  activeSpot = null,
  cameraShake = true,
  resolveWindow,
  meterRef,
  teleportRef,
  touchInputRef,
  shootTriggerRef,
  northNetPulseRef,
  southNetPulseRef,
  onShotTaken,
  onShotResolved,
  onFeedback,
  onBallStateChange,
  onReady,
}) {
  const { camera, gl } = useThree();
  const heightScale = getHeightScale(character);
  const speedFactor = getSpeedFactor(character);
  const accel = character.signature?.id === 'crossover' ? ACCEL * 1.8 : ACCEL;

  const playerGroupRef = useRef(null);
  const ballGroupRef = useRef(null);

  const playerPos = useRef(new THREE.Vector3(...PLAYER_START));
  const playerVel = useRef(new THREE.Vector3());
  const playerYaw = useRef(Math.PI);
  const keysRef = useRef(new Set());
  const walkToggleRef = useRef(false);
  const dribblePhase = useRef(0);
  const stridePhase = useRef(0);
  const dribble = useMemo(createDribbleSample, []);
  const shotPose = useMemo(createShotPose, []);
  const releasePose = useMemo(createShotPose, []);

  // Read every frame by HumanPlayer / the legend avatar.
  const motionRef = useRef({
    speed: 0,
    moveState: 'idle',
    stridePhase: 0,
    dribble,
    shotPose,
    isDribbling: false,
    celebration: { id: character.celebration, time: 0, active: false },
    dunk: { active: false, t: 0 },
  });

  // Scratch objects (no allocations per frame)
  const tmp = useMemo(() => ({
    a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(),
    eye: new THREE.Vector3(), look: new THREE.Vector3(), local: new THREE.Vector3(),
  }), []);

  // Camera
  const camYaw = useRef(0);
  const camPitch = useRef(CAMERA_PRESETS[0].pitch);
  const camDist = useRef(CAMERA_PRESETS[0].dist);
  const presetIndex = useRef(0);
  const dragRef = useRef({ active: false, pointerId: null, lastX: 0, lastY: 0 });
  const camPos = useRef(new THREE.Vector3(0, 4.5, 15));
  const camLook = useRef(new THREE.Vector3(0, 1.4, 8));
  const shakeTime = useRef(0);

  // Player action: 'free' | 'charging' | 'queued' | 'shooting' | 'lowering' | 'dunking'
  const action = useRef('free');
  // Ball: 'held' | 'flight' | 'rattle' | 'free' | 'loose' | 'return'
  const ballState = useRef('held');
  const gather = useRef({ elapsed: 0, waiting: false, catchBall: new THREE.Vector3(), power: 0 });
  const shotPoseTime = useRef(-1);
  const charge = useRef({ value: 0, dir: 1, window: null, zone: null, hoop: HOOPS[0] });
  const ballPos = useRef(new THREE.Vector3(0, 1, 8));
  const ballVel = useRef(new THREE.Vector3());
  const flight = useRef({ start: new THREE.Vector3(), target: new THREE.Vector3(), elapsed: 0, duration: 1, arrived: false });
  const pendingShot = useRef(null);
  const returnPass = useRef({ from: new THREE.Vector3(), elapsed: 0, duration: 0.55, delay: 0 });
  const restTimer = useRef(0);
  const dunk = useRef({ t: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), lift: 0.8, hang: 0.16, slammed: false, hoop: HOOPS[0], shatter: false, power: 1 });
  const celebration = useRef({ pending: false, active: false, time: 0 });
  const squeak = useRef({ cooldown: 0, lastDirX: 0, lastDirZ: 1 });
  const lastBallState = useRef('held');
  const shootHeld = useRef(false);   // Space / SHOOT button is down
  const queuedShot = useRef(false);  // pressed while the ball was on its way back

  const setBallState = (next) => {
    ballState.current = next;
    if (lastBallState.current !== next) {
      lastBallState.current = next;
      onBallStateChange?.(next);
    }
  };

  // Fresh start for a new legend / game.
  useEffect(() => {
    playerPos.current.set(...PLAYER_START);
    playerVel.current.set(0, 0, 0);
    action.current = 'free';
    setBallState('held');
    pendingShot.current = null;
    shotPoseTime.current = -1;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [character.id]);

  useEffect(() => {
    if (!paused && !controlsLocked) return;
    keysRef.current.clear();
    if (touchInputRef?.current) {
      touchInputRef.current.x = 0;
      touchInputRef.current.y = 0;
    }
    if (action.current === 'charging') lowerBall();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused, controlsLocked]);

  const lowerBall = () => {
    action.current = !gather.current.waiting && gather.current.elapsed > 0 ? 'lowering' : 'free';
    charge.current.value = 0;
    if (meterRef?.current) meterRef.current.charging = false;
  };

  const cancelCharge = () => {
    if (action.current === 'charging') lowerBall();
  };

  // Mouse / touch drag orbits the camera, the wheel zooms.
  useEffect(() => {
    const dom = gl.domElement;
    // Only the finger (or mouse) that started the drag turns the camera: with
    // one thumb on the joystick and one dragging, both used to move it.
    const onPointerDown = (e) => {
      if (paused || dragRef.current.active) return;
      dragRef.current = { active: true, pointerId: e.pointerId, lastX: e.clientX, lastY: e.clientY };
    };
    const onPointerMove = (e) => {
      if (!dragRef.current.active || paused || e.pointerId !== dragRef.current.pointerId) return;
      const dx = e.clientX - dragRef.current.lastX;
      const dy = e.clientY - dragRef.current.lastY;
      dragRef.current.lastX = e.clientX;
      dragRef.current.lastY = e.clientY;
      camYaw.current -= dx * 0.0065;
      camPitch.current = clampCameraPitch(camPitch.current + dy * 0.0045);
    };
    const onPointerUp = (e) => {
      if (e?.pointerId === undefined || e.pointerId === dragRef.current.pointerId) dragRef.current.active = false;
    };
    const onWheel = (e) => {
      if (paused) return;
      e.preventDefault();
      camDist.current = clamp(camDist.current + e.deltaY * 0.008, 3.2, 19);
    };
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('blur', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('blur', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
    };
  }, [gl, paused]);

  const targetHoop = () => (activeSpot ? HOOPS[0] : nearestHoop(playerPos.current.x, playerPos.current.z));
  const insideSpot = () => !activeSpot || Math.hypot(playerPos.current.x - activeSpot.x, playerPos.current.z - activeSpot.z) <= activeSpot.radius;

  const startDunk = (hoop, zoneInfo) => {
    const d = dunk.current;
    const px = playerPos.current.x;
    const pz = playerPos.current.z;
    let dx = hoop.rim[0] - px;
    let dz = hoop.rim[2] - pz;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    // Never take off from behind the backboard: approach from the court side.
    if (Math.sign(dz) !== -hoop.dirZ && Math.abs(dz) > 0.2) dz = -hoop.dirZ * Math.abs(dz);
    d.t = 0;
    d.from.copy(playerPos.current);
    d.to.set(hoop.rim[0] - dx * 0.5, 0, hoop.rim[2] + hoop.dirZ * 0.5);
    d.lift = clamp(hoop.rim[1] + 0.34 - 2.28 * heightScale, 0.38, 1.15);
    d.hang = character.signature?.id === 'air-time' ? 0.42 : 0.16;
    d.slammed = false;
    d.hoop = hoop;
    const speedNorm = clamp(Math.hypot(playerVel.current.x, playerVel.current.z) / SPRINT_SPEED, 0, 1);
    d.power = clamp(character.stats.dunk / 100 * (0.65 + 0.35 * speedNorm), 0.3, 1);
    d.shatter = character.signature?.id === 'glass-breaker' && Math.random() < 0.35;
    playerYaw.current = Math.atan2(hoop.rim[0] - px, hoop.rim[2] - pz);
    gather.current.catchBall.copy(dribble.ball.lengthSq() ? dribble.ball : tmp.a.set(-0.3, 1, 0.3));
    action.current = 'dunking';
    pendingShot.current = { ...zoneInfo, zone: 'dunk', grade: 'perfect', outcome: 'dunk', made: true, hoopId: hoop.id, dunk: true };
    onShotTaken?.(pendingShot.current);
    celebration.current.active = false;
  };

  const startCharging = () => {
    shootHeld.current = true;
    // Pressed while the ball is still coming back: start the shot the moment
    // it lands in your hands (if the button is still held).
    if (!paused && !controlsLocked && action.current === 'free' && ballState.current === 'return') {
      queuedShot.current = true;
      return;
    }
    if (paused || controlsLocked || action.current !== 'free' || ballState.current !== 'held') return;
    if (!insideSpot()) {
      onFeedback?.('Get inside the glowing ring to shoot.');
      return;
    }
    const hoop = targetHoop();
    const zoneInfo = getShotZone(character, playerPos.current.x, playerPos.current.z, hoop.rim);
    if (zoneInfo.zone === 'dunk' && !activeSpot) {
      startDunk(hoop, zoneInfo);
      return;
    }
    const window = resolveWindow(zoneInfo.zone);
    charge.current = { value: 0.04, dir: 1, window, zone: zoneInfo, hoop };
    action.current = 'charging';
    gather.current.elapsed = 0;
    gather.current.waiting = dribblePhase.current > 0.16 && dribblePhase.current < 0.88;
    if (dribble.ball.lengthSq() === 0) sampleDribble(dribble, 0, 0, -1);
    gather.current.catchBall.copy(dribble.ball);
    celebration.current.active = false;
    if (meterRef?.current) Object.assign(meterRef.current, { charging: true, power: 0.04, window, zone: zoneInfo });
  };

  const releaseShot = (overridePower = null) => {
    shootHeld.current = false;
    queuedShot.current = false;
    if (paused || action.current !== 'charging') return;
    const power = overridePower ?? charge.current.value;
    const { window, zone, hoop } = charge.current;
    const grade = gradeRelease(power, window);
    const { made, outcome } = resolveShot(grade, power, window);
    gather.current.power = power;
    action.current = 'queued';
    pendingShot.current = { ...zone, grade, outcome, made, power, hoopId: hoop.id };
    if (meterRef?.current) Object.assign(meterRef.current, { charging: false, lastPower: power, lastGrade: grade, lastAt: performance.now() });
    gameEvents.emit('shot:release', { power, grade, position: { x: playerPos.current.x, y: 2.2 * heightScale, z: playerPos.current.z } });
    onShotTaken?.(pendingShot.current);
  };

  const beginThrow = () => {
    action.current = 'shooting';
    shotPoseTime.current = 0;
    playerVel.current.set(0, 0, 0);
  };

  const launchShot = () => {
    const shot = pendingShot.current;
    const hoop = HOOPS.find((h) => h.id === shot?.hoopId) ?? targetHoop();
    const f = flight.current;
    sampleShotRelease(releasePose, SHOT_RELEASE_SECONDS);
    localToWorld(f.start, releasePose.ball, playerPos.current, playerYaw.current, heightScale, releasePose.lift);
    ballPos.current.copy(f.start);
    setBallState('flight');
    f.elapsed = 0;
    f.arrived = false;

    const [rx, ry, rz] = hoop.rim;
    const dx = rx - f.start.x;
    const dz = rz - f.start.z;
    const dist = Math.hypot(dx, dz) || 1;
    const towardX = dx / dist;
    const towardZ = dz / dist;
    f.duration = clamp(0.62 + dist * 0.034, 0.64, 1.5);

    switch (shot?.outcome) {
      case 'swish':
        f.target.set(rx, ry + 0.05, rz);
        break;
      case 'make':
        f.target.set(rx + towardX * 0.12, ry + 0.07, rz + towardZ * 0.12);
        break;
      case 'rim-in':
      case 'rim-out':
        // Front of the rim, nearest the shooter.
        f.target.set(rx - towardX * 0.36, ry + 0.1, rz - towardZ * 0.36);
        break;
      case 'short': {
        const ratio = 0.72 + Math.random() * 0.16;
        f.target.set(f.start.x + dx * ratio, ry - 0.45, f.start.z + dz * ratio);
        break;
      }
      default: // 'long': off the glass
        f.target.set(rx + (Math.random() - 0.5) * 0.5, ry + 0.6, hoop.backboardZ + hoop.dirZ * 0.24);
    }
    // Higher arc for long shots: aim the apex above the rim.
    const T = f.duration;
    ballVel.current.set(
      (f.target.x - f.start.x) / T,
      (f.target.y - f.start.y + 0.5 * GRAVITY * T * T) / T,
      (f.target.z - f.start.z) / T,
    );
    sfx.release();
  };

  const finishShot = (made, extra = {}) => {
    if (!pendingShot.current) return;
    const shot = { ...pendingShot.current, ...extra, made };
    pendingShot.current = null;
    if (made) celebration.current.pending = shouldCelebrate(shot);
    onShotResolved?.(shot);
  };

  function shouldCelebrate(shot) {
    return shot.zone === 'dunk' || shot.zone === 'deep' || shot.zone === 'heave' || (shot.three && shot.grade === 'perfect') || Math.random() < 0.25;
  }

  const pulseNet = (hoopId) => {
    if (hoopId === 'north') northNetPulseRef.current = 1;
    else southNetPulseRef.current = 1;
  };

  const startReturn = (delay = 0.25) => {
    returnPass.current.from.copy(ballPos.current);
    returnPass.current.elapsed = 0;
    returnPass.current.delay = delay;
    returnPass.current.duration = clamp(0.35 + ballPos.current.distanceTo(playerPos.current) * 0.035, 0.4, 0.9);
    setBallState('return');
  };

  const catchBall = () => {
    dribblePhase.current = 0;
    setBallState('held');
    sfx.dribble(0.6);
    if (queuedShot.current) {
      queuedShot.current = false;
      if (shootHeld.current) startCharging();
    }
  };

  // Buttons on the HUD (touch) call these.
  useEffect(() => {
    shootTriggerRef.current = {
      startCharging,
      releaseShot,
      cancelCharge,
      recallBall: () => {
        if (ballState.current !== 'loose' && ballState.current !== 'free') return;
        if (pendingShot.current) return;
        startReturn(0);
        onFeedback?.('Ball recalled.');
      },
      cycleCamera: () => {
        presetIndex.current = (presetIndex.current + 1) % CAMERA_PRESETS.length;
        const p = CAMERA_PRESETS[presetIndex.current];
        camPitch.current = p.pitch;
        camDist.current = p.dist;
        if (p.yawOffset) camYaw.current = playerYaw.current + Math.PI + p.yawOffset;
        onFeedback?.(`Camera: ${p.name}`);
      },
    };
  });

  // Keyboard
  useEffect(() => {
    const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'];
    const onKeyDown = (event) => {
      if (paused || event.target?.closest?.('input, textarea, select, [contenteditable]')) return;
      const { code } = event;
      if (MOVE_KEYS.includes(code)) keysRef.current.add(code);
      if (code.startsWith('Arrow') || code === 'Space') event.preventDefault();
      if (code === 'CapsLock' && !event.repeat) {
        walkToggleRef.current = !walkToggleRef.current;
        onFeedback?.(walkToggleRef.current ? 'Walking (CapsLock to run)' : 'Running (hold Shift to sprint)');
      }
      if (code === 'Space' && !event.repeat) startCharging();
      if (code === 'KeyR' && !event.repeat) shootTriggerRef.current?.recallBall();
      if (code === 'KeyV' && !event.repeat) shootTriggerRef.current?.cycleCamera();
    };
    const onKeyUp = (event) => {
      keysRef.current.delete(event.code);
      if (event.code === 'Space') {
        event.preventDefault();
        releaseShot();
      }
    };
    const onBlur = () => {
      keysRef.current.clear();
      cancelCharge();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  });

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const keys = keysRef.current;
    const motion = motionRef.current;

    // Teleport requests from the game screen (new rack, new spot, restart).
    if (teleportRef?.current) {
      const { x, z } = teleportRef.current;
      teleportRef.current = null;
      playerPos.current.set(x, 0, z);
      playerVel.current.set(0, 0, 0);
      const hoop = HOOPS[0];
      playerYaw.current = Math.atan2(hoop.rim[0] - x, hoop.rim[2] - z);
      camYaw.current = Math.atan2(x - hoop.rim[0], z - hoop.rim[2]);
      camPitch.current = CAMERA_PRESETS[0].pitch;
      if (ballState.current !== 'held' && !pendingShot.current) catchBall();
    }

    if (paused) {
      updateCamera(dt, 0);
      return;
    }

    const locked = controlsLocked;
    if (!locked) {
      if (keys.has('KeyQ')) camYaw.current += dt * 1.8;
      if (keys.has('KeyE')) camYaw.current -= dt * 1.8;
    }

    // ---- 1. Movement input (relative to the camera) ----
    let rawRight = locked ? 0 : touchInputRef.current.x;
    let rawForward = locked ? 0 : -touchInputRef.current.y;
    if (!locked) {
      if (keys.has('KeyA') || keys.has('ArrowLeft')) rawRight -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) rawRight += 1;
      if (keys.has('KeyW') || keys.has('ArrowUp')) rawForward += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) rawForward -= 1;
    }
    const fwdX = -Math.sin(camYaw.current);
    const fwdZ = -Math.cos(camYaw.current);
    const rightX = Math.cos(camYaw.current);
    const rightZ = -Math.sin(camYaw.current);
    const moveX = rightX * rawRight + fwdX * rawForward;
    const moveZ = rightZ * rawRight + fwdZ * rawForward;
    const inputLen = Math.hypot(moveX, moveZ);

    const preparing = action.current === 'charging' || action.current === 'queued';
    const lowering = action.current === 'lowering';
    const dunking = action.current === 'dunking';
    const inShotStance = shotPoseTime.current >= 0 && shotPoseTime.current < SHOT_LAND_SECONDS + 0.06;
    const canMove = !movementLocked && !preparing && !lowering && !inShotStance && !dunking;
    const hasInput = inputLen > 0.08 && canMove;

    if (hasInput && celebration.current.active) celebration.current.active = false;

    let targetSpeed = 0;
    if (hasInput) {
      const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
      const gear = sprint ? SPRINT_SPEED : walkToggleRef.current ? WALK_SPEED : RUN_SPEED;
      targetSpeed = gear * speedFactor * Math.min(1, inputLen);
    }

    if (!dunking) {
      const desiredVx = hasInput ? (moveX / inputLen) * targetSpeed : 0;
      const desiredVz = hasInput ? (moveZ / inputLen) * targetSpeed : 0;
      const blend = Math.min(1, dt * (hasInput ? accel : DECEL));
      playerVel.current.x = THREE.MathUtils.lerp(playerVel.current.x, desiredVx, blend);
      playerVel.current.z = THREE.MathUtils.lerp(playerVel.current.z, desiredVz, blend);
    }

    let currentSpeed = Math.hypot(playerVel.current.x, playerVel.current.z);
    if (!dunking) {
      if (currentSpeed > 0.02) {
        playerPos.current.x = clamp(playerPos.current.x + playerVel.current.x * dt, COURT_BOUNDS.minX, COURT_BOUNDS.maxX);
        playerPos.current.z = clamp(playerPos.current.z + playerVel.current.z * dt, COURT_BOUNDS.minZ, COURT_BOUNDS.maxZ);
        pushOut(playerPos.current, PLAYER_RADIUS, live.obstacles);
      } else {
        playerVel.current.set(0, 0, 0);
        currentSpeed = 0;
      }
    }

    // Sneaker squeaks on hard cuts.
    squeak.current.cooldown -= dt;
    if (currentSpeed > 3.6) {
      const dirX = playerVel.current.x / currentSpeed;
      const dirZ = playerVel.current.z / currentSpeed;
      if (dirX * squeak.current.lastDirX + dirZ * squeak.current.lastDirZ < 0.55 && squeak.current.cooldown <= 0) {
        sfx.shoeSqueak();
        squeak.current.cooldown = 0.45;
      }
      squeak.current.lastDirX = THREE.MathUtils.lerp(squeak.current.lastDirX, dirX, Math.min(1, dt * 4));
      squeak.current.lastDirZ = THREE.MathUtils.lerp(squeak.current.lastDirZ, dirZ, Math.min(1, dt * 4));
    }

    // Facing: toward the hoop while shooting, else toward travel.
    if (preparing || action.current === 'shooting') {
      const hoop = charge.current.hoop;
      const targetYaw = Math.atan2(hoop.rim[0] - playerPos.current.x, hoop.rim[2] - playerPos.current.z);
      playerYaw.current += wrapAngle(targetYaw - playerYaw.current) * Math.min(1, dt * 14);
    } else if (currentSpeed > 0.15 && !dunking) {
      const targetYaw = Math.atan2(playerVel.current.x, playerVel.current.z);
      playerYaw.current += wrapAngle(targetYaw - playerYaw.current) * Math.min(1, dt * 10);
    }

    if (currentSpeed > 0.12) stridePhase.current += currentSpeed * dt * (currentSpeed > 4.2 ? 2.15 : 2.85);

    // ---- 2. Dribble ----
    const held = ballState.current === 'held';
    const waitingForCatch = preparing && gather.current.waiting;
    motion.isDribbling = held && (action.current === 'free' || waitingForCatch);
    if (motion.isDribbling) {
      const previous = dribblePhase.current;
      const nextBounce = advanceDribblePhase(previous, dt, currentSpeed);
      const catching = waitingForCatch && nextBounce < previous;
      dribblePhase.current = catching ? 0 : nextBounce;
      if (previous < 0.49 && dribblePhase.current >= 0.49) sfx.dribble(0.55 + currentSpeed / 16);
      sampleDribble(dribble, dribblePhase.current, currentSpeed, -1);
      if (catching) {
        gather.current.waiting = false;
        gather.current.catchBall.copy(dribble.ball);
      }
    }

    // ---- 3. Shot / dunk poses ----
    let flightDelta = dt;
    let lift = 0;
    if (dunking) {
      lift = updateDunk(dt);
    } else if (shotPoseTime.current >= 0) {
      shotPoseTime.current += dt;
      sampleShotRelease(shotPose, shotPoseTime.current);
      if (action.current === 'shooting' && shotPoseTime.current >= SHOT_RELEASE_SECONDS) {
        launchShot();
        flightDelta = shotPoseTime.current - SHOT_RELEASE_SECONDS;
        action.current = 'free';
      }
      if (shotPoseTime.current >= SHOT_POSE_END) shotPoseTime.current = -1;
      lift = shotPose.lift;
    } else if (preparing && !gather.current.waiting) {
      gather.current.elapsed = Math.min(SHOT_GATHER_SECONDS, gather.current.elapsed + dt);
      sampleShotGather(shotPose, gather.current.elapsed, gather.current.catchBall);
      if (action.current === 'queued' && gather.current.elapsed >= SHOT_GATHER_SECONDS) beginThrow();
    } else if (lowering) {
      gather.current.elapsed = Math.max(0, gather.current.elapsed - dt);
      sampleShotGather(shotPose, gather.current.elapsed, gather.current.catchBall);
      if (gather.current.elapsed === 0) action.current = 'free';
    } else {
      shotPose.strength = 0;
      shotPose.rightGrip = 0;
      shotPose.leftGrip = 0;
      shotPose.lift = 0;
    }

    const stance = shotPose.strength > 0.5 && (preparing || lowering || inShotStance || dunking);
    let moveState = 'idle';
    if (!stance) {
      if (currentSpeed > 6.4) moveState = 'sprint';
      else if (currentSpeed > 3.2) moveState = 'run';
      else if (currentSpeed > 0.15) moveState = 'walk';
    }
    motion.speed = currentSpeed;
    motion.moveState = moveState;
    motion.stridePhase = stridePhase.current;

    // Celebrations once the player has landed and is standing still.
    const c = celebration.current;
    if (c.pending && action.current === 'free' && currentSpeed < 0.3 && shotPoseTime.current < 0) {
      c.pending = false;
      c.active = true;
      c.time = 0;
      gameEvents.emit('celebrate', { characterId: character.id, celebration: character.celebration });
    }
    if (c.active) {
      c.time += dt;
      if (c.time >= CELEBRATION_SECONDS || action.current !== 'free') c.active = false;
    }
    motion.celebration.id = character.celebration;
    motion.celebration.time = c.time;
    motion.celebration.active = c.active;

    if (playerGroupRef.current) {
      playerGroupRef.current.position.set(playerPos.current.x, lift, playerPos.current.z);
      playerGroupRef.current.rotation.y = playerYaw.current;
      playerGroupRef.current.scale.setScalar(heightScale);
    }

    // ---- 4. Shot meter ----
    if (action.current === 'charging') {
      const ch = charge.current;
      ch.value += ch.dir * dt * getMeterSpeed(character);
      if (ch.value >= 1) { ch.value = 1; ch.dir = -1; }
      else if (ch.value <= 0.04) { ch.value = 0.04; ch.dir = 1; }
      if (meterRef?.current) meterRef.current.power = ch.value;
    }
    if (meterRef?.current) {
      const hoop = targetHoop();
      meterRef.current.live = getShotZone(character, playerPos.current.x, playerPos.current.z, hoop.rim);
      meterRef.current.insideSpot = insideSpot();
    }

    // ---- 5. Ball ----
    updateBall(dt, flightDelta, currentSpeed, lift);

    // ---- 6. Shared live data + camera ----
    live.player.position.set(playerPos.current.x, lift, playerPos.current.z);
    live.player.yaw = playerYaw.current;
    live.player.speed = currentSpeed;
    live.player.heightM = character.heightM;
    live.ball.position.copy(ballPos.current);
    live.ball.velocity.copy(ballVel.current);
    live.ball.inFlight = ballState.current === 'flight' || ballState.current === 'rattle';
    live.ball.held = ballState.current === 'held';

    updateCamera(dt, lift);
  }, -2);

  function updateDunk(dt) {
    const d = dunk.current;
    const shot = pendingShot.current;
    d.t += dt;
    const GATHER = 0.18;
    const SLAM = 0.6;
    const hangEnd = SLAM + d.hang;
    const land = hangEnd + 0.3;
    const end = land + 0.24;
    const t = d.t;

    // Glide from the takeoff spot to just in front of the rim.
    const u = smooth(t / SLAM);
    playerPos.current.x = THREE.MathUtils.lerp(d.from.x, d.to.x, u);
    playerPos.current.z = THREE.MathUtils.lerp(d.from.z, d.to.z, u);
    playerVel.current.set(0, 0, 0);

    let lift = 0;
    if (t < GATHER) lift = 0;
    else if (t < SLAM) lift = d.lift * Math.sin(((t - GATHER) / (SLAM - GATHER)) * Math.PI / 2);
    else if (t < hangEnd) lift = d.lift - 0.05 * ((t - SLAM) / Math.max(0.01, d.hang));
    else if (t < land) {
      const v = (t - hangEnd) / (land - hangEnd);
      lift = (d.lift - 0.05) * (1 - v * v);
    }

    // Body pose through the shot rig: ball overhead in both hands, then
    // hands on the rim while hanging, then let go and land.
    const pose = shotPose;
    const R = PLAY_BALL_RADIUS;
    const strengthOut = 1 - smooth((t - land) / (end - land));
    pose.strength = Math.max(0, strengthOut);
    pose.load = t < GATHER ? 0.85 * (t / GATHER) : 0.85 * (1 - smooth((t - GATHER) / 0.12));
    pose.extension = t >= GATHER && t < hangEnd ? 1 : 0;
    pose.landing = t >= land - 0.05 ? smooth((t - land + 0.05) / 0.12) * (1 - smooth((t - land - 0.1) / 0.14)) : 0;
    pose.followThrough = 0;
    pose.lift = lift;

    if (!d.slammed) {
      const rise = smooth((t - GATHER * 0.4) / (SLAM - GATHER * 0.4));
      pose.ball.copy(gather.current.catchBall).lerp(tmp.a.set(0, 1.3, 0.32), smooth(t / GATHER));
      pose.ball.lerp(tmp.a.set(0, 2.32, 0.42), rise);
      pose.rightPalm.copy(pose.ball).add(tmp.b.set(-R, 0, 0));
      pose.leftPalm.copy(pose.ball).add(tmp.b.set(R, 0, 0));
      pose.rightNormal.set(1, 0, 0);
      pose.leftNormal.set(-1, 0, 0);
      pose.rightFingers.set(0, 1, 0.2);
      pose.leftFingers.set(0, 1, 0.2);
      pose.rightGrip = 1;
      pose.leftGrip = 1;
      localToWorld(ballPos.current, pose.ball, playerPos.current, playerYaw.current, heightScale, lift);
      if (t >= SLAM) {
        d.slammed = true;
        const [rx, ry, rz] = d.hoop.rim;
        ballPos.current.set(rx, ry + 0.1, rz);
        ballVel.current.set(0, -6.5, d.hoop.dirZ * 0.4);
        setBallState('free');
        pulseNet(d.hoop.id);
        gameEvents.emit('dunk', { position: { x: rx, y: ry, z: rz }, characterId: character.id, power: d.power, shatter: d.shatter });
        finishShot(true, { shatter: d.shatter });
      }
    } else {
      // Hands on the rim.
      const [rx, ry, rz] = d.hoop.rim;
      worldToLocal(tmp.local, tmp.a.set(rx, ry, rz), playerPos.current, playerYaw.current, heightScale, lift);
      const grip = t < hangEnd ? 1 : Math.max(0, 1 - (t - hangEnd) / 0.12);
      pose.rightPalm.set(tmp.local.x - 0.2, tmp.local.y + 0.02, Math.max(0.25, tmp.local.z - 0.38));
      pose.leftPalm.set(tmp.local.x + 0.2, tmp.local.y + 0.02, Math.max(0.25, tmp.local.z - 0.38));
      pose.rightNormal.set(0, -0.6, 0.8);
      pose.leftNormal.set(0, -0.6, 0.8);
      pose.rightFingers.set(0, 0.2, 1);
      pose.leftFingers.set(0, 0.2, 1);
      pose.rightGrip = grip;
      pose.leftGrip = grip;
    }

    motionRef.current.dunk.active = true;
    motionRef.current.dunk.t = clamp(t / end, 0, 1);
    if (t >= end) {
      action.current = 'free';
      motionRef.current.dunk.active = false;
      pose.strength = 0;
      pose.rightGrip = 0;
      pose.leftGrip = 0;
      pose.lift = 0;
      if (shot) finishShot(true);
    }
    return lift;
  }

  function updateBall(dt, flightDelta, currentSpeed, lift) {
    const ball = ballGroupRef.current;
    const state = ballState.current;
    const pos = ballPos.current;
    const vel = ballVel.current;

    if (state === 'held') {
      if (motionRef.current.isDribbling) {
        tmp.local.copy(dribble.ball);
        // Keep the bounce on the floor for taller (scaled) players.
        tmp.local.y = PLAY_BALL_RADIUS / heightScale + (dribble.ball.y - PLAY_BALL_RADIUS);
        localToWorld(pos, tmp.local, playerPos.current, playerYaw.current, heightScale);
        pos.y = Math.max(pos.y, PLAY_BALL_RADIUS + floorHeight(pos.x, pos.z));
        if (ball) ball.rotation.x += dt * (0.7 + currentSpeed * 0.22);
      } else if (action.current !== 'dunking') {
        localToWorld(pos, shotPose.ball, playerPos.current, playerYaw.current, heightScale, lift);
      }
    } else if (state === 'flight') {
      const f = flight.current;
      f.elapsed += flightDelta;
      pos.addScaledVector(vel, flightDelta);
      pos.y -= 0.5 * GRAVITY * flightDelta * flightDelta;
      vel.y -= GRAVITY * flightDelta;
      if (ball) ball.rotation.x -= flightDelta * 9.5;
      const shot = pendingShot.current;
      const hoop = HOOPS.find((h) => h.id === shot?.hoopId) ?? HOOPS[0];

      if (!f.arrived && f.elapsed >= f.duration && shot) {
        f.arrived = true;
        const [rx, ry, rz] = hoop.rim;
        const rimPos = { x: rx, y: ry, z: rz };
        if (shot.outcome === 'swish' || shot.outcome === 'make') {
          if (shot.outcome === 'make') gameEvents.emit('rim:hit', { position: rimPos, strength: 0.25 });
          gameEvents.emit('net:swish', { position: rimPos });
          pulseNet(hoop.id);
          pos.set(rx, ry, rz);
          vel.set(0, -3.4, hoop.dirZ * 0.15);
          setBallState('free');
          finishShot(true, { swish: shot.outcome === 'swish' });
        } else if (shot.outcome === 'rim-in') {
          gameEvents.emit('rim:hit', { position: rimPos, strength: 0.75 });
          // Hop up off the front rim and drop into the middle.
          const T = 0.42;
          vel.set((rx - pos.x) / T, (0.5 * GRAVITY * T * T + (ry + 0.05 - pos.y)) / T, (rz - pos.z) / T);
          flight.current.elapsed = 0;
          flight.current.duration = T;
          setBallState('rattle');
        } else if (shot.outcome === 'rim-out') {
          gameEvents.emit('rim:hit', { position: rimPos, strength: 1 });
          const awayX = pos.x - rx;
          const awayZ = pos.z - rz;
          const len = Math.hypot(awayX, awayZ) || 1;
          vel.set((awayX / len) * 2.6 + (Math.random() - 0.5), 3.2, (awayZ / len) * 2.6);
          setBallState('free');
          finishShot(false);
        }
      }
      collide(hoop);
      // Airballs and shots off the glass are decided when they land.
      const floorY = floorHeight(pos.x, pos.z) + PLAY_BALL_RADIUS;
      if (pos.y <= floorY && ballState.current === 'flight') {
        pos.y = floorY;
        gameEvents.emit('ball:bounce', { position: { x: pos.x, y: pos.y, z: pos.z }, strength: clamp(Math.abs(vel.y) / 8, 0.1, 1) });
        vel.y = Math.abs(vel.y) * 0.56;
        vel.x *= 0.78;
        vel.z *= 0.78;
        setBallState('free');
        if (pendingShot.current && !pendingShot.current.dunk) finishShot(false);
      }
    } else if (state === 'rattle') {
      const f = flight.current;
      f.elapsed += dt;
      pos.addScaledVector(vel, dt);
      pos.y -= 0.5 * GRAVITY * dt * dt;
      vel.y -= GRAVITY * dt;
      if (f.elapsed >= f.duration) {
        const hoop = HOOPS.find((h) => h.id === pendingShot.current?.hoopId) ?? HOOPS[0];
        const [rx, ry, rz] = hoop.rim;
        gameEvents.emit('rim:hit', { position: { x: rx, y: ry, z: rz }, strength: 0.35 });
        gameEvents.emit('net:swish', { position: { x: rx, y: ry, z: rz } });
        pulseNet(hoop.id);
        pos.set(rx, ry, rz);
        vel.set(0, -3, 0);
        setBallState('free');
        finishShot(true, { swish: false });
      }
    } else if (state === 'free' || state === 'loose') {
      pos.addScaledVector(vel, dt);
      pos.y -= 0.5 * GRAVITY * dt * dt;
      vel.y -= GRAVITY * dt;
      if (ball) ball.rotation.x -= dt * vel.length() * 2;
      collide(nearestHoop(pos.x, pos.z));
      const floor = floorHeight(pos.x, pos.z) + PLAY_BALL_RADIUS;
      if (pos.y <= floor) {
        pos.y = floor;
        if (Math.abs(vel.y) > 1.2) gameEvents.emit('ball:bounce', { position: { x: pos.x, y: pos.y, z: pos.z }, strength: clamp(Math.abs(vel.y) / 8, 0.1, 1) });
        vel.y = Math.abs(vel.y) * 0.56;
        vel.x *= 0.78;
        vel.z *= 0.78;
        if (vel.y < 0.9) {
          vel.y = 0;
          restTimer.current += dt;
          vel.x *= 0.96;
          vel.z *= 0.96;
        }
      }
      // Hoop stanchions and poles
      const hit = pushOut(pos, PLAY_BALL_RADIUS, live.obstacles, pos.y - PLAY_BALL_RADIUS);
      if (hit) {
        const into = vel.x * hit.x + vel.z * hit.z;
        if (into < 0) {
          vel.x -= 1.6 * into * hit.x;
          vel.z -= 1.6 * into * hit.z;
        }
      }
      // Arena walls
      if (Math.abs(pos.x) > ARENA_LIMIT.x) { pos.x = Math.sign(pos.x) * ARENA_LIMIT.x; vel.x *= -0.6; }
      if (Math.abs(pos.z) > ARENA_LIMIT.z) { pos.z = Math.sign(pos.z) * ARENA_LIMIT.z; vel.z *= -0.6; }

      const lastShotMade = lastResultMade.current;
      if (state === 'free' && pos.y <= floor + 0.02 && (autoReturn || lastShotMade) && !pendingShot.current && action.current !== 'dunking') {
        startReturn(lastShotMade ? 0.35 : 0.5);
      } else if (state === 'free' && vel.y === 0 && Math.hypot(vel.x, vel.z) < 0.6 && !pendingShot.current) {
        setBallState('loose');
        onFeedback?.('Rebound! Run to the ball or press R.');
      }
      // Pick up a loose ball by running into it.
      if ((ballState.current === 'loose' || ballState.current === 'free') && !pendingShot.current && action.current === 'free') {
        if (Math.hypot(playerPos.current.x - pos.x, playerPos.current.z - pos.z) < 1.1 && pos.y < 1.6) catchBall();
      }
    } else if (state === 'return') {
      const r = returnPass.current;
      if (r.delay > 0) {
        r.delay -= dt;
        // let it keep rolling a little, then the pass starts from where it is
        pos.addScaledVector(vel, dt * 0.5);
        pos.y = Math.max(pos.y, floorHeight(pos.x, pos.z) + PLAY_BALL_RADIUS);
        if (r.delay <= 0) r.from.copy(pos);
      } else {
        r.elapsed += dt;
        const t = clamp(r.elapsed / r.duration, 0, 1);
        localToWorld(tmp.a, tmp.c.set(-0.3, 1.0, 0.35), playerPos.current, playerYaw.current, heightScale);
        pos.lerpVectors(r.from, tmp.a, t);
        pos.y += Math.sin(Math.PI * t) * (0.8 + r.duration * 0.8);
        if (ball) ball.rotation.x -= dt * 12;
        if (t >= 1) catchBall();
      }
    }

    if (ball) ball.position.copy(pos);
  }

  // Remember whether the last finished shot was made (made shots come back by themselves).
  const lastResultMade = useRef(false);
  useEffect(() => gameEvents.on('shot:result', (result) => { lastResultMade.current = Boolean(result.made); }), []);

  function collide(hoop) {
    const pos = ballPos.current;
    const vel = ballVel.current;
    const boardFront = hoop.backboardZ + hoop.dirZ * 0.26;
    const pastBoard = hoop.dirZ > 0 ? pos.z < boardFront : pos.z > boardFront;
    if (pastBoard && pos.y > 2.75 && pos.y < 4.2 && Math.abs(pos.x) < 1.2 && Math.sign(vel.z) === -hoop.dirZ) {
      pos.z = boardFront + hoop.dirZ * 0.02;
      vel.z = hoop.dirZ * Math.abs(vel.z) * 0.55;
      gameEvents.emit('backboard:hit', { position: { x: pos.x, y: pos.y, z: pos.z }, strength: clamp(Math.abs(vel.z) / 6, 0.2, 1) });
    }
  }

  function updateCamera(dt, lift) {
    const zoom = action.current === 'charging' || action.current === 'queued' ? 0.88 : action.current === 'dunking' ? 0.8 : 1;
    getOrbitPose(playerPos.current, camYaw.current, camPitch.current, camDist.current * zoom, lift, tmp.eye, tmp.look);
    const blend = 1 - Math.exp(-dt * 8.5);
    camPos.current.lerp(tmp.eye, blend);
    camLook.current.lerp(tmp.look, blend);
    camera.position.copy(camPos.current);

    // Screen shake: "trauma" decays, shake grows with trauma squared.
    const trauma = live.camera.trauma;
    if (trauma > 0) {
      live.camera.trauma = Math.max(0, trauma - dt * 1.5);
      if (cameraShake) {
        shakeTime.current += dt * 38;
        const s = trauma * trauma * 0.32;
        const t = shakeTime.current;
        camera.position.x += Math.sin(t * 1.1) * s;
        camera.position.y += Math.sin(t * 1.7 + 1.3) * s * 0.8;
        camera.position.z += Math.sin(t * 1.3 + 2.1) * s;
      }
    }
    camera.lookAt(camLook.current);
  }

  return (
    <group>
      <HumanPlayer key={character.id} playerGroupRef={playerGroupRef} motionRef={motionRef} startPos={PLAYER_START} character={character} onReady={onReady} />
      <group ref={ballGroupRef} position={[0, 1, 8]}>
        <BasketballMesh tier={2} radius={PLAY_BALL_RADIUS} highlighted={false} />
      </group>
    </group>
  );
}

