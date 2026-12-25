// Small helpers for positions on the court.
import { COURT_PLAY_AREA, HOOPS } from '../court/courtConfig.js';

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const smooth = (t) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
export const flatDistance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export const hoopById = (id) => HOOPS.find((hoop) => hoop.id === id) ?? HOOPS[0];
export const rimDistance = (p, hoop) => Math.hypot(p.x - hoop.rim[0], p.z - hoop.rim[2]);
export const nearestHoop = (p) => (rimDistance(p, HOOPS[0]) <= rimDistance(p, HOOPS[1]) ? HOOPS[0] : HOOPS[1]);
export const rimPoint = (hoop) => ({ x: hoop.rim[0], y: hoop.rim[1], z: hoop.rim[2] });

// When you turn the view yourself: the closest hoop, but around the middle of the
// court the one you look at. yaw: of the camera
const AROUND_THE_MIDDLE = 9; // metres that the other hoop may be further away
export function hoopInView(p, yaw) {
  const near = nearestHoop(p);
  const far = HOOPS[near === HOOPS[0] ? 1 : 0];
  const isAhead = ({ rim }) => Math.sin(yaw) * (p.x - rim[0]) + Math.cos(yaw) * (p.z - rim[2]) > 0;
  return isAhead(far) && !isAhead(near) && rimDistance(p, far) - rimDistance(p, near) < AROUND_THE_MIDDLE ? far : near;
}

// The wood is a touch higher than what surrounds it.
export function floorHeight(x, z) {
  if (Math.abs(x) <= COURT_PLAY_AREA.halfW && Math.abs(z) <= COURT_PLAY_AREA.halfL) return 0;
  return Math.abs(x) <= 16.25 && Math.abs(z) <= 26.25 ? -0.015 : -0.03;
}

export function wrapAngle(angle) {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
// The yaw that makes a player at `from` look at `to`.
export const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);

// Player-local point (metres on a 1.88 m body, +Z forward) -> world point.
export function toWorld(target, local, player) {
  const { position, yaw, heightScale: scale, lift, lean } = player;
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const x = local.x * Math.cos(lean) - local.y * Math.sin(lean);
  const y = local.x * Math.sin(lean) + local.y * Math.cos(lean);
  const { z } = local;
  return target.set(position.x + (x * cos + z * sin) * scale, y * scale + lift, position.z + (-x * sin + z * cos) * scale);
}

// World point -> player-local (the inverse of toWorld).
export function toLocal(target, world, player) {
  const { position, yaw, heightScale: scale, lift, lean } = player;
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const wx = world.x - position.x;
  const wz = world.z - position.z;
  const [x, y] = [(wx * cos - wz * sin) / scale, (world.y - lift) / scale];
  return target.set(x * Math.cos(lean) + y * Math.sin(lean), y * Math.cos(lean) - x * Math.sin(lean), (wx * sin + wz * cos) / scale);
}
