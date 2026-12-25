// Layups: five ways to lay the ball in from close by.
//
//   finger   running at the rim: up on one leg, the ball rolls off the fingers
//   reverse  along the baseline: under the rim, and up on the other side
//   euro     a long step to one side, a long step to the other, then up
//   floater  from further out: a high, soft shot over the defence
//   power    slow or standing still: up from two feet with both hands
//
// The game picks one from your distance, speed and direction (chooseLayup).
// The body comes from a recording of a real player (court/moveRig.js). The way
// of the ball in the hands and the way of the player to the rim are below.
//
// All of this is written for the right hand. With the ball in the left one the
// whole move is mirrored: recording, hands and way.
//
// The meter runs along with the move. Letting go of the button in the green
// decides that it goes in, but the ball always leaves the hand at the highest
// point of the jump.
import { Vector3 } from 'three';
import { PLAY_BALL_RADIUS as R } from '../../court/dribbleMotion.js';
import { pushOut } from '../../court/obstacles.js';
import { mirrorPose } from '../../court/shotMotion.js';
import { getDunkRange, gradeRelease, resolveShot } from '../../modes/scoring.js';
import { gameEvents } from '../../state/events.js';
import { live } from '../../state/live.js';
import { sampleKeys, sampleLine } from '../keys.js';
import { clamp, rimPoint, smooth, toLocal, toWorld, wrapAngle } from '../space.js';
import { PLAYER_RADIUS } from '../tuning.js';

const METER_START = 0.04;
const RUN_ON = 0.3;  // seconds until the player has slowed down after landing

// Points on the way of the ball, in the player's own space (metres on a 1.88 m
// body, right hand on -x): time, ball x y z, the way from the right palm to the
// ball, the way the right fingers point, how much the right and left hand hold it.
const ROLL = (t) => [ // off the fingers at `t`
  [t - 0.24, -0.17, 1.62, 0.38, 0.1, 0.85, 0.5, 0, 0.2, 0.95, 1, 0.2],
  [t, -0.15, 2.3, 0.46, 0, 1, 0.12, 0, -0.1, 1, 1, 0],
  [t + 0.12, -0.14, 2.38, 0.52, 0, 0.7, -0.7, 0, 0.75, 0.7, 0.85, 0],
  [t + 0.32, -0.22, 1.9, 0.36, 0, 0.2, 0.9, 0, 0.9, 0.3, 0, 0],
];
// clock: seconds in the game -> seconds in the recording (scripts/motion/recordings.mjs)
export const LAYUPS = {
  finger: {
    label: 'Finger roll', clip: 'drive', ease: 1, flight: 0.54, drift: 1.7,
    clock: [[0, 2.5], [0.16, 2.73], [0.4, 3.07], [0.7, 3.43], [1, 3.8], [1.22, 4.1]],
    takeoff: 0.4, release: 0.7, land: 1, end: 1.18,
    ball: [
      [0.15, -0.2, 1.08, 0.3, 0.6, 0, 0.8, 0, 1, 0.2, 1, 0.8],
      [0.32, -0.15, 1.32, 0.34, 0.4, 0.45, 0.8, 0, 0.8, -0.4, 1, 1],
      ...ROLL(0.7),
    ],
  },
  reverse: {
    label: 'Reverse layup', clip: 'drive', ease: 0.88, flight: 0.56, drift: 1.8,
    clock: [[0, 2.5], [0.16, 2.73], [0.42, 3.07], [0.76, 3.43], [1.1, 3.8], [1.34, 4.1]],
    takeoff: 0.42, release: 0.76, land: 1.1, end: 1.3,
    ball: [
      [0.16, -0.2, 1.1, 0.28, 0.6, 0, 0.8, 0, 1, 0.2, 1, 0.8],
      [0.34, -0.16, 1.35, 0.32, 0.4, 0.45, 0.8, 0, 0.8, -0.4, 1, 1],
      [0.5, -0.24, 1.76, 0.28, 0.1, 0.9, 0.4, -0.3, 0.1, 0.9, 1, 0.1],
      [0.64, -0.27, 2.12, 0.1, 0, 1, 0.1, -1, 0, 0.1, 1, 0],
      [0.76, -0.22, 2.34, -0.06, 0, 1, -0.12, -0.5, 0.1, -0.85, 1, 0],
      [0.9, -0.2, 2.38, -0.14, 0, 0.8, 0.6, -0.2, 0.7, -0.7, 0.8, 0],
      [1.08, -0.26, 1.8, 0.2, 0, 0.2, 0.9, 0, 0.9, 0.3, 0, 0],
    ],
  },
  euro: {
    label: 'Euro step', clip: 'drive', ease: 0.94, flight: 0.54, drift: 1.5,
    clock: [[0, 2.1], [0.14, 2.27], [0.34, 2.53], [0.5, 2.73], [0.74, 3.07], [1.04, 3.43], [1.34, 3.8], [1.56, 4.1]],
    takeoff: 0.74, release: 1.04, land: 1.34, end: 1.52,
    // The ball swings from the first side to the other (x is turned round if
    // the first step goes to the left).
    ball: [
      [0.14, -0.32, 1.02, 0.22, 0.7, -0.2, 0.7, 0, 0.9, 0.4, 1, 0.6],
      [0.32, -0.04, 1.3, 0.37, 0.6, 0.1, 0.8, 0, 1, 0.2, 1, 1],
      [0.5, 0.26, 1.12, 0.26, 0.7, -0.1, 0.7, 0, 1, 0.3, 1, 1],
      [0.68, 0, 1.38, 0.35, 0.5, 0.4, 0.8, 0, 0.8, -0.3, 1, 1],
      ...ROLL(1.04),
    ],
  },
  floater: {
    label: 'Floater', clip: 'drive', ease: 1, flight: 0.88, drift: 0.9,
    clock: [[0, 2.55], [0.14, 2.73], [0.34, 3.07], [0.62, 3.43], [0.9, 3.8], [1.12, 4.1]],
    takeoff: 0.34, release: 0.62, land: 0.9, end: 1.08,
    ball: [
      [0.14, -0.17, 1.12, 0.3, 0.6, 0, 0.8, 0, 1, 0.2, 1, 0.8],
      [0.32, -0.14, 1.5, 0.27, 0.2, 0.5, 0.8, 0, 0.8, -0.5, 1, 1],
      [0.48, -0.16, 1.96, 0.25, 0, 0.7, 0.7, 0, 0.7, -0.7, 1, 0.4],
      [0.62, -0.15, 2.32, 0.36, 0, 0.5, 0.87, 0, 0.87, -0.5, 1, 0],
      [0.74, -0.15, 2.37, 0.45, 0, -0.8, 0.6, 0, 0.4, 0.9, 0.9, 0],
      [0.95, -0.22, 1.8, 0.35, 0, -0.6, 0.6, 0, 0.6, 0.6, 0, 0],
    ],
  },
  power: {
    label: 'Power layup', clip: 'layup', ease: 1.1, flight: 0.5, drift: 0.5,
    clock: [[0, 2.84], [0.14, 2.95], [0.3, 3.07], [0.6, 3.43], [0.9, 3.8], [1.12, 4.1]],
    takeoff: 0.3, release: 0.6, land: 0.9, end: 1.08, bothHands: true,
    ball: [
      [0.13, -0.02, 1.04, 0.3, 0.95, 0, 0.3, 0, 0.8, 0.6, 1, 1],
      [0.3, -0.02, 1.36, 0.32, 0.9, 0.2, 0.3, 0, 1, 0.1, 1, 1],
      [0.6, -0.03, 2.31, 0.42, 0.8, 0.5, 0.3, 0, 1, 0.2, 1, 1],
      [0.72, -0.03, 2.36, 0.46, 0.9, 0.1, 0.3, 0, 1, 0.3, 0.8, 0.8],
      [0.94, -0.06, 1.7, 0.34, 0.8, 0, 0.6, 0, 1, 0.3, 0, 0],
    ],
  },
};

const flat = (from, to) => {
  const [x, z] = [to.x - from.x, to.z - from.z];
  const length = Math.hypot(x, z);
  return { x: x / (length || 1), z: z / (length || 1), length };
};

// Which layup fits? null: too far away, that's a jump shot.
//   distance to the rim, toward: speed at the rim, across: how much of the speed
//   goes sideways (0..1), baseline: coming in from the side, blocked: a defender
//   stands in the way
export function chooseLayup({ distance, toward, across, sprinting, baseline, blocked }) {
  if (toward < 1.2) return distance <= 1.9 ? 'power' : null;
  if (distance > Math.min(4.6, 1.3 + toward * 0.75)) return null;
  if (distance > 2.9 && (!sprinting || distance > 4.1)) return 'floater';
  if (baseline && distance > 0.9) return 'reverse';
  if (distance > 2.3 && (blocked || (sprinting && across > 0.34))) return 'euro';
  return toward < 2.6 ? 'power' : 'finger';
}

// How this player would finish from here: 'dunk', one of the layups, or null
// for a jump shot. Good dunkers dunk when they sprint or stand still, and lay
// it in while they're running normally, or when a defender is in the way.
export function chooseFinish(player, hoop, { blocked = false, noDunks = false } = {}) {
  const { position, velocity, wish, character } = player;
  const rim = rimPoint(hoop);
  const { x, z, length: distance } = flat(position, rim);
  if ((position.z - hoop.backboardZ) * hoop.dirZ < 0.2) return null; // behind the glass
  const toward = velocity.x * x + velocity.z * z;
  const speed = Math.hypot(velocity.x, velocity.z);
  const moving = Math.hypot(wish.x, wish.z) > 0.3;
  const sprinting = moving && wish.gear === 'sprint';
  const dunkRange = noDunks || blocked ? 0 : getDunkRange(character);
  if (dunkRange && distance <= dunkRange && (sprinting || !moving)) return 'dunk';
  if (dunkRange && sprinting && toward > 5 && distance <= dunkRange + 1.4) return 'dunk';
  return chooseLayup({
    distance,
    toward,
    across: speed > 0.5 ? Math.abs(velocity.x * z - velocity.z * x) / speed : 0,
    sprinting,
    baseline: Math.abs(position.z - rim.z) < 0.45 * Math.abs(position.x - rim.x),
    blocked,
  });
}

// Where the player and the ball are at the highest point, and how they get there.
// hand: -1 = lays it in with the right one, 1 = with the left one
function planRoute(kind, spec, player, hoop, hand) {
  const { position, velocity, heightScale: scale } = player;
  const rim = rimPoint(hoop);
  const way = flat(position, rim);
  const dir = way.length > 0.35 ? way : { x: 0, z: -hoop.dirZ, length: way.length };
  const left = { x: dir.z, z: -dir.x };
  const heading = Math.atan2(dir.x, dir.z);
  // To the side the player is steering, else away from the hand with the ball.
  const steer = player.wish.x * left.x + player.wish.z * left.z;
  const side = Math.abs(steer) > 0.25 ? Math.sign(steer) : -hand;

  let yaw = heading;
  let after = heading;
  let drift = { x: dir.x * spec.drift, z: dir.z * spec.drift };
  let ball;
  if (kind === 'reverse') {
    const court = hoop.dirZ > 0 ? 0 : Math.PI;
    const past = Math.sign(dir.x) || 1;
    yaw = court + wrapAngle(heading - court) * 0.16;
    after = court;
    drift = { x: past * spec.drift, z: hoop.dirZ * 0.15 };
    ball = { x: rim.x + past * 0.46, z: rim.z + hoop.dirZ * 0.24 };
  } else if (kind === 'euro') ball = { x: rim.x - dir.x * 0.44 + left.x * side * 0.3, z: rim.z - dir.z * 0.44 + left.z * side * 0.3 };
  else if (kind === 'floater') {
    // Stops short of the rim.
    const forward = clamp(way.length - 2.1, 0.4, 1.5);
    ball = { x: position.x + dir.x * (forward + 0.36), z: position.z + dir.z * (forward + 0.36) };
  } else {
    if (kind === 'finger') after = heading - 0.5 * hand;
    ball = { x: rim.x - dir.x * 0.5, z: rim.z - dir.z * 0.5 };
  }

  const [, across, , bz] = spec.ball.find(([t]) => Math.abs(t - spec.release) < 1e-6);
  const bx = -across * hand;
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const top = { x: ball.x - (bx * cos + bz * sin) * scale, z: ball.z - (-bx * sin + bz * cos) * scale };
  const rise = spec.release - spec.takeoff;
  const jumpFrom = { x: top.x - drift.x * rise, z: top.z - drift.z * rise };
  const T = spec.takeoff;
  const start = { x: position.x, z: position.z };
  const startSpeed = { x: velocity.x * T, z: velocity.z * T };
  const weave = kind === 'euro' ? [[0, 0], [0.14, -0.32 * side], [0.5, 0.26 * side], [T, 0]] : null;
  const lean = kind === 'euro' ? [[0, 0], [0.14, 0.1 * side], [0.34, -0.17 * side], [0.52, -0.05 * side], [T, 0]] : null;
  const offset = [];

  return {
    side,
    // Turns: the way they run, facing the rim at the top, looking away after it.
    yaw: [[0, player.yaw], [Math.min(0.2, T), player.yaw + wrapAngle(heading - player.yaw)], [T, player.yaw + wrapAngle(heading - player.yaw)]].concat(
      [[spec.release, yaw], [spec.land, after]].map(([t, angle]) => [t, player.yaw + wrapAngle(heading - player.yaw) + wrapAngle(angle - heading)]),
    ),
    lean: (t) => (lean ? sampleKeys(lean, t, offset)[0] : 0),
    // Running to the take-off, gliding through the air, slowing down.
    at(t, target) {
      if (t < T) {
        const u = t / T;
        const [u2, u3] = [u * u, u * u * u];
        const [a, b, c, d] = [2 * u3 - 3 * u2 + 1, u3 - 2 * u2 + u, 3 * u2 - 2 * u3, u3 - u2];
        target.x = a * start.x + b * startSpeed.x + c * jumpFrom.x + d * drift.x * T;
        target.z = a * start.z + b * startSpeed.z + c * jumpFrom.z + d * drift.z * T;
        if (weave) {
          const [w] = sampleKeys(weave, t, offset);
          target.x += left.x * w;
          target.z += left.z * w;
        }
        return target;
      }
      const s = Math.min(t, spec.land) - T;
      const slide = clamp(t - spec.land, 0, RUN_ON);
      const go = s + slide - (slide * slide) / (2 * RUN_ON);
      target.x = jumpFrom.x + drift.x * go;
      target.z = jumpFrom.z + drift.z * go;
      return target;
    },
  };
}

const sampled = [];
const turn = [];
const DOWN = new Vector3(0, -1, 0);
const FORWARD = new Vector3(0, 0, 1);

// other: 1..0, the ball comes out of the other hand, which lies on top of it at first
function holdBall(pose, spec, keys, t, other) {
  const [x, y, z, nx, ny, nz, fx, fy, fz, right, left] = sampleKeys(keys, t, sampled);
  pose.ball.set(x, y, z);
  pose.rightNormal.set(nx, ny, nz).normalize();
  pose.rightFingers.set(fx, fy, fz);
  if (spec.bothHands) {
    pose.leftNormal.set(-pose.rightNormal.x, pose.rightNormal.y, pose.rightNormal.z);
    pose.leftFingers.set(-fx, fy, fz);
  } else {
    pose.leftNormal.set(-0.85, 0.12, 0.5).normalize();
    pose.leftFingers.set(0, 0.9, 0.4);
  }
  if (other > 0) {
    pose.leftNormal.lerp(DOWN, other).normalize();
    pose.leftFingers.lerp(FORWARD, other);
  }
  pose.rightPalm.copy(pose.ball).addScaledVector(pose.rightNormal, -R);
  pose.leftPalm.copy(pose.ball).addScaledVector(pose.leftNormal, -R);
  pose.rightGrip = clamp(right, 0, 1);
  pose.leftGrip = clamp(left, 0, 1);
}

export function startLayup(player, court, kind, zone, hoop) {
  const spec = LAYUPS[kind];
  const { position, pose, heightScale: scale } = player;
  // With the hand that has the ball. Under the rim it's the one on the far side
  // of it, and a power layup takes both.
  let hand = player.hand;
  if (kind === 'reverse') hand = (hoop.rim[0] - position.x) * hoop.dirZ > 0 ? -1 : 1;
  if (spec.bothHands) hand = -1;
  const mirror = hand > 0;
  const isOther = hand !== player.hand;
  const route = planRoute(kind, spec, player, hoop, hand);
  const from = toLocal(new Vector3(), court.ball.position, player);
  const swing = kind === 'euro' ? -route.side * hand : 1;
  const keys = [
    [0, -from.x * hand, from.y, from.z, 0, -1, 0.05, 0, 0, 1, isOther ? 0 : 1, isOther ? 1 : 0],
    ...spec.ball.map((key) => (swing < 0 && key[0] < 0.6 ? [key[0], -key[1], ...key.slice(2)] : key)),
  ];
  const height = clamp(hoop.rim[1] - (kind === 'floater' ? 0.3 : 0.22) - 2.3 * scale, 0.34, kind === 'floater' ? 0.46 : 0.62);
  const area = kind === 'floater' ? 'paint' : 'layup';
  const shotZone = { ...zone, zone: area, three: false };
  let t = 0;
  let shot = null;
  let thrown = false;

  // The button was let go: how well was that timed?
  const release = (power = player.charge.value) => {
    if (shot) return shot;
    const { window } = player.charge;
    const grade = gradeRelease(power, window);
    shot = { ...shotZone, ...resolveShot(grade, power, window), grade, power, style: kind, hoopId: hoop.id, player };
    gameEvents.emit('shot:release', { power, grade, mine: player === court.me, position: { x: position.x, y: 2.2 * scale, z: position.z } });
    court.takeShot(shot);
    return shot;
  };

  const update = (dt) => {
    const before = { x: position.x, z: position.z };
    t += dt;
    player.charge.value = Math.min(1, METER_START + (1 - METER_START) * (t / spec.release));
    route.at(t, position);
    position.x = clamp(position.x, player.area.minX, player.area.maxX);
    position.z = clamp(position.z, player.area.minZ, player.area.maxZ);
    pushOut(position, PLAYER_RADIUS, live.obstacles);
    player.velocity.set((position.x - before.x) / dt, 0, (position.z - before.z) / dt);
    player.speed = Math.hypot(player.velocity.x, player.velocity.z);
    [player.yaw] = sampleKeys(route.yaw, t, turn);
    player.lean = route.lean(t);
    const air = clamp((t - spec.takeoff) / (spec.land - spec.takeoff), 0, 1);
    player.lift = pose.lift = 4 * height * air * (1 - air);
    player.play(spec.clip, sampleLine(spec.clock, t), smooth(t / 0.13), mirror);
    holdBall(pose, spec, keys, t, isOther ? 1 - smooth(t / 0.15) : 0);
    if (mirror) mirrorPose(pose);
    pose.leads = hand;

    if (!thrown && t < spec.release) toWorld(court.ball.position, pose.ball, player);
    else if (!thrown) {
      thrown = true;
      if (!shot) court.releaseShoot(player); // held too long
      toWorld(court.ball.position, pose.ball, player);
      court.ball.shoot(shot, t - spec.release);
    }
    if (t >= spec.end) player.end();
  };

  player.charge = { value: METER_START, direction: 1, window: court.rules.greenWindow(player, area, spec.ease), zone: shotZone, hoop, ease: spec.ease };
  player.begin('layup', { kind, update, release, get charging() { return !shot; } });
}
