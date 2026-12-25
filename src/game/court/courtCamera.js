import { HOOPS } from './courtConfig.js';

// Keep a tiny horizontal component at the poles so lookAt never loses its yaw.
// This covers 179.99 degrees vertically, including effectively straight up/down.
export const CAMERA_PITCH_LIMIT = Math.PI / 2 - 0.0001;
export const CAMERA_EYE_MIN = 0.55;
export const CAMERA_EYE_MAX = 16.4;
// Interior clearance from the auditorium walls (x=±30, z=±40).
export const CAMERA_ROOM_HALF_WIDTH = 29.4;
export const CAMERA_ROOM_HALF_LENGTH = 39.4;

export function clampCameraPitch(pitch) {
  return Math.max(-CAMERA_PITCH_LIMIT, Math.min(CAMERA_PITCH_LIMIT, pitch));
}

export function getOrbitPose(position, yaw, pitch, distance, jumpHeight, eye, target) {
  const elevation = clampCameraPitch(pitch);
  const focusY = 1.35 + jumpHeight * 0.5;
  const horizontalDistance = Math.cos(elevation) * distance;
  // At a ceiling-facing angle the eye would otherwise sit inside the avatar.
  const eyeDistance = elevation < 0 ? Math.max(1.15, horizontalDistance) : horizontalDistance;
  const orbitY = focusY + Math.sin(elevation) * distance;
  const eyeY = Math.max(CAMERA_EYE_MIN, Math.min(CAMERA_EYE_MAX, orbitY));
  eye.set(
    position.x + Math.sin(yaw) * eyeDistance,
    eyeY,
    position.z + Math.cos(yaw) * eyeDistance,
  );
  // Translate the aim along with the eye at floor/roof boundaries. Merely
  // clamping the eye while aiming at the player's head prevents looking up.
  target.set(
    position.x + Math.sin(yaw) * (eyeDistance - horizontalDistance),
    focusY + eyeY - orbitY,
    position.z + Math.cos(yaw) * (eyeDistance - horizontalDistance),
  );
  const boundedX = Math.max(-CAMERA_ROOM_HALF_WIDTH, Math.min(CAMERA_ROOM_HALF_WIDTH, eye.x));
  const boundedZ = Math.max(-CAMERA_ROOM_HALF_LENGTH, Math.min(CAMERA_ROOM_HALF_LENGTH, eye.z));
  target.x += boundedX - eye.x;
  target.z += boundedZ - eye.z;
  eye.x = boundedX;
  eye.z = boundedZ;
}

// ---- the mouse turns the view ------------------------------------------------------
// The direction somebody looks in, 1 m long. pitch > 0 is down.
export function viewDirection(yaw, pitch, out) {
  const flat = Math.cos(pitch);
  return out.set(-Math.sin(yaw) * flat, -Math.sin(pitch), -Math.cos(yaw) * flat);
}

// Where a camera close behind the player can't be: outside the space around the
// court, inside or behind a hoop, in a pole.
export const FREE_HALF_WIDTH = 15.2;
export const FREE_HALF_LENGTH = 25.6;
const FREE_LOWEST = 0.3;
const FREE_HIGHEST = 9;
const HOOP_BOXES = HOOPS.map(({ rim: [x, , z], backboardZ, dirZ }) => {
  const [front, back] = [z + dirZ * 0.55, backboardZ - dirZ * 2.7];
  return { min: [x - 1.4, 2.45, Math.min(front, back)], max: [x + 1.4, 4.9, Math.max(front, back)] };
});
// A pole hides hardly anything, but behind the stand of an arena hoop you wouldn't
// see your player any more.
const BESIDE_STAND = 0.45;
const boxOf = (o) => (o.kind === 'circle'
  ? { min: [o.x - o.r - 0.1, 0, o.z - o.r - 0.1], max: [o.x + o.r + 0.1, 2.6, o.z + o.r + 0.1] }
  : { min: [o.minX - BESIDE_STAND, 0, o.minZ], max: [o.maxX + BESIDE_STAND, 2.6, o.maxZ] });

// Metres along a line until it enters a box, or Infinity.
function enters(from, way, { min, max }) {
  let near = 0;
  let far = Infinity;
  for (const [i, axis] of ['x', 'y', 'z'].entries()) {
    if (Math.abs(way[axis]) < 1e-6) {
      if (from[axis] < min[i] || from[axis] > max[i]) return Infinity;
      continue;
    }
    const [a, b] = [(min[i] - from[axis]) / way[axis], (max[i] - from[axis]) / way[axis]];
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near > 0 && near < far ? near : Infinity;
}

const back = { x: 0, y: 0, z: 0 };
// How far behind `focus` the camera can stand (at most `wanted` metres) when it
// looks in the direction `way`.
export function roomBehind(focus, way, wanted, obstacles = []) {
  for (const axis of ['x', 'y', 'z']) back[axis] = -way[axis];
  let room = wanted;
  const upTo = (from, step, low, high) => {
    if (step > 1e-6) room = Math.min(room, (high - from) / step);
    else if (step < -1e-6) room = Math.min(room, (low - from) / step);
  };
  upTo(focus.x, back.x, -FREE_HALF_WIDTH, FREE_HALF_WIDTH);
  upTo(focus.y, back.y, FREE_LOWEST, FREE_HIGHEST);
  upTo(focus.z, back.z, -FREE_HALF_LENGTH, FREE_HALF_LENGTH);
  for (const box of HOOP_BOXES) room = Math.min(room, enters(focus, back, box) - 0.2);
  for (const obstacle of obstacles) room = Math.min(room, enters(focus, back, boxOf(obstacle)) - 0.2);
  return Math.max(0.35, room);
}
