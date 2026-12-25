// What a defender does to the player with the ball. Plain functions on players
// (play/Player.js), so they're easy to test and to tune.
import { clamp, flatDistance, toWorld } from './space.js';

const REACH = 2.5;        // metres: a defender this far away doesn't bother a shot
const TOUCHING = 0.75;    // ... and this close bothers it the most

// How much of the green window is left with a defender this close.
export const guardedEase = (pressure) => Math.max(0.16, 1 - 1.08 * pressure);

// Is somebody standing between a player and the rim? -1 behind them, 0 beside, 1 right in front.
export function inFront(defender, player, rim) {
  const [ax, az] = [rim.x - player.position.x, rim.z - player.position.z];
  const [bx, bz] = [defender.position.x - player.position.x, defender.position.z - player.position.z];
  return (ax * bx + az * bz) / ((Math.hypot(ax, az) || 1) * (Math.hypot(bx, bz) || 1));
}

const upInTheAir = (player) => player.action === 'jumping' && player.lift > 0.08;

// How much one defender bothers a shot: 0 (not at all) to 1.
export function pressureBy(defender, shooter, rim) {
  const distance = flatDistance(defender.position, shooter.position);
  const near = clamp((REACH - distance) / (REACH - TOUCHING), 0, 1) ** 2;
  if (!near) return 0;
  const front = 0.45 + 0.55 * clamp((inFront(defender, shooter, rim) + 0.2) / 1, 0, 1);
  const size = clamp(1 + (defender.character.heightM - shooter.character.heightM) * 0.8, 0.75, 1.25);
  const hands = upInTheAir(defender) ? 1.35 : defender.action === 'free' ? 0.8 : 0.3; // off balance: hardly
  const unbothered = shooter.character.signature?.id === 'high-release' ? 0.72 : 1;
  return clamp(near * front * size * hands * unbothered, 0, 1);
}

// All defenders together. The closest one counts most.
export function pressureOn(shooter, players, rim) {
  const all = players.filter((player) => player.team !== shooter.team).map((player) => pressureBy(player, shooter, rim)).sort((a, b) => b - a);
  return clamp((all[0] ?? 0) + 0.3 * (all[1] ?? 0), 0, 1);
}

// Does a defender stand in the way to the rim, right in front of the player or
// under the rim? Someone very strong goes over a small one.
const OVERPOWERED = 2.4;
export function isGuarded(player, players, rim) {
  return players.some((other) => other.team !== player.team && other.action === 'free'
    && (flatDistance(other.position, player.position) < 2 || flatDistance(other.position, rim) < 1.7)
    && inFront(other, player, rim) > 0.72 && player.heft < other.heft * OVERPOWERED);
}

const quickness = ({ stats }) => (stats.speed + stats.handles) / 2;

// ---- grabbing at the ball --------------------------------------------------------
// Is the body of the player with the ball between the thief and the ball?
const BODY = 0.24; // metres from the middle of a body to its side
export function isShielded(thief, holder, ball) {
  const [bx, bz] = [ball.x - thief.position.x, ball.z - thief.position.z];
  const [hx, hz] = [holder.position.x - thief.position.x, holder.position.z - thief.position.z];
  const along = (hx * bx + hz * bz) / (bx * bx + bz * bz || 1);
  return along > 0 && along < 1 && Math.hypot(hx - bx * along, hz - bz * along) < BODY;
}

// The chance that a grab at the ball works (without the dot of the mouse).
export function stealChance(thief, holder, ball = null) {
  const skill = (quickness(thief.character) - holder.character.stats.handles) / 220;
  // From behind it's harder; somebody who sprints has the ball far in front.
  const [dx, dz] = [thief.position.x - holder.position.x, thief.position.z - holder.position.z];
  const facing = (dx * Math.sin(holder.yaw) + dz * Math.cos(holder.yaw)) / (Math.hypot(dx, dz) || 1);
  const way = ball && isShielded(thief, holder, ball) ? 0.3 : facing < -0.3 ? 0.6 : 1;
  const loose = holder.speed > 6 ? 1.3 : holder.action === 'free' ? 1 : 0.45; // ball in both hands
  return clamp((0.36 + skill) * way * loose, 0.06, 0.6);
}

// The dot in the middle of the screen: how close to the ball does it point?
// sight: { eye, way }, where you look from and the direction (length 1).
// 'ball': on it, 'near': beside it, 'far'
export function aimAt(sight, ball) {
  const { eye, way } = sight;
  const [x, y, z] = [ball.x - eye.x, ball.y - eye.y, ball.z - eye.z];
  const along = x * way.x + y * way.y + z * way.z;
  if (along <= 0) return 'far';
  const beside = Math.hypot(x - way.x * along, y - way.y * along, z - way.z * along);
  const help = 0.2 + 0.016 * along; // the ball is 12 cm; a bit of help, more from far away
  return beside < help ? 'ball' : beside < help + 0.26 ? 'near' : 'far';
}

// On which side of a player do you see the ball? (They may run toward the camera.)
export function sideInView({ way }, player, ball) {
  return (ball.z - player.z) * way.x - (ball.x - player.x) * way.z > 0 ? 'right' : 'left';
}

// ---- passes --------------------------------------------------------------------
export const PASS_SPEED = 13;     // m/s
const PASS_REACH = 0.8;           // metres beside the way of the ball

// Where somebody is on the way of a pass: metres along it, and beside it.
function onTheWay(from, to, point) {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const length = Math.hypot(dx, dz) || 1;
  const [px, pz] = [point.x - from.x, point.z - from.z];
  return { length, along: (px * dx + pz * dz) / length, beside: Math.abs(px * dz - pz * dx) / length };
}

// The chance that a player catches a pass that flies past them.
export function interceptChance(player, from, to) {
  const { beside } = onTheWay(from, to, player.position);
  return clamp(0.5 + (quickness(player.character) - 85) / 90, 0.3, 0.7) * clamp(1.25 - beside / PASS_REACH, 0, 1);
}

// How dangerous a pass is, 0 (free) to 1 (straight at an opponent).
export function passRisk(from, to, opponents) {
  let risk = 0;
  for (const { position } of opponents) {
    const { length, along, beside } = onTheWay(from, to, position);
    if (along < 0.3 || along > length - 0.2) continue;
    const reach = PASS_REACH + (along / PASS_SPEED) * 3; // they run while the ball flies
    risk = Math.max(risk, clamp(1.25 - beside / reach, 0, 1));
  }
  return risk;
}

const HAND = { x: -0.14, y: 2.36, z: 0.3 };
// Where the raised hand of a jumping player is.
export const handUp = (target, player) => toWorld(target, HAND, player);
